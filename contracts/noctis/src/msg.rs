use cosmwasm_schema::{cw_serde, QueryResponses};
use cosmwasm_std::{Decimal, Uint128, Uint256};
use cw20::Cw20ReceiveMsg;

use crate::state::{Account, TenorFee};

/// A Semaphore v4 proof as `@semaphore-protocol/proof` returns it.
/// `points` is the packed Groth16 proof (8 field elements).
#[cw_serde]
pub struct SemaphoreProof {
    pub merkle_tree_depth: u8,
    pub merkle_tree_root: Uint256,
    pub nullifier: Uint256,
    pub message: Uint256,
    pub scope: Uint256,
    pub points: [Uint256; 8],
}

#[cw_serde]
pub struct NoteScopeMsg {
    pub denom: Uint128,
    pub scope: Uint256,
}

#[cw_serde]
pub struct InstantiateMsg {
    pub admin: String,
    pub treasury: String,
    pub tusdt: String,
    pub min_kyc_level: u8,
    pub month_seconds: u64,
    pub grace_seconds: u64,
    pub limits: Vec<Uint128>,
    pub cash_limit_bps: u16,
    pub paylater_fees: Vec<TenorFee>,
    pub cash_fee_bps_per_month: u16,
    pub merchant_fee_bps: u16,
    pub lender_share_bps: u16,
    pub account_scope: Uint256,
    pub note_scopes: Vec<NoteScopeMsg>,
    pub root_history: u32,
    pub min_installment: Uint128,
    pub min_member_set: u32,
    pub min_note_set: u32,
}

#[cw_serde]
pub struct NoteMsg {
    pub denom: Uint128,
    pub commitment: Uint256,
}

#[cw_serde]
pub enum ExecuteMsg {
    Register { commitment: Uint256 },
    OpenAccount { account: String, proof: SemaphoreProof },
    Receive(Cw20ReceiveMsg),
    PoolWithdraw { shares: Uint128 },
    Checkout {
        merchant: String,
        order_id: String,
        price: Uint128,
        tenor: u8,
    },
    Borrow { amount: Uint128, tenor: u8 },
    PayInstallment { plan_id: u64 },
    SetAutodebit { on: bool },
    Autodebit { account: String, plan_id: u64 },
    MarkDefault { account: String },
    ShieldToBalance { denom: Uint128, proof: SemaphoreProof },
    BalanceToShield { notes: Vec<NoteMsg> },
    ShieldWithdraw {
        denom: Uint128,
        proof: SemaphoreProof,
        recipient: String,
    },
    AddMerchant { address: String, name: String },
    RemoveMerchant { address: String },
    SetPaused { paused: bool },
}

/// The `msg` inside a tUSDT `Send` to this contract.
#[cw_serde]
pub enum ReceiveMsg {
    TopUp {},
    PoolDeposit {},
    ShieldDeposit { notes: Vec<NoteMsg> },
}

#[cw_serde]
#[derive(QueryResponses)]
pub enum QueryMsg {
    #[returns(crate::state::Config)]
    Config {},
    #[returns(Option<AccountResponse>)]
    Account { address: String },
    #[returns(Vec<crate::state::Plan>)]
    Plans {
        account: String,
        start_after: Option<u64>,
        limit: Option<u32>,
    },
    #[returns(crate::state::Plan)]
    Plan { id: u64 },
    #[returns(Option<crate::state::Plan>)]
    Order { merchant: String, order_id: String },
    #[returns(Vec<crate::state::Plan>)]
    OpenPlans {
        start_after: Option<u64>,
        limit: Option<u32>,
    },
    #[returns(PoolResponse)]
    Pool {},
    #[returns(PositionResponse)]
    Position { address: String },
    #[returns(Vec<MerchantResponse>)]
    Merchants {},
    #[returns(Vec<Uint256>)]
    Members {
        start_after: Option<u64>,
        limit: Option<u32>,
    },
    #[returns(TreeResponse)]
    MemberTree {},
    #[returns(Vec<Uint256>)]
    Notes {
        denom: Uint128,
        start_after: Option<u64>,
        limit: Option<u32>,
    },
    #[returns(TreeResponse)]
    NoteTree { denom: Uint128 },
    #[returns(bool)]
    IsRegistered { address: String },
    #[returns(bool)]
    NullifierUsed { nullifier: Uint256 },
    #[returns(StatsResponse)]
    Stats {},
}

#[cw_serde]
pub struct AccountResponse {
    pub address: String,
    pub account: Account,
    pub tier: u8,
    pub limit: Uint128,
    pub free_limit: Uint128,
    pub cash_limit: Uint128,
    pub free_cash_limit: Uint128,
}

#[cw_serde]
pub struct PoolResponse {
    pub cash: Uint128,
    pub outstanding: Uint128,
    pub value: Uint128,
    pub total_shares: Uint128,
    pub share_value: Decimal,
    pub written_off: Uint128,
    pub recovered: Uint128,
    pub fees_to_lenders: Uint128,
    pub protocol_fees: Uint128,
}

#[cw_serde]
pub struct PositionResponse {
    pub shares: Uint128,
    pub value: Uint128,
}

#[cw_serde]
pub struct MerchantResponse {
    pub address: String,
    pub name: String,
}

#[cw_serde]
pub struct TreeResponse {
    pub root: Uint256,
    pub size: u64,
    pub depth: u8,
}

#[cw_serde]
pub struct StatsResponse {
    pub members: u64,
    pub accounts: u64,
    pub plans: u64,
    pub defaults: u64,
}
