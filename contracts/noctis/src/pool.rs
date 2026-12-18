use cosmwasm_std::{Addr, DepsMut, MessageInfo, Response, Uint128};

use crate::contract::{ensure_not_paused, tusdt_transfer};
use crate::error::ContractError;
use crate::money::{amount_for_shares, shares_for_deposit};
use crate::state::{CONFIG, POOL, SHARES};

/// A lender deposits tUSDT and gets shares at the current share value. No ME ID is needed.
pub fn deposit(deps: DepsMut, lender: Addr, amount: Uint128) -> Result<Response, ContractError> {
    ensure_not_paused(deps.storage)?;
    let mut pool = POOL.load(deps.storage)?;
    let shares = shares_for_deposit(amount, pool.total_shares, pool.value())?;
    if shares.is_zero() {
        return Err(ContractError::InvalidAmount);
    }
    pool.cash += amount;
    pool.total_shares += shares;
    POOL.save(deps.storage, &pool)?;
    SHARES.update(deps.storage, &lender, |s| -> Result<_, ContractError> {
        Ok(s.unwrap_or_default() + shares)
    })?;
    Ok(Response::new()
        .add_attribute("action", "pool_deposit")
        .add_attribute("lender", lender)
        .add_attribute("amount", amount)
        .add_attribute("shares", shares))
}

/// A lender burns shares for tUSDT, up to the free cash in the pool. Works when paused.
/// Shares worth 0 after rounding burn with no transfer, because cw20-base rejects a 0 transfer.
pub fn withdraw(deps: DepsMut, info: MessageInfo, shares: Uint128) -> Result<Response, ContractError> {
    let owned = SHARES.may_load(deps.storage, &info.sender)?.unwrap_or_default();
    if shares.is_zero() || shares > owned {
        return Err(ContractError::NotEnoughShares);
    }
    let mut pool = POOL.load(deps.storage)?;
    let amount = amount_for_shares(shares, pool.total_shares, pool.value());
    if amount > pool.cash {
        return Err(ContractError::PoolCashTooLow { free: pool.cash });
    }
    pool.cash -= amount;
    pool.total_shares -= shares;
    POOL.save(deps.storage, &pool)?;
    SHARES.save(deps.storage, &info.sender, &(owned - shares))?;
    let cfg = CONFIG.load(deps.storage)?;
    let mut res = Response::new();
    if !amount.is_zero() {
        res = res.add_message(tusdt_transfer(&cfg, &info.sender, amount)?);
    }
    Ok(res
        .add_attribute("action", "pool_withdraw")
        .add_attribute("lender", info.sender)
        .add_attribute("shares", shares)
        .add_attribute("amount", amount))
}
