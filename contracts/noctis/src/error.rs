use cosmwasm_std::{StdError, Uint128};
use thiserror::Error;

/// Every expected failure. The message starts with a stable code that the web maps to user text.
#[derive(Error, Debug, PartialEq)]
pub enum ContractError {
    #[error(transparent)]
    Std(#[from] StdError),
    #[error("Unauthorized")]
    Unauthorized,
    #[error("Paused")]
    Paused,
    #[error("InvalidConfig: {0}")]
    InvalidConfig(String),
    #[error("NoActiveDid: {address} has no active ME ID")]
    NoActiveDid { address: String },
    #[error("KycTooLow: need level {need}, have level {have}")]
    KycTooLow { need: u8, have: u8 },
    #[error("AlreadyRegistered")]
    AlreadyRegistered,
    #[error("CommitmentUsed")]
    CommitmentUsed,
    #[error("NotAFieldElement")]
    NotAFieldElement,
    #[error("TreeFull")]
    TreeFull,
    #[error("UnknownRoot")]
    UnknownRoot,
    #[error("WrongDepth")]
    WrongDepth,
    #[error("WrongScope")]
    WrongScope,
    #[error("WrongMessage")]
    WrongMessage,
    #[error("InvalidProof")]
    InvalidProof,
    #[error("NullifierUsed")]
    NullifierUsed,
    #[error("AccountExists")]
    AccountExists,
    #[error("AccountHasDid: a Noctis account must be a fresh address")]
    AccountHasDid,
    #[error("NoAccount")]
    NoAccount,
    #[error("AccountBlocked")]
    AccountBlocked,
    #[error("MerchantNotAllowed")]
    MerchantNotAllowed,
    #[error("InvalidTenor")]
    InvalidTenor,
    #[error("InvalidAmount")]
    InvalidAmount,
    #[error("DuplicateOrder")]
    DuplicateOrder,
    #[error("LimitExceeded: free limit is {free}")]
    LimitExceeded { free: Uint128 },
    #[error("CashLimitExceeded: free cash limit is {free}")]
    CashLimitExceeded { free: Uint128 },
    #[error("TierTooLow")]
    TierTooLow,
    #[error("PoolCashTooLow: free cash is {free}")]
    PoolCashTooLow { free: Uint128 },
    #[error("BalanceTooLow: need {need}, have {have}")]
    BalanceTooLow { need: Uint128, have: Uint128 },
    #[error("NoPlan")]
    NoPlan,
    #[error("NothingDue")]
    NothingDue,
    #[error("NotOverdue")]
    NotOverdue,
    #[error("AutodebitOff")]
    AutodebitOff,
    #[error("NotEnoughShares")]
    NotEnoughShares,
    #[error("WrongToken")]
    WrongToken,
    #[error("WrongDenomination")]
    WrongDenomination,
    #[error("AmountTooSmall: minimum is {min}")]
    AmountTooSmall { min: Uint128 },
    #[error("TooManyPlans")]
    TooManyPlans,
    #[error("AnonymitySetTooSmall: root covers {leaves} leaves, minimum is {min}")]
    AnonymitySetTooSmall { leaves: u64, min: u32 },
}
