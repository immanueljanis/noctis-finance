<#
.SYNOPSIS
Builds the Noctis contracts for ME (wasmvm 1.4.1) and copies them to artifacts/.

.DESCRIPTION
ME rejects wasm from Rust 1.82 or later, so the build uses Rust 1.81.
Set CARGO_TARGET_DIR to put the build output on a disk with free space.
To refresh Cargo.lock, run with stable cargo and CARGO_RESOLVER_INCOMPATIBLE_RUST_VERSIONS=fallback,
then pin ahash 0.8.11 (newer ahash pulls getrandom 0.4, which does not build for CosmWasm).
#>
$ErrorActionPreference = "Continue"
$root = Split-Path -Parent $PSScriptRoot
$contracts = Join-Path $root "contracts"
$out = Join-Path $root "artifacts"
$target = if ($env:CARGO_TARGET_DIR) { $env:CARGO_TARGET_DIR } else { Join-Path $contracts "target" }

$env:RUSTFLAGS = "-C link-arg=-s"
Push-Location $contracts
try {
    cargo +1.81.0 build --release --lib --target wasm32-unknown-unknown --locked
    if ($LASTEXITCODE -ne 0) { throw "cargo build failed" }
} finally {
    Pop-Location
    Remove-Item Env:RUSTFLAGS
}

New-Item -ItemType Directory -Force $out | Out-Null
$wasmOpt = Join-Path $root "node_modules\binaryen\bin\wasm-opt"
foreach ($name in "tusdt", "noctis") {
    $raw = Join-Path $target "wasm32-unknown-unknown\release\$name.wasm"
    $wasm = Join-Path $out "$name.wasm"
    node $wasmOpt -Oz --signext-lowering $raw -o $wasm
    if ($LASTEXITCODE -ne 0) { throw "wasm-opt failed for $name" }
    $size = (Get-Item $wasm).Length
    $hash = (Get-FileHash $wasm -Algorithm SHA256).Hash.ToLower()
    "{0,-8} {1,9} bytes  sha256 {2}" -f $name, $size, $hash
    if ($size -gt 800KB) { throw "$name is over 800 KiB, the chain upload limit" }
}
node (Join-Path $PSScriptRoot "float-scan.mjs") (Join-Path $out "tusdt.wasm") (Join-Path $out "noctis.wasm")
if ($LASTEXITCODE -ne 0) { throw "float instructions found" }
