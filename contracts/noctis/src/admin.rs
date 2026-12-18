use cosmwasm_std::{DepsMut, MessageInfo, Response};

use crate::error::ContractError;
use crate::state::{CONFIG, MERCHANTS, PAUSED};

/// The admin can only manage merchants and pause. It cannot move funds or change parameters.
fn ensure_admin(deps: &DepsMut, info: &MessageInfo) -> Result<(), ContractError> {
    if CONFIG.load(deps.storage)?.admin != info.sender {
        return Err(ContractError::Unauthorized);
    }
    Ok(())
}

pub fn add_merchant(
    deps: DepsMut,
    info: MessageInfo,
    address: String,
    name: String,
) -> Result<Response, ContractError> {
    ensure_admin(&deps, &info)?;
    let merchant = deps.api.addr_validate(&address)?;
    MERCHANTS.save(deps.storage, &merchant, &name)?;
    Ok(Response::new()
        .add_attribute("action", "add_merchant")
        .add_attribute("merchant", merchant)
        .add_attribute("name", name))
}

pub fn remove_merchant(
    deps: DepsMut,
    info: MessageInfo,
    address: String,
) -> Result<Response, ContractError> {
    ensure_admin(&deps, &info)?;
    let merchant = deps.api.addr_validate(&address)?;
    MERCHANTS.remove(deps.storage, &merchant);
    Ok(Response::new()
        .add_attribute("action", "remove_merchant")
        .add_attribute("merchant", merchant))
}

pub fn set_paused(deps: DepsMut, info: MessageInfo, paused: bool) -> Result<Response, ContractError> {
    ensure_admin(&deps, &info)?;
    PAUSED.save(deps.storage, &paused)?;
    Ok(Response::new()
        .add_attribute("action", "set_paused")
        .add_attribute("paused", paused.to_string()))
}
