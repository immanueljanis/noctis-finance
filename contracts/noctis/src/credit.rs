use cosmwasm_std::{
    Addr, CosmosMsg, DepsMut, Env, MessageInfo, Order, Response, StdResult, Storage, Uint128,
};

use crate::contract::{ensure_not_paused, load_account, tusdt_transfer};
use crate::error::ContractError;
use crate::money::{
    cash_limit, fee_bps_per_month, limit, merchant_split, plan_fee, schedule, split_fee, tier,
};
use crate::state::{
    Account, Config, Plan, PlanKind, PlanStatus, ACCOUNTS, ACCOUNT_PLANS, ACCOUNT_UNPAID, CONFIG,
    MERCHANTS, NEXT_PLAN_ID, OPEN_PLANS, ORDERS, PLANS, POOL, STATS,
};

/// Most plans one account may hold unpaid (Open or Default). Bounds every per-account scan.
pub const MAX_UNPAID_PLANS: usize = 10;

/// Adds tUSDT to the sender's Noctis balance. Works when paused, so buyers can always repay.
pub fn top_up(deps: DepsMut, sender: Addr, amount: Uint128) -> Result<Response, ContractError> {
    let mut acc = load_account(deps.storage, &sender)?;
    acc.balance += amount;
    ACCOUNTS.save(deps.storage, &sender, &acc)?;
    Ok(Response::new()
        .add_attribute("action", "top_up")
        .add_attribute("account", sender)
        .add_attribute("amount", amount))
}

/// Paylater checkout. The pool pays the merchant at once; the buyer owes the plan.
#[allow(clippy::too_many_arguments)]
pub fn checkout(
    deps: DepsMut,
    env: Env,
    info: MessageInfo,
    merchant: String,
    order_id: String,
    price: Uint128,
    tenor: u8,
) -> Result<Response, ContractError> {
    ensure_not_paused(deps.storage)?;
    let cfg = CONFIG.load(deps.storage)?;
    let now = env.block.time.seconds();
    let mut acc = usable_account(deps.storage, &cfg, &info.sender, now)?;
    let merchant = deps.api.addr_validate(&merchant)?;
    if !MERCHANTS.has(deps.storage, &merchant) {
        return Err(ContractError::MerchantNotAllowed);
    }
    if price.is_zero() || order_id.is_empty() || order_id.len() > 64 {
        return Err(ContractError::InvalidAmount);
    }
    let bps = fee_bps_per_month(&cfg, &PlanKind::Paylater, tenor)?;
    ensure_new_plan_fits(deps.storage, &cfg, &info.sender, price, tenor)?;
    if ORDERS.has(deps.storage, (&merchant, &order_id)) {
        return Err(ContractError::DuplicateOrder);
    }
    let free = limit(&cfg, tier(&acc)).saturating_sub(acc.open_principal);
    if price > free {
        return Err(ContractError::LimitExceeded { free });
    }

    let (merchant_gets, merchant_fee) = merchant_split(price, cfg.merchant_fee_bps);
    let (lender_part, protocol_part) = split_fee(merchant_fee, cfg.lender_share_bps);
    let mut pool = POOL.load(deps.storage)?;
    let paid_out = merchant_gets + protocol_part;
    if paid_out > pool.cash {
        return Err(ContractError::PoolCashTooLow { free: pool.cash });
    }
    pool.cash -= paid_out;
    pool.outstanding += price;
    pool.fees_to_lenders += lender_part;
    pool.protocol_fees += protocol_part;
    POOL.save(deps.storage, &pool)?;

    let fee = plan_fee(price, bps, tenor);
    let plan = new_plan(
        deps.storage,
        &cfg,
        &info.sender,
        PlanKind::Paylater,
        Some((merchant.clone(), order_id.clone())),
        price,
        fee,
        tenor,
        now,
    )?;
    ORDERS.save(deps.storage, (&merchant, &order_id), &plan.id)?;
    acc.open_principal += price;
    ACCOUNTS.save(deps.storage, &info.sender, &acc)?;

    let mut msgs = vec![tusdt_transfer(&cfg, &merchant, merchant_gets)?];
    if !protocol_part.is_zero() {
        msgs.push(tusdt_transfer(&cfg, &cfg.treasury, protocol_part)?);
    }
    Ok(Response::new()
        .add_messages(msgs)
        .add_attribute("action", "checkout")
        .add_attribute("plan_id", plan.id.to_string())
        .add_attribute("merchant", merchant)
        .add_attribute("order_id", order_id)
        .add_attribute("price", price)
        .add_attribute("fee", fee)
        .add_attribute("tenor", tenor.to_string()))
}

