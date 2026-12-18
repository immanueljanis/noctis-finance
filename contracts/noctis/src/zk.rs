use ark_bn254::{Bn254, Fq, Fq12, Fq2, Fr, G1Affine, G2Affine};
use ark_ff::{BigInt, BigInteger, PrimeField};
use ark_groth16::{Groth16, PreparedVerifyingKey, Proof, VerifyingKey};
use ark_serialize::CanonicalDeserialize;
use cosmwasm_std::Uint256;
use light_poseidon::{Poseidon, PoseidonHasher};
use sha2::{Digest, Sha256};
use sha3::Keccak256;

use crate::error::ContractError;
use crate::msg::SemaphoreProof;

/// Semaphore v4.13.0 depth-20 verification key plus precomputed e(alpha, beta), made by build.rs.
static VK_BYTES: &[u8] = include_bytes!(concat!(env!("OUT_DIR"), "/vk20.bin"));

/// The only proof depth this contract accepts. One key serves every tree up to this depth.
pub const PROOF_DEPTH: u8 = 20;

/// CosmWasm has no randomness source, so any getrandom call fails instead of adding a wasm import.
#[cfg(target_arch = "wasm32")]
fn no_randomness(_: &mut [u8]) -> Result<(), getrandom::Error> {
    Err(getrandom::Error::UNSUPPORTED)
}
#[cfg(target_arch = "wasm32")]
getrandom::register_custom_getrandom!(no_randomness);

/// `uint256(sha256(utf8(text)))`. The app uses the same value for proof messages and scopes,
/// so a proof made for one address or scope fails for any other.
pub fn text_to_uint256(text: &str) -> Uint256 {
    Uint256::from_be_bytes(Sha256::digest(text.as_bytes()).into())
}

/// Semaphore v4 `hash(x) = keccak256(be32(x)) >> 8`, the form of message and scope in the circuit.
pub fn semaphore_hash(value: Uint256) -> Uint256 {
    let digest: [u8; 32] = Keccak256::digest(value.to_be_bytes()).into();
    Uint256::from_be_bytes(digest) >> 8
}

/// Converts to a scalar field element. Fails for values at or above the modulus, so each
/// element has one encoding. Integer only: wasmvm rejects float instructions.
pub fn to_fr(value: Uint256) -> Result<Fr, ContractError> {
    Fr::from_bigint(BigInt(limbs(value))).ok_or(ContractError::NotAFieldElement)
}

fn to_fq(value: Uint256) -> Result<Fq, ContractError> {
    Fq::from_bigint(BigInt(limbs(value))).ok_or(ContractError::NotAFieldElement)
}

/// Little-endian u64 limbs of a big-endian 256-bit value.
fn limbs(value: Uint256) -> [u64; 4] {
    let b = value.to_be_bytes();
    let mut out = [0u64; 4];
    for (i, limb) in out.iter_mut().enumerate() {
        let start = 32 - 8 * (i + 1);
        *limb = u64::from_be_bytes(b[start..start + 8].try_into().expect("8 bytes"));
    }
    out
}

pub fn from_fr(value: Fr) -> Uint256 {
    let bytes: [u8; 32] = value
        .into_bigint()
        .to_bytes_be()
        .try_into()
        .expect("32 bytes");
    Uint256::from_be_bytes(bytes)
}

/// circomlib Poseidon with two inputs (t = 3), the LeanIMT node hash.
pub fn poseidon2(left: Fr, right: Fr) -> Result<Fr, ContractError> {
    let mut hasher = Poseidon::<Fr>::new_circom(2)
        .map_err(|_| ContractError::Std(cosmwasm_std::StdError::generic_err("poseidon")))?;
    hasher
        .hash(&[left, right])
        .map_err(|_| ContractError::Std(cosmwasm_std::StdError::generic_err("poseidon")))
}

/// Checks a Semaphore v4 proof against its own root, nullifier, message and scope.
/// The caller checks that root, message and scope are the values it expects.
/// Packed point order (zk-kit packGroth16Proof): [a.x, a.y, b.x.c1, b.x.c0, b.y.c1, b.y.c0, c.x, c.y].
pub fn verify_semaphore(proof: &SemaphoreProof) -> Result<(), ContractError> {
    if proof.merkle_tree_depth != PROOF_DEPTH {
        return Err(ContractError::WrongDepth);
    }
    let p = proof
        .points
        .iter()
        .map(|v| to_fq(*v))
        .collect::<Result<Vec<_>, _>>()?;
    let a = G1Affine::new_unchecked(p[0], p[1]);
    let b = G2Affine::new_unchecked(Fq2::new(p[3], p[2]), Fq2::new(p[5], p[4]));
    let c = G1Affine::new_unchecked(p[6], p[7]);
    if !(a.is_on_curve()
        && c.is_on_curve()
        && b.is_on_curve()
        && b.is_in_correct_subgroup_assuming_on_curve())
    {
        return Err(ContractError::InvalidProof);
    }
    let inputs = [
        to_fr(proof.merkle_tree_root)?,
        to_fr(proof.nullifier)?,
        to_fr(semaphore_hash(proof.message))?,
        to_fr(semaphore_hash(proof.scope))?,
    ];
    match Groth16::<Bn254>::verify_proof(&prepared_vk(), &Proof { a, b, c }, &inputs) {
        Ok(true) => Ok(()),
        _ => Err(ContractError::InvalidProof),
    }
}

/// Loads the embedded key. Only the G2 line coefficients for gamma and delta are computed here.
fn prepared_vk() -> PreparedVerifyingKey<Bn254> {
    let mut bytes = VK_BYTES;
    let vk = VerifyingKey::<Bn254>::deserialize_uncompressed_unchecked(&mut bytes)
        .expect("embedded vk");
    let alpha_g1_beta_g2 =
        Fq12::deserialize_uncompressed_unchecked(&mut bytes).expect("embedded alpha_beta");
    PreparedVerifyingKey {
        gamma_g2_neg_pc: (-vk.gamma_g2).into(),
        delta_g2_neg_pc: (-vk.delta_g2).into(),
        alpha_g1_beta_g2,
        vk,
    }
}
