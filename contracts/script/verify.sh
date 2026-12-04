#!/usr/bin/env bash
# Verifies the Oracle contracts on the Elysium explorer (Blockscout).
#
#   OWNER=0x… ./script/verify.sh <vault> <oracle>
# The other constructor values default to what the deploy script used.
set -euo pipefail
cd "$(dirname "$0")/.."
VAULT=${1:?Usage: OWNER=0x… ./script/verify.sh <vault> <oracle>}
ORACLE=${2:?}
OWNER=${OWNER:?Set OWNER to the owner (the deployer by default)}
TREASURY=${TREASURY:-$OWNER}
V=(--chain 99901 --verifier blockscout --verifier-url https://elysium.kinetiq.xyz/api/ --watch)
forge verify-contract "$VAULT" src/OracleFeeVault.sol:OracleFeeVault "${V[@]}" --constructor-args "$(cast abi-encode 'constructor(address,address)' "$OWNER" "$TREASURY")"
forge verify-contract "$ORACLE" src/Oracle.sol:Oracle "${V[@]}" --constructor-args "$(cast abi-encode 'constructor(address,address,address,address,uint24,int24,uint16,uint16,uint256,uint256)' \
  "$OWNER" "${POOL_MANAGER:-0xE2e105d3F7209A9DA11f83cCf3E7398a753823F1}" "$VAULT" "${MONTRA_HOOK:-0x6b1216A40B65c83e9c9e18a562C446697B8cf8EC}" \
  "${POOL_FEE:-8388608}" "${TICK_SPACING:-200}" "${FEE_BPS:-100}" "${CREATOR_SHARE_BPS:-5000}" "${REWARD:-500000000000000}" "${MIN_GAP:-300}")"
