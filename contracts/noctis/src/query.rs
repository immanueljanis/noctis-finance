use cosmwasm_std::{to_json_binary, Binary, Decimal, Deps, Env, Order, StdError, StdResult, Uint256};
use cw_storage_plus::Bound;

use crate::contract::note_tree;
use crate::money::{cash_limit, limit, tier};
use crate::msg::{
    AccountResponse, MerchantResponse, PoolResponse, PositionResponse, QueryMsg, StatsResponse,
    TreeResponse,
};
use crate::state::{
    Plan, ACCOUNTS, ACCOUNT_PLANS, CONFIG, MERCHANTS, NOTE_NULLIFIERS, NULLIFIERS, OPEN_PLANS,
    ORDERS, PLANS, POOL, REGISTERED_ADDRS, SHARES, STATS,
};
use crate::tree::{Tree, MEMBERS};
use crate::money::amount_for_shares;

const DEFAULT_LIMIT: u32 = 100;
const MAX_LIMIT: u32 = 500;

pub fn query(deps: Deps, _env: Env, msg: QueryMsg) -> StdResult<Binary> {
    match msg {
        QueryMsg::Config {} => to_json_binary(&CONFIG.load(deps.storage)?),
        QueryMsg::Account { address } => to_json_binary(&account(deps, address)?),
        QueryMsg::Plans {
            account,
            start_after,
            limit,
        } => {
            let addr = deps.api.addr_validate(&account)?;
            let plans = ACCOUNT_PLANS
                .prefix(&addr)
                .keys(
                    deps.storage,
                    start_after.map(Bound::exclusive),
                    None,
                    Order::Ascending,
                )
                .take(page(limit))
                .map(|id| PLANS.load(deps.storage, id?))
                .collect::<StdResult<Vec<Plan>>>()?;
            to_json_binary(&plans)
        }
        QueryMsg::Plan { id } => to_json_binary(&PLANS.load(deps.storage, id)?),
        QueryMsg::Order { merchant, order_id } => {
            let merchant = deps.api.addr_validate(&merchant)?;
            let plan = ORDERS
                .may_load(deps.storage, (&merchant, &order_id))?
                .map(|id| PLANS.load(deps.storage, id))
                .transpose()?;
            to_json_binary(&plan)
        }
        QueryMsg::OpenPlans { start_after, limit } => {
            let plans = OPEN_PLANS
                .keys(
                    deps.storage,
                    start_after.map(Bound::exclusive),
                    None,
                    Order::Ascending,
                )
                .take(page(limit))
                .map(|id| PLANS.load(deps.storage, id?))
                .collect::<StdResult<Vec<Plan>>>()?;
            to_json_binary(&plans)
        }
        QueryMsg::Pool {} => to_json_binary(&pool(deps)?),
        QueryMsg::Position { address } => {
            let addr = deps.api.addr_validate(&address)?;
            let shares = SHARES.may_load(deps.storage, &addr)?.unwrap_or_default();
            let p = POOL.load(deps.storage)?;
            to_json_binary(&PositionResponse {
                shares,
                value: amount_for_shares(shares, p.total_shares, p.value()),
            })
        }
        QueryMsg::Merchants {} => {
            let list = MERCHANTS
                .range(deps.storage, None, None, Order::Ascending)
                .map(|r| {
                    r.map(|(address, name)| MerchantResponse {
                        address: address.to_string(),
                        name,
                    })
                })
                .collect::<StdResult<Vec<_>>>()?;
            to_json_binary(&list)
        }
        QueryMsg::Members { start_after, limit } => {
            to_json_binary(&MEMBERS.leaves(deps.storage, start_after, page(limit) as u32)?)
        }
        QueryMsg::MemberTree {} => to_json_binary(&tree(deps, &MEMBERS)?),
        QueryMsg::Notes {
            denom,
            start_after,
            limit,
        } => {
            let cfg = CONFIG.load(deps.storage)?;
            let (t, _) = note_tree(&cfg, denom).map_err(|e| StdError::generic_err(e.to_string()))?;
            to_json_binary(&t.leaves(deps.storage, start_after, page(limit) as u32)?)
        }
        QueryMsg::NoteTree { denom } => {
            let cfg = CONFIG.load(deps.storage)?;
            let (t, _) = note_tree(&cfg, denom).map_err(|e| StdError::generic_err(e.to_string()))?;
            to_json_binary(&tree(deps, t)?)
        }
        QueryMsg::IsRegistered { address } => {
            let addr = deps.api.addr_validate(&address)?;
            to_json_binary(&REGISTERED_ADDRS.has(deps.storage, &addr))
        }
        QueryMsg::NullifierUsed { nullifier } => {
            let key = nullifier.to_be_bytes();
            to_json_binary(
                &(NULLIFIERS.has(deps.storage, &key) || NOTE_NULLIFIERS.has(deps.storage, &key)),
            )
        }
        QueryMsg::Stats {} => {
            let s = STATS.load(deps.storage)?;
            to_json_binary(&StatsResponse {
                members: MEMBERS.meta(deps.storage)?.size,
                accounts: s.accounts,
                plans: s.plans,
                defaults: s.defaults,
            })
        }
    }
}

fn page(limit: Option<u32>) -> usize {
    limit.unwrap_or(DEFAULT_LIMIT).min(MAX_LIMIT) as usize
}

fn account(deps: Deps, address: String) -> StdResult<Option<AccountResponse>> {
    let addr = deps.api.addr_validate(&address)?;
    let Some(acc) = ACCOUNTS.may_load(deps.storage, &addr)? else {
        return Ok(None);
    };
    let cfg = CONFIG.load(deps.storage)?;
    let t = tier(&acc);
    let lim = limit(&cfg, t);
    let cash = cash_limit(&cfg, t);
    Ok(Some(AccountResponse {
        address: addr.to_string(),
        tier: t,
        limit: lim,
        free_limit: lim.saturating_sub(acc.open_principal),
        cash_limit: cash,
        free_cash_limit: cash
            .saturating_sub(acc.open_cash)
            .min(lim.saturating_sub(acc.open_principal)),
        account: acc,
    }))
}

fn pool(deps: Deps) -> StdResult<PoolResponse> {
    let p = POOL.load(deps.storage)?;
    let value = p.value();
    let share_value = if p.total_shares.is_zero() {
        Decimal::one()
    } else {
        Decimal::from_ratio(value, p.total_shares)
    };
    Ok(PoolResponse {
        cash: p.cash,
        outstanding: p.outstanding,
        value,
        total_shares: p.total_shares,
        share_value,
        written_off: p.written_off,
        recovered: p.recovered,
        fees_to_lenders: p.fees_to_lenders,
        protocol_fees: p.protocol_fees,
    })
}

fn tree(deps: Deps, t: &Tree) -> StdResult<TreeResponse> {
    let meta = t.meta(deps.storage)?;
    let root: Uint256 = t.root(deps.storage)?;
    Ok(TreeResponse {
        root,
        size: meta.size,
        depth: meta.depth,
    })
}
