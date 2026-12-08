#!/usr/bin/env bash
# Recorre el contrato bolsa-fondo ya desplegado en Stellar TESTNET y deja la evidencia
# (pasos, firmantes y enlaces a stellar.expert) en docs/pruebas-testnet.md.
#
#   1. crea una bolsa con 3 responsables (tesorero, presidente, secretario)
#   2. una familia deposita SOLES de prueba
#   3. pago completo: propone el tesorero (1/3), aprueba el presidente (2/3), aprueba la secretaria (3/3)
#      y el contrato le paga al proveedor
#   4. segundo pago rechazado: lo reservado vuelve a estar disponible
#   5. intentos que el contrato debe impedir (no responsable, saldo insuficiente, doble aprobación)
#
# Uso: pnpm contrato:recorrido   (o bash contracts/bolsa-fondo/recorrido-testnet.sh [CONTRACT_ID])
# Requiere: Stellar CLI y las identidades que crea desplegar-testnet.sh (nb-fondo-admin, nb-soles).
# Se puede volver a ejecutar: cada corrida usa una bolsa nueva.
set -euo pipefail

RED=testnet
export STELLAR_RPC_URL="https://soroban-testnet.stellar.org"
export STELLAR_NETWORK_PASSPHRASE="Test SDF Network ; September 2015"
EXPLORADOR="https://stellar.expert/explorer/testnet"
DIR="$(cd "$(dirname "$0")" && pwd)"
SALIDA="$DIR/../../docs/pruebas-testnet.md"

CONTRATO="${1:-${BOLSA_FONDO_CONTRACT_ID:-CDUNBRROSVYM2OYBO2J7A7Y3Y3VSDGV4G74XLP54E7HTNJV5I5VOCEO7}}"
ADMIN=nb-fondo-admin
EMISOR=nb-soles
SOL=10000000 # SOLES tiene 7 decimales: 1 sol = 10_000_000 unidades

# --- Cuentas -----------------------------------------------------------------
for id in nb-tesorero nb-presidente nb-secretario nb-familia nb-proveedor; do
  if ! stellar keys address "$id" >/dev/null 2>&1; then
    stellar keys generate "$id" --network "$RED" --fund >/dev/null
  else
    stellar keys fund "$id" --network "$RED" >/dev/null 2>&1 || true
  fi
done
addr() { stellar keys address "$1"; }
TESORERO=$(addr nb-tesorero); PRESIDENTE=$(addr nb-presidente); SECRETARIO=$(addr nb-secretario)
FAMILIA=$(addr nb-familia); PROVEEDOR=$(addr nb-proveedor)
ACTIVO="SOLES:$(addr "$EMISOR")"
TOKEN="$(stellar contract id asset --asset "$ACTIVO" --network "$RED")"

BOLSA="demo-$(date +%Y%m%d-%H%M%S)"
PAGO_OK="polos-promocion"
PAGO_NO="banda-musical"

# --- Registro de evidencia ---------------------------------------------------
FILAS=""
N=0
ERR="$(mktemp)"
trap 'rm -f "$ERR"' EXIT

# ejecutar "<descripción>" "<firma>" <comando...>: envía la transacción y anota su hash.
ejecutar() {
  local paso="$1" firma="$2"; shift 2
  if ! "$@" >/dev/null 2>"$ERR"; then
    echo "✗ $paso" >&2; cat "$ERR" >&2; exit 1
  fi
  local hash
  hash="$(grep -oE 'Signing transaction: [0-9a-f]{64}' "$ERR" | tail -1 | awk '{print $3}')"
  N=$((N + 1))
  echo "✓ $N. $paso"
  FILAS+="| $N | $paso | $firma | [\`${hash:0:12}…\`]($EXPLORADOR/tx/$hash) |"$'\n'
}

# debe_fallar "<descripción>" <Error> <código> <comando...>: el contrato tiene que rechazarlo con ese error
# (los códigos son los del enum Error de src/lib.rs).
RECHAZOS=""
debe_fallar() {
  local paso="$1" esperado="$2" numero="$3"; shift 3
  if "$@" >/dev/null 2>"$ERR"; then
    echo "✗ $paso: el contrato lo permitió y no debía" >&2; exit 1
  fi
  local codigo="Error(Contract, #$numero)"
  if ! grep -qF "$codigo" "$ERR"; then
    echo "✗ $paso: se esperaba $esperado ($codigo) y falló por otro motivo" >&2; cat "$ERR" >&2; exit 1
  fi
  echo "✓ bloqueado: $paso → $esperado"
  RECHAZOS+="| $paso | \`$esperado\` (\`$codigo\`) |"$'\n'
}

