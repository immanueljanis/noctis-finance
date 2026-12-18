use ark_bn254::{Bn254, Fq, Fq2, G1Affine, G2Affine};
use ark_ec::pairing::Pairing;
use ark_groth16::VerifyingKey;
use ark_serialize::CanonicalSerialize;
use serde_json::Value;
use sha2::{Digest, Sha256};
use std::str::FromStr;

/// sha256 of vk/semaphore-20.json (Semaphore v4.13.0, depth 20). The key decides which proofs
/// pass, so an edited file must stop the build. Change this pin only with a reviewed key change,
/// which also means a new code id.
const VK_SHA256: &str = "6fda771369c19517c8f7575cb9f1d18a8846e46baa1dc0c032bac9492c29559e";

/// Reads the Semaphore depth-20 verification key (snarkjs JSON in vk/), checks its pinned hash,
/// precomputes e(alpha, beta), and writes both as uncompressed arkworks bytes to OUT_DIR/vk20.bin.
/// The contract embeds these bytes, so no pairing for alpha and beta runs on chain.
fn main() {
    let path = std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("vk/semaphore-20.json");
    println!("cargo:rerun-if-changed={}", path.display());
    let raw = std::fs::read(&path).expect("read vk json");
    let hash: String = Sha256::digest(&raw).iter().map(|b| format!("{b:02x}")).collect();
    assert!(
        hash == VK_SHA256,
        "vk/semaphore-20.json changed: its sha256 is {hash}, the pin in build.rs is {VK_SHA256}. \
         Restore the file, or review the new key and update VK_SHA256 (a new key means a new code id)."
    );
    let json: Value = serde_json::from_slice(&raw).expect("parse vk json");

    let vk = VerifyingKey::<Bn254> {
        alpha_g1: g1(&json["vk_alpha_1"]),
        beta_g2: g2(&json["vk_beta_2"]),
        gamma_g2: g2(&json["vk_gamma_2"]),
        delta_g2: g2(&json["vk_delta_2"]),
        gamma_abc_g1: json["IC"].as_array().expect("IC").iter().map(g1).collect(),
    };
    assert_eq!(vk.gamma_abc_g1.len(), 5, "Semaphore has 4 public inputs");
    let alpha_beta = Bn254::pairing(vk.alpha_g1, vk.beta_g2).0;

    let mut bytes = Vec::new();
    vk.serialize_uncompressed(&mut bytes).expect("serialize vk");
    alpha_beta
        .serialize_uncompressed(&mut bytes)
        .expect("serialize alpha_beta");
    let out = std::path::Path::new(&std::env::var("OUT_DIR").unwrap()).join("vk20.bin");
    std::fs::write(out, bytes).expect("write vk20.bin");
}

/// Parses one decimal base-field element.
fn fq(v: &Value) -> Fq {
    Fq::from_str(v.as_str().expect("decimal string")).expect("field element")
}

/// Parses a snarkjs G1 point [x, y, "1"] and checks it.
fn g1(v: &Value) -> G1Affine {
    let p = G1Affine::new_unchecked(fq(&v[0]), fq(&v[1]));
    assert!(
        p.is_on_curve() && p.is_in_correct_subgroup_assuming_on_curve(),
        "bad G1 point in vk"
    );
    p
}

/// Parses a snarkjs G2 point [[x.c0, x.c1], [y.c0, y.c1], ["1", "0"]] and checks it.
fn g2(v: &Value) -> G2Affine {
    let p = G2Affine::new_unchecked(
        Fq2::new(fq(&v[0][0]), fq(&v[0][1])),
        Fq2::new(fq(&v[1][0]), fq(&v[1][1])),
    );
    assert!(
        p.is_on_curve() && p.is_in_correct_subgroup_assuming_on_curve(),
        "bad G2 point in vk"
    );
    p
}