/// Cash loan into the Noctis balance. Opens at tier 1; uses the shared limit and the cash limit.
pub fn borrow(
    deps: DepsMut,
    env: Env,
    info: MessageInfo,
    amount: Uint128,
    tenor: u8,
) -> Result<Response, ContractError> {
    ensure_not_paused(deps.storage)?;
    let cfg = CONFIG.load(deps.storage)?;
    let now = env.block.time.seconds();
    let mut acc = usable_account(deps.storage, &cfg, &info.sender, now)?;
    let t = tier(&acc);
    if t == 0 {
        return Err(ContractError::TierTooLow);
    }
    if amount.is_zero() {
        return Err(ContractError::InvalidAmount);
    }
    let bps = fee_bps_per_month(&cfg, &PlanKind::Cash, tenor)?;
    ensure_new_plan_fits(deps.storage, &cfg, &info.sender, amount, tenor)?;
    let free = limit(&cfg, t).saturating_sub(acc.open_principal);
    if amount > free {
        return Err(ContractError::LimitExceeded { free });
    }
    let free_cash = cash_limit(&cfg, t).saturating_sub(acc.open_cash);
    if amount > free_cash {
        return Err(ContractError::CashLimitExceeded { free: free_cash });
    }
    let mut pool = POOL.load(deps.storage)?;
    if amount > pool.cash {
        return Err(ContractError::PoolCashTooLow { free: pool.cash });
    }
    pool.cash -= amount;
    pool.outstanding += amount;
    POOL.save(deps.storage, &pool)?;

    let fee = plan_fee(amount, bps, tenor);
    let plan = new_plan(
        deps.storage,
        &cfg,
        &info.sender,
        PlanKind::Cash,
        None,
        amount,
        fee,
        tenor,
        now,
    )?;
    acc.open_principal += amount;
    acc.open_cash += amount;
    acc.balance += amount;
    ACCOUNTS.save(deps.storage, &info.sender, &acc)?;
    Ok(Response::new()
        .add_attribute("action", "borrow")
        .add_attribute("plan_id", plan.id.to_string())
        .add_attribute("amount", amount)
        .add_attribute("fee", fee)
        .add_attribute("tenor", tenor.to_string()))
}

/// The plan owner pays the next installment from the Noctis balance.
pub fn pay(
    deps: DepsMut,
    env: Env,
    info: MessageInfo,
    plan_id: u64,
) -> Result<Response, ContractError> {
    let plan = PLANS
        .may_load(deps.storage, plan_id)?
        .ok_or(ContractError::NoPlan)?;
    if plan.account != info.sender {
        return Err(ContractError::Unauthorized);
    }
    let cfg = CONFIG.load(deps.storage)?;
    let msgs = pay_next(deps.storage, &cfg, env.block.time.seconds(), plan_id)?;
    Ok(Response::new()
        .add_messages(msgs)
        .add_attribute("action", "pay_installment")
        .add_attribute("plan_id", plan_id.to_string()))
}

pub fn set_autodebit(deps: DepsMut, info: MessageInfo, on: bool) -> Result<Response, ContractError> {
    let mut acc = load_account(deps.storage, &info.sender)?;
    acc.autodebit = on;
    ACCOUNTS.save(deps.storage, &info.sender, &acc)?;
    Ok(Response::new()
        .add_attribute("action", "set_autodebit")
        .add_attribute("on", on.to_string()))
}

/// Anyone (the keeper) pays a due installment for an account that turned autodebit on.
pub fn autodebit(
    deps: DepsMut,
    env: Env,
    account: String,
    plan_id: u64,
) -> Result<Response, ContractError> {
    let account = deps.api.addr_validate(&account)?;
    let acc = load_account(deps.storage, &account)?;
    if !acc.autodebit {
        return Err(ContractError::AutodebitOff);
    }
    let plan = PLANS
        .may_load(deps.storage, plan_id)?
        .filter(|p| p.account == account)
        .ok_or(ContractError::NoPlan)?;
    let now = env.block.time.seconds();
    let due = plan
        .next_unpaid()
        .map(|i| plan.installments[i].due <= now)
        .unwrap_or(false);
    if !due {
        return Err(ContractError::NothingDue);
    }
    let cfg = CONFIG.load(deps.storage)?;
    let msgs = pay_next(deps.storage, &cfg, now, plan_id)?;
    Ok(Response::new()
        .add_messages(msgs)
        .add_attribute("action", "autodebit")
        .add_attribute("plan_id", plan_id.to_string()))
}

