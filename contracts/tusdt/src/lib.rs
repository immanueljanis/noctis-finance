use cosmwasm_schema::cw_serde;
#[cfg(not(feature = "library"))]
use cosmwasm_std::entry_point;
use cosmwasm_std::{
    Binary, Deps, DepsMut, Env, MessageInfo, Response, StdResult, Uint128,
};
use cw20::{Expiration, MinterResponse};
use cw20_base::allowances::{
    execute_decrease_allowance, execute_increase_allowance, execute_send_from,
    execute_transfer_from,
};
use cw20_base::contract::{
    execute_burn, execute_mint, execute_send, execute_transfer, query as cw20_query,
};
use cw_storage_plus::{Item, Map};

pub use cw20_base::msg::QueryMsg;

/// Faucet settings, fixed at instantiate.
#[cw_serde]
pub struct FaucetConfig {
    pub amount: Uint128,
    pub cooldown_seconds: u64,
}

/// tUSDT setup. The contract mints only through `Faucet`; it is its own minter.
#[cw_serde]
pub struct InstantiateMsg {
    pub name: String,
    pub symbol: String,
    pub decimals: u8,
    pub faucet_amount: Uint128,
    pub faucet_cooldown_seconds: u64,
}

/// The cw20 messages Noctis and its users need, plus `Faucet`.
#[cw_serde]
pub enum ExecuteMsg {
    Faucet {},
    Transfer {
        recipient: String,
        amount: Uint128,
    },
    Send {
        contract: String,
        amount: Uint128,
        msg: Binary,
    },
    Burn {
        amount: Uint128,
    },
    IncreaseAllowance {
        spender: String,
        amount: Uint128,
        expires: Option<Expiration>,
    },
    DecreaseAllowance {
        spender: String,
        amount: Uint128,
        expires: Option<Expiration>,
    },
    TransferFrom {
        owner: String,
        recipient: String,
        amount: Uint128,
    },
    SendFrom {
        owner: String,
        contract: String,
        amount: Uint128,
        msg: Binary,
    },
}