invocar() { local firma="$1"; shift; stellar contract invoke --id "$CONTRATO" --source "$firma" --network "$RED" -- "$@"; }
leer() { stellar contract invoke --id "$CONTRATO" --source "$ADMIN" --network "$RED" --send=no -- "$@"; }
saldo_token() { stellar contract invoke --id "$TOKEN" --source "$ADMIN" --network "$RED" --send=no -- balance --id "$1" | tr -d '"'; }
soles() { awk -v u="$1" -v s="$SOL" 'BEGIN { printf "S/ %.2f", u / s }'; }

echo "Contrato: $CONTRATO"
echo "Bolsa:    $BOLSA"
echo

# --- Preparación: la familia y el proveedor aceptan SOLES; la familia recibe 500 ---
for id in nb-familia nb-proveedor; do
  stellar tx new change-trust --source "$id" --line "$ACTIVO" --network "$RED" >/dev/null 2>&1 || true
done
stellar tx new payment --source "$EMISOR" --destination "$FAMILIA" --asset "$ACTIVO" \
  --amount $((500 * SOL)) --network "$RED" >/dev/null 2>&1
PROVEEDOR_ANTES="$(saldo_token "$PROVEEDOR")"

# --- Recorrido -----------------------------------------------------------------
ejecutar "Crear la bolsa con 3 responsables" "admin de la app" \
  invocar "$ADMIN" crear_bolsa --bolsa_id "$BOLSA" --responsables "[\"$TESORERO\",\"$PRESIDENTE\",\"$SECRETARIO\"]"

ejecutar "Familia deposita S/ 300.00" "familia" \
  invocar nb-familia depositar --bolsa_id "$BOLSA" --desde "$FAMILIA" --monto $((300 * SOL))

ejecutar "Tesorero propone pagar S/ 120.00 al proveedor (1 de 3)" "tesorero" \
  invocar nb-tesorero proponer --bolsa_id "$BOLSA" --pago_id "$PAGO_OK" --proponente "$TESORERO" \
  --destino "$PROVEEDOR" --monto $((120 * SOL)) --dias 7

debe_fallar "La familia intenta aprobar el pago" "NoEsResponsable" 7 \
  invocar nb-familia aprobar --bolsa_id "$BOLSA" --pago_id "$PAGO_OK" --responsable "$FAMILIA"

ejecutar "Presidente aprueba (2 de 3): todavía no se paga" "presidente" \
  invocar nb-presidente aprobar --bolsa_id "$BOLSA" --pago_id "$PAGO_OK" --responsable "$PRESIDENTE"

if [ "$(saldo_token "$PROVEEDOR")" -ne "$PROVEEDOR_ANTES" ]; then
  echo "✗ Con 2 de 3 aprobaciones el proveedor ya recibió dinero" >&2; exit 1
fi
echo "✓ con 2 de 3 el proveedor todavía no recibió nada"

debe_fallar "El presidente intenta aprobar dos veces" "YaAprobo" 13 \
  invocar nb-presidente aprobar --bolsa_id "$BOLSA" --pago_id "$PAGO_OK" --responsable "$PRESIDENTE"

ejecutar "Secretaria aprueba (3 de 3): el contrato paga al proveedor" "secretaria" \
  invocar nb-secretario aprobar --bolsa_id "$BOLSA" --pago_id "$PAGO_OK" --responsable "$SECRETARIO"

ejecutar "Tesorero propone otro pago de S/ 80.00" "tesorero" \
  invocar nb-tesorero proponer --bolsa_id "$BOLSA" --pago_id "$PAGO_NO" --proponente "$TESORERO" \
  --destino "$PROVEEDOR" --monto $((80 * SOL)) --dias 7

debe_fallar "Proponer S/ 150.00 cuando solo quedan S/ 100.00 libres" "SaldoInsuficiente" 8 \
  invocar nb-tesorero proponer --bolsa_id "$BOLSA" --pago_id "excede-saldo" --proponente "$TESORERO" \
  --destino "$PROVEEDOR" --monto $((150 * SOL)) --dias 7