/// Anyone (the keeper) records a default once an installment is unpaid after the grace period.
pub fn mark_default(deps: DepsMut, env: Env, account: String) -> Result<Response, ContractError> {
    let account = deps.api.addr_validate(&account)?;
    let cfg = CONFIG.load(deps.storage)?;
    let mut acc = load_account(deps.storage, &account)?;
    if !has_overdue(deps.storage, &cfg, &account, env.block.time.seconds())? {
        return Err(ContractError::NotOverdue);
    }
    apply_default(deps.storage, &account, &mut acc)?;
    ACCOUNTS.save(deps.storage, &account, &acc)?;
    Ok(Response::new()
        .add_attribute("action", "mark_default")
        .add_attribute("account", account))
}

/// A new plan needs at least `min_installment` of principal per installment, so no installment
/// is 0 or dust, and the account must hold fewer than `MAX_UNPAID_PLANS` unpaid plans.
/// A minimum above `u128::MAX` makes every principal too small; the error then names `u128::MAX`.
fn ensure_new_plan_fits(
    store: &dyn Storage,
    cfg: &Config,
    account: &Addr,
    principal: Uint128,
    tenor: u8,
) -> Result<(), ContractError> {
    let min = cfg
        .min_installment
        .checked_mul(Uint128::from(tenor))
        .map_err(|_| ContractError::AmountTooSmall { min: Uint128::MAX })?;
    if principal < min {
        return Err(ContractError::AmountTooSmall { min });
    }
    if unpaid_plan_ids(store, account)?.len() >= MAX_UNPAID_PLANS {
        return Err(ContractError::TooManyPlans);
    }
    Ok(())
}

/// The account if it may take new credit or move its balance out: it exists, is not blocked
/// and has nothing overdue.
pub fn usable_account(
    store: &dyn Storage,
    cfg: &Config,
    addr: &Addr,
    now: u64,
) -> Result<Account, ContractError> {
    let acc = load_account(store, addr)?;
    if acc.blocked || has_overdue(store, cfg, addr, now)? {
        return Err(ContractError::AccountBlocked);
    }
    Ok(acc)
}

#[allow(clippy::too_many_arguments)]
fn new_plan(
    store: &mut dyn Storage,
    cfg: &Config,
    account: &Addr,
    kind: PlanKind,
    order: Option<(Addr, String)>,
    principal: Uint128,
    fee: Uint128,
    tenor: u8,
    now: u64,
) -> StdResult<Plan> {
    let id = NEXT_PLAN_ID.load(store)?;
    NEXT_PLAN_ID.save(store, &(id + 1))?;
    let (merchant, order_id) = match order {
        Some((m, o)) => (Some(m), Some(o)),
        None => (None, None),
    };
    let plan = Plan {
        id,
        account: account.clone(),
        kind,
        merchant,
        order_id,
        principal,
        fee,
        tenor,
        start: now,
        installments: schedule(principal, fee, tenor, now, cfg.month_seconds),
        status: PlanStatus::Open,
    };
    PLANS.save(store, id, &plan)?;
    ACCOUNT_PLANS.save(store, (account, id), &())?;
    ACCOUNT_UNPAID.save(store, (account, id), &())?;
    OPEN_PLANS.save(store, id, &())?;
    STATS.update(store, |mut s| -> StdResult<_> {
        s.plans += 1;
        Ok(s)
    })?;
    Ok(plan)
}

/// Ids of the account's unpaid plans (Open or Default), at most `MAX_UNPAID_PLANS`.
fn unpaid_plan_ids(store: &dyn Storage, account: &Addr) -> StdResult<Vec<u64>> {
    ACCOUNT_UNPAID
        .prefix(account)
        .keys(store, None, None, Order::Ascending)
        .collect()
}