#[derive(thiserror::Error, Debug, PartialEq)]
pub enum ContractError {
    #[error(transparent)]
    Std(#[from] cosmwasm_std::StdError),
    #[error(transparent)]
    Cw20(#[from] cw20_base::ContractError),
    #[error("FaucetCooldown: try again in {wait_seconds} seconds")]
    FaucetCooldown { wait_seconds: u64 },
}

pub const FAUCET: Item<FaucetConfig> = Item::new("faucet");
pub const LAST_CLAIM: Map<&cosmwasm_std::Addr, u64> = Map::new("last_claim");

#[cfg_attr(not(feature = "library"), entry_point)]
pub fn instantiate(
    deps: DepsMut,
    env: Env,
    info: MessageInfo,
    msg: InstantiateMsg,
) -> Result<Response, ContractError> {
    FAUCET.save(
        deps.storage,
        &FaucetConfig {
            amount: msg.faucet_amount,
            cooldown_seconds: msg.faucet_cooldown_seconds,
        },
    )?;
    let base = cw20_base::msg::InstantiateMsg {
        name: msg.name,
        symbol: msg.symbol,
        decimals: msg.decimals,
        initial_balances: vec![],
        mint: Some(MinterResponse {
            minter: env.contract.address.to_string(),
            cap: None,
        }),
        marketing: None,
    };
    Ok(cw20_base::contract::instantiate(deps, env, info, base)?)
}

#[cfg_attr(not(feature = "library"), entry_point)]
pub fn execute(
    deps: DepsMut,
    env: Env,
    info: MessageInfo,
    msg: ExecuteMsg,
) -> Result<Response, ContractError> {
    let res = match msg {
        ExecuteMsg::Faucet {} => return faucet(deps, env, info),
        ExecuteMsg::Transfer { recipient, amount } => {
            execute_transfer(deps, env, info, recipient, amount)
        }
        ExecuteMsg::Send {
            contract,
            amount,
            msg,
        } => execute_send(deps, env, info, contract, amount, msg),
        ExecuteMsg::Burn { amount } => execute_burn(deps, env, info, amount),
        ExecuteMsg::IncreaseAllowance {
            spender,
            amount,
            expires,
        } => execute_increase_allowance(deps, env, info, spender, amount, expires),
        ExecuteMsg::DecreaseAllowance {
            spender,
            amount,
            expires,
        } => execute_decrease_allowance(deps, env, info, spender, amount, expires),
        ExecuteMsg::TransferFrom {
            owner,
            recipient,
            amount,
        } => execute_transfer_from(deps, env, info, owner, recipient, amount),
        ExecuteMsg::SendFrom {
            owner,
            contract,
            amount,
            msg,
        } => execute_send_from(deps, env, info, owner, contract, amount, msg),
    }?;
    Ok(res)
}

/// Mints `faucet.amount` to the sender, at most once per cooldown per address.
fn faucet(deps: DepsMut, env: Env, info: MessageInfo) -> Result<Response, ContractError> {
    let cfg = FAUCET.load(deps.storage)?;
    let now = env.block.time.seconds();
    if let Some(last) = LAST_CLAIM.may_load(deps.storage, &info.sender)? {
        let ready_at = last.saturating_add(cfg.cooldown_seconds);
        if now < ready_at {
            return Err(ContractError::FaucetCooldown {
                wait_seconds: ready_at - now,
            });
        }
    }
    LAST_CLAIM.save(deps.storage, &info.sender, &now)?;
    let minter = MessageInfo {
        sender: env.contract.address.clone(),
        funds: vec![],
    };
    let res = execute_mint(deps, env, minter, info.sender.to_string(), cfg.amount)?;
    Ok(res.add_attribute("faucet", info.sender))
}

#[cfg_attr(not(feature = "library"), entry_point)]
pub fn query(deps: Deps, env: Env, msg: QueryMsg) -> StdResult<Binary> {
    cw20_query(deps, env, msg)
}

#[cfg(test)]
mod tests {
    use super::*;
    use cosmwasm_std::{Addr, Empty};
    use cw20::BalanceResponse;
    use cw_multi_test::{App, Contract, ContractWrapper, Executor};

    fn tusdt() -> Box<dyn Contract<Empty>> {
        Box::new(ContractWrapper::new(execute, instantiate, query))
    }

    fn setup() -> (App, Addr) {
        let mut app = App::default();
        let code = app.store_code(tusdt());
        let addr = app
            .instantiate_contract(
                code,
                Addr::unchecked("deployer"),
                &InstantiateMsg {
                    name: "Test USDT".into(),
                    symbol: "tUSDT".into(),
                    decimals: 6,
                    faucet_amount: Uint128::new(100_000_000),
                    faucet_cooldown_seconds: 600,
                },
                &[],
                "tusdt",
                None,
            )
            .unwrap();
        (app, addr)
    }

    fn balance(app: &App, token: &Addr, who: &str) -> u128 {
        let r: BalanceResponse = app
            .wrap()
            .query_wasm_smart(
                token,
                &QueryMsg::Balance {
                    address: who.into(),
                },
            )
            .unwrap();
        r.balance.u128()
    }

    #[test]
    fn faucet_pays_then_waits_for_cooldown() {
        let (mut app, token) = setup();
        let alice = Addr::unchecked("alice");
        app.execute_contract(alice.clone(), token.clone(), &ExecuteMsg::Faucet {}, &[])
            .unwrap();
        assert_eq!(balance(&app, &token, "alice"), 100_000_000);

        let err = app
            .execute_contract(alice.clone(), token.clone(), &ExecuteMsg::Faucet {}, &[])
            .unwrap_err();
        assert_eq!(
            err.downcast::<ContractError>().unwrap(),
            ContractError::FaucetCooldown { wait_seconds: 600 }
        );

        app.update_block(|b| b.time = b.time.plus_seconds(600));
        app.execute_contract(alice, token.clone(), &ExecuteMsg::Faucet {}, &[])
            .unwrap();
        assert_eq!(balance(&app, &token, "alice"), 200_000_000);
    }

    #[test]
    fn faucet_cooldown_is_per_address() {
        let (mut app, token) = setup();
        app.execute_contract(Addr::unchecked("alice"), token.clone(), &ExecuteMsg::Faucet {}, &[])
            .unwrap();
        app.execute_contract(Addr::unchecked("bob"), token.clone(), &ExecuteMsg::Faucet {}, &[])
            .unwrap();
        assert_eq!(balance(&app, &token, "bob"), 100_000_000);
    }

    #[test]
    fn nobody_else_can_mint() {
        let (app, token) = setup();
        let r: MinterResponse = app
            .wrap()
            .query_wasm_smart(&token, &QueryMsg::Minter {})
            .unwrap();
        assert_eq!(r.minter, token.to_string());
    }

    #[test]
    fn transfer_moves_tokens() {
        let (mut app, token) = setup();
        app.execute_contract(Addr::unchecked("alice"), token.clone(), &ExecuteMsg::Faucet {}, &[])
            .unwrap();
        app.execute_contract(
            Addr::unchecked("alice"),
            token.clone(),
            &ExecuteMsg::Transfer {
                recipient: "bob".into(),
                amount: Uint128::new(30_000_000),
            },
            &[],
        )
        .unwrap();
        assert_eq!(balance(&app, &token, "alice"), 70_000_000);
        assert_eq!(balance(&app, &token, "bob"), 30_000_000);
    }
}
