#!/usr/bin/env bash
# Despliega el contrato bolsa-fondo en Stellar TESTNET:
#   1. crea (si faltan) las identidades nb-fondo-admin y nb-soles y las fondea con Friendbot
#   2. emite el token «SOLES de prueba» (activo clásico de nb-soles) y despliega su contrato SAC
#   3. compila y despliega bolsa-fondo, y lo inicializa con init(admin, token)
# Se puede volver a ejecutar después de un reinicio de testnet.
# Requiere: Rust con el target wasm32v1-none y Stellar CLI.
set -euo pipefail

RED=testnet
# Stellar CLI también lee el .env del proyecto: fijamos la red completa para que no lo mezcle.
export STELLAR_RPC_URL="https://soroban-testnet.stellar.org"
export STELLAR_NETWORK_PASSPHRASE="Test SDF Network ; September 2015"
ADMIN=nb-fondo-admin
EMISOR=nb-soles
DIR="$(cd "$(dirname "$0")" && pwd)"

for id in "$ADMIN" "$EMISOR"; do
  if ! stellar keys address "$id" >/dev/null 2>&1; then
    stellar keys generate "$id" --network "$RED" --fund
  else
    stellar keys fund "$id" --network "$RED" >/dev/null 2>&1 || true
  fi
done

ACTIVO="SOLES:$(stellar keys address "$EMISOR")"
stellar contract asset deploy --asset "$ACTIVO" --source "$EMISOR" --network "$RED" >/dev/null 2>&1 || true
TOKEN="$(stellar contract id asset --asset "$ACTIVO" --network "$RED")"

cd "$DIR"
stellar contract build
CONTRATO="$(stellar contract deploy --wasm target/wasm32v1-none/release/bolsa_fondo.wasm \
  --source "$ADMIN" --network "$RED")"

stellar contract invoke --id "$CONTRATO" --source "$ADMIN" --network "$RED" -- \
  init --admin "$(stellar keys address "$ADMIN")" --token "$TOKEN"

echo
echo "Token SOLES de prueba : $TOKEN"
echo "Contrato bolsa-fondo  : $CONTRATO"
echo "Explorador            : https://stellar.expert/explorer/testnet/contract/$CONTRATO"
echo
echo "Copia en .env y en Vercel: BOLSA_FONDO_CONTRACT_ID=$CONTRATO"