/// True if an open plan of the account has an installment unpaid after due plus grace.
pub fn has_overdue(store: &dyn Storage, cfg: &Config, account: &Addr, now: u64) -> StdResult<bool> {
    for id in unpaid_plan_ids(store, account)? {
        let plan = PLANS.load(store, id)?;
        if plan.status == PlanStatus::Open && plan.is_overdue(now, cfg.grace_seconds) {
            return Ok(true);
        }
    }
    Ok(false)
}

/// Blocks the account, moves every open plan into default and writes off its unpaid principal.
/// A defaulted plan stays in `OPEN_PLANS` until it is paid, so the keeper can still autodebit it.
fn apply_default(store: &mut dyn Storage, account: &Addr, acc: &mut Account) -> StdResult<()> {
    let mut pool = POOL.load(store)?;
    for id in unpaid_plan_ids(store, account)? {
        let mut plan = PLANS.load(store, id)?;
        if plan.status != PlanStatus::Open {
            continue;
        }
        let unpaid = plan.unpaid_principal();
        pool.outstanding -= unpaid;
        pool.written_off += unpaid;
        plan.status = PlanStatus::Default;
        PLANS.save(store, id, &plan)?;
        acc.default_plans_open += 1;
    }
    POOL.save(store, &pool)?;
    acc.blocked = true;
    acc.defaults += 1;
    STATS.update(store, |mut s| -> StdResult<_> {
        s.defaults += 1;
        Ok(s)
    })?;
    Ok(())
}

/// Pays the next installment of a plan from its account's Noctis balance.
/// A payment after the grace period first records the default (team lead rule, 2026-12-18:
/// only a payment after the grace period is negative). Paying every defaulted installment
/// unblocks the account and resets its tier to 0.
fn pay_next(
    store: &mut dyn Storage,
    cfg: &Config,
    now: u64,
    plan_id: u64,
) -> Result<Vec<CosmosMsg>, ContractError> {
    let mut plan = PLANS.load(store, plan_id)?;
    let mut acc = ACCOUNTS.load(store, &plan.account)?;
    if plan.status == PlanStatus::Open && has_overdue(store, cfg, &plan.account, now)? {
        apply_default(store, &plan.account, &mut acc)?;
        plan = PLANS.load(store, plan_id)?;
    }
    let idx = plan.next_unpaid().ok_or(ContractError::NothingDue)?;
    let inst = plan.installments[idx].clone();
    if acc.balance < inst.amount {
        return Err(ContractError::BalanceTooLow {
            need: inst.amount,
            have: acc.balance,
        });
    }
    let on_time = plan.status == PlanStatus::Open && now <= inst.due + cfg.grace_seconds;
    plan.installments[idx].paid_at = Some(now);
    plan.installments[idx].on_time = Some(on_time);
    acc.balance -= inst.amount;
    if on_time {
        acc.on_time += 1;
    }
    acc.open_principal -= inst.principal_part;
    if plan.kind == PlanKind::Cash {
        acc.open_cash -= inst.principal_part;
    }

    let (lender_part, protocol_part) = split_fee(inst.fee_part, cfg.lender_share_bps);
    let mut pool = POOL.load(store)?;
    pool.cash += inst.principal_part + lender_part;
    pool.fees_to_lenders += lender_part;
    pool.protocol_fees += protocol_part;
    if plan.status == PlanStatus::Default {
        pool.recovered += inst.principal_part;
    } else {
        pool.outstanding -= inst.principal_part;
    }

    if plan.next_unpaid().is_none() {
        if plan.status == PlanStatus::Default {
            acc.default_plans_open -= 1;
            if acc.default_plans_open == 0 {
                acc.blocked = false;
                acc.on_time = 0;
            }
        }
        plan.status = PlanStatus::Paid;
        OPEN_PLANS.remove(store, plan_id);
        ACCOUNT_UNPAID.remove(store, (&plan.account, plan_id));
    }
    POOL.save(store, &pool)?;
    PLANS.save(store, plan_id, &plan)?;
    ACCOUNTS.save(store, &plan.account, &acc)?;

    let mut msgs = vec![];
    if !protocol_part.is_zero() {
        msgs.push(tusdt_transfer(cfg, &cfg.treasury, protocol_part)?);
    }
    Ok(msgs)
}