ejecutar "Presidente rechaza: se anula y se libera la reserva" "presidente" \
  invocar nb-presidente rechazar --bolsa_id "$BOLSA" --pago_id "$PAGO_NO" --responsable "$PRESIDENTE"

# --- Estado final ----------------------------------------------------------------
SALDO="$(leer saldo --bolsa_id "$BOLSA" | tr -d '"')"
RESERVADO="$(leer reservado --bolsa_id "$BOLSA" | tr -d '"')"
RECIBIDO=$(( $(saldo_token "$PROVEEDOR") - PROVEEDOR_ANTES ))
ESTADO_OK="$(leer pago --bolsa_id "$BOLSA" --pago_id "$PAGO_OK" | grep -oE '"estado":"[A-Za-z]+"' | cut -d'"' -f4)"
ESTADO_NO="$(leer pago --bolsa_id "$BOLSA" --pago_id "$PAGO_NO" | grep -oE '"estado":"[A-Za-z]+"' | cut -d'"' -f4)"

[ "$SALDO" -eq $((180 * SOL)) ] && [ "$RESERVADO" -eq 0 ] && [ "$RECIBIDO" -eq $((120 * SOL)) ] || {
  echo "✗ El estado final no es el esperado: saldo=$SALDO reservado=$RESERVADO recibido=$RECIBIDO" >&2; exit 1; }

echo
echo "Saldo $(soles "$SALDO") · reservado $(soles "$RESERVADO") · proveedor recibió $(soles "$RECIBIDO")"

# --- Documento ---------------------------------------------------------------------
cat >"$SALIDA" <<EOF
# Pruebas del contrato en Stellar testnet

Recorrido completo del contrato Soroban \`bolsa-fondo\` sobre testnet, generado por
[\`contracts/bolsa-fondo/recorrido-testnet.sh\`](../contracts/bolsa-fondo/recorrido-testnet.sh)
el $(TZ=America/Lima date '+%d/%m/%Y a las %H:%M') (hora de Lima).
Cada fila es una transacción real firmada por quien se indica; el enlace abre su detalle en stellar.expert.

| | |
|---|---|
| Contrato \`bolsa-fondo\` | [\`$CONTRATO\`]($EXPLORADOR/contract/$CONTRATO) |
| Token \`SOLES\` de prueba | [\`$TOKEN\`]($EXPLORADOR/contract/$TOKEN) |
| Bolsa de esta corrida | \`$BOLSA\` |
| Tesorero | [\`${TESORERO:0:8}…\`]($EXPLORADOR/account/$TESORERO) |
| Presidente | [\`${PRESIDENTE:0:8}…\`]($EXPLORADOR/account/$PRESIDENTE) |
| Secretaria | [\`${SECRETARIO:0:8}…\`]($EXPLORADOR/account/$SECRETARIO) |
| Proveedor | [\`${PROVEEDOR:0:8}…\`]($EXPLORADOR/account/$PROVEEDOR) |

## Transacciones

| # | Paso | Firma | Transacción |
|---|---|---|---|
$FILAS
## Lo que el contrato impidió

Estos intentos los rechaza el contrato en la simulación, así que nunca llegan a la red.

| Intento | Error del contrato |
|---|---|
$RECHAZOS
## Estado final (leído del contrato)

| | |
|---|---|
| Saldo de la bolsa | $(soles "$SALDO") (300 depositados − 120 pagados) |
| Reservado por pagos pendientes | $(soles "$RESERVADO") |
| Pago \`$PAGO_OK\` | \`$ESTADO_OK\` |
| Pago \`$PAGO_NO\` | \`$ESTADO_NO\` |
| SOLES recibidos por el proveedor | $(soles "$RECIBIDO") |

## Qué demuestra

- El dinero sale del contrato **solo con la tercera aprobación**: con 2 de 3 el pago sigue pendiente.
- Quien no es responsable no puede aprobar, y nadie puede aprobar dos veces.
- Proponer un pago **reserva** el monto: no se pueden proponer pagos que superen el saldo libre.
- Un rechazo anula el pago y devuelve lo reservado al saldo disponible.

Este recorrido invoca el contrato directamente, sin pasar por la web, para mostrar que la regla 3 de 3
se cumple on-chain por sí sola. La web de Nuestra Bolsa usa el mismo contrato en cada aporte y decisión
del comité (ver «Cómo funciona» en el README).

Para repetirlo: \`pnpm contrato:recorrido\`.
EOF

echo "Evidencia escrita en docs/pruebas-testnet.md"
