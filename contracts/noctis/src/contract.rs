#[cfg(not(feature = "library"))]
use cosmwasm_std::entry_point;
use cosmwasm_std::{
    from_json, to_json_binary, Addr, Binary, CosmosMsg, Deps, DepsMut, Env, MessageInfo, Response,
    StdResult, Storage, Uint128, Uint256, WasmMsg,
};
use cw20::{Cw20ExecuteMsg, Cw20ReceiveMsg};

use crate::error::ContractError;
use crate::msg::{ExecuteMsg, InstantiateMsg, QueryMsg, ReceiveMsg};
use crate::state::{
    Account, Config, NoteScope, Pool, Stats, ACCOUNTS, CONFIG, NEXT_PLAN_ID, PAUSED, POOL, STATS,
};
use crate::tree::{Tree, NOTES_1, NOTES_10, NOTES_100};
use crate::{admin, credit, pool, query, registry, shield};

const CONTRACT_NAME: &str = "crates.io:noctis";
const CONTRACT_VERSION: &str = env!("CARGO_PKG_VERSION");
const ALLOWED_TENORS: [u8; 4] = [1, 3, 6, 12];
/// Note denominations in tUSDT base units (6 decimals): 1, 10 and 100 tUSDT.
pub const NOTE_DENOMS: [u128; 3] = [1_000_000, 10_000_000, 100_000_000];

#[cfg_attr(not(feature = "library"), entry_point)]
pub fn instantiate(
    deps: DepsMut,
    _env: Env,
    _info: MessageInfo,
    msg: InstantiateMsg,
) -> Result<Response, ContractError> {
    let bad = |m: &str| Err(ContractError::InvalidConfig(m.to_string()));
    if !(1..=5).contains(&msg.min_kyc_level) {
        return bad("min_kyc_level must be 1 to 5");
    }
    if msg.limits.len() != 3 || msg.limits[0].is_zero() || msg.limits.windows(2).any(|w| w[1] < w[0]) {
        return bad("limits must have 3 nonzero tiers, each at least the tier below");
    }
    let fees = &msg.paylater_fees;
    if fees.iter().enumerate().any(|(i, t)| fees[..i].iter().any(|u| u.tenor == t.tenor))
        || msg.paylater_fees.is_empty()
        || msg
            .paylater_fees
            .iter()
            .any(|t| !ALLOWED_TENORS.contains(&t.tenor) || t.bps_per_month > 10_000)
    {
        return bad("paylater_fees tenors must be unique and 1, 3, 6 or 12, bps at most 10000");
    }
    if msg.cash_limit_bps > 10_000
        || msg.merchant_fee_bps > 10_000
        || msg.lender_share_bps > 10_000
        || msg.cash_fee_bps_per_month > 10_000
    {
        return bad("bps above 10000");
    }
    if msg.month_seconds == 0
        || msg.root_history == 0
        || msg.root_history > 100
        || msg.min_member_set == 0
        || msg.min_note_set == 0
        || msg.min_installment.is_zero()
    {
        return bad("month_seconds, root_history, min sets and min_installment must be positive, root_history at most 100");
    }
    if msg.account_scope.is_zero() {
        return bad("account_scope is zero");
    }
    let mut denoms: Vec<u128> = msg.note_scopes.iter().map(|n| n.denom.u128()).collect();
    denoms.sort_unstable();
    if denoms != NOTE_DENOMS || msg.note_scopes.iter().any(|n| n.scope.is_zero()) {
        return bad("note_scopes must cover 1, 10 and 100 tUSDT with nonzero scopes");
    }
    let mut scopes = vec![msg.account_scope];
    scopes.extend(msg.note_scopes.iter().map(|n| n.scope));
    if scopes.iter().enumerate().any(|(i, s)| scopes[..i].contains(s)) {
        return bad("account_scope and note scopes must all differ");
    }
    let cfg = Config {
        admin: deps.api.addr_validate(&msg.admin)?,
        treasury: deps.api.addr_validate(&msg.treasury)?,
        tusdt: deps.api.addr_validate(&msg.tusdt)?,
        min_kyc_level: msg.min_kyc_level,
        month_seconds: msg.month_seconds,
        grace_seconds: msg.grace_seconds,
        limits: msg.limits,
        cash_limit_bps: msg.cash_limit_bps,
        paylater_fees: msg.paylater_fees,
        cash_fee_bps_per_month: msg.cash_fee_bps_per_month,
        merchant_fee_bps: msg.merchant_fee_bps,
        lender_share_bps: msg.lender_share_bps,
        account_scope: msg.account_scope,
        note_scopes: msg
            .note_scopes
            .into_iter()
            .map(|n| NoteScope {
                denom: n.denom,
                scope: n.scope,
            })
            .collect(),
        root_history: msg.root_history,
        min_installment: msg.min_installment,
        min_member_set: msg.min_member_set,
        min_note_set: msg.min_note_set,
    };
    cw2::set_contract_version(deps.storage, CONTRACT_NAME, CONTRACT_VERSION)?;
    CONFIG.save(deps.storage, &cfg)?;
    PAUSED.save(deps.storage, &false)?;
    POOL.save(deps.storage, &Pool::default())?;
    STATS.save(deps.storage, &Stats::default())?;
    NEXT_PLAN_ID.save(deps.storage, &1)?;
    Ok(Response::new().add_attribute("action", "instantiate"))
}

#[cfg_attr(not(feature = "library"), entry_point)]
pub fn execute(
    deps: DepsMut,
    env: Env,
    info: MessageInfo,
    msg: ExecuteMsg,
) -> Result<Response, ContractError> {
    match msg {
        ExecuteMsg::Register { commitment } => registry::register(deps, env, info, commitment),
        ExecuteMsg::OpenAccount { account, proof } => {
            registry::open_account(deps, env, account, proof)
        }
        ExecuteMsg::Receive(wrapper) => receive(deps, env, info, wrapper),
        ExecuteMsg::PoolWithdraw { shares } => pool::withdraw(deps, info, shares),
        ExecuteMsg::Checkout {
            merchant,
            order_id,
            price,
            tenor,
        } => credit::checkout(deps, env, info, merchant, order_id, price, tenor),
        ExecuteMsg::Borrow { amount, tenor } => credit::borrow(deps, env, info, amount, tenor),
        ExecuteMsg::PayInstallment { plan_id } => credit::pay(deps, env, info, plan_id),
        ExecuteMsg::SetAutodebit { on } => credit::set_autodebit(deps, info, on),
        ExecuteMsg::Autodebit { account, plan_id } => {
            credit::autodebit(deps, env, account, plan_id)
        }
        ExecuteMsg::MarkDefault { account } => credit::mark_default(deps, env, account),
        ExecuteMsg::ShieldToBalance { denom, proof } => {
            shield::to_balance(deps, info, denom, proof)
        }
        ExecuteMsg::BalanceToShield { notes } => {
            shield::balance_to_shield(deps, env, info, notes)
        }
        ExecuteMsg::ShieldWithdraw {
            denom,
            proof,
            recipient,
        } => shield::withdraw(deps, denom, proof, recipient),
        ExecuteMsg::AddMerchant { address, name } => admin::add_merchant(deps, info, address, name),
        ExecuteMsg::RemoveMerchant { address } => admin::remove_merchant(deps, info, address),
        ExecuteMsg::SetPaused { paused } => admin::set_paused(deps, info, paused),
    }
}

/// tUSDT arrives only through a cw20 `Send` from the configured token contract.
fn receive(
    deps: DepsMut,
    env: Env,
    info: MessageInfo,
    wrapper: Cw20ReceiveMsg,
) -> Result<Response, ContractError> {
    let cfg = CONFIG.load(deps.storage)?;
    if info.sender != cfg.tusdt {
        return Err(ContractError::WrongToken);
    }
    if wrapper.amount.is_zero() {
        return Err(ContractError::InvalidAmount);
    }
    let sender = deps.api.addr_validate(&wrapper.sender)?;
    match from_json(&wrapper.msg)? {
        ReceiveMsg::TopUp {} => credit::top_up(deps, sender, wrapper.amount),
        ReceiveMsg::PoolDeposit {} => pool::deposit(deps, sender, wrapper.amount),
        ReceiveMsg::ShieldDeposit { notes } => {
            shield::deposit(deps, env, sender, wrapper.amount, notes)
        }
    }
}

#[cfg_attr(not(feature = "library"), entry_point)]
pub fn query(deps: Deps, env: Env, msg: QueryMsg) -> StdResult<Binary> {
    query::query(deps, env, msg)
}

/// A tUSDT transfer out of this contract.
pub fn tusdt_transfer(cfg: &Config, to: &Addr, amount: Uint128) -> StdResult<CosmosMsg> {
    Ok(WasmMsg::Execute {
        contract_addr: cfg.tusdt.to_string(),
        msg: to_json_binary(&Cw20ExecuteMsg::Transfer {
            recipient: to.to_string(),
            amount,
        })?,
        funds: vec![],
    }
    .into())
}

pub fn ensure_not_paused(store: &dyn Storage) -> Result<(), ContractError> {
    if PAUSED.load(store)? {
        return Err(ContractError::Paused);
    }
    Ok(())
}

pub fn load_account(store: &dyn Storage, addr: &Addr) -> Result<Account, ContractError> {
    ACCOUNTS
        .may_load(store, addr)?
        .ok_or(ContractError::NoAccount)
}

/// The note tree and proof scope for one denomination.
pub fn note_tree(cfg: &Config, denom: Uint128) -> Result<(&'static Tree<'static>, Uint256), ContractError> {
    let tree: &'static Tree<'static> = match denom.u128() {
        1_000_000 => &NOTES_1,
        10_000_000 => &NOTES_10,
        100_000_000 => &NOTES_100,
        _ => return Err(ContractError::WrongDenomination),
    };
    let scope = cfg
        .note_scopes
        .iter()
        .find(|n| n.denom == denom)
        .ok_or(ContractError::WrongDenomination)?
        .scope;
    Ok((tree, scope))
}
