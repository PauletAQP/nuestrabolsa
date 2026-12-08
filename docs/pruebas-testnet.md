# Pruebas del contrato en Stellar testnet

Recorrido completo del contrato Soroban `bolsa-fondo` sobre testnet, generado por
[`contracts/bolsa-fondo/recorrido-testnet.sh`](../contracts/bolsa-fondo/recorrido-testnet.sh)
el 04/12/2026 a las 10:44 (hora de Lima).
Cada fila es una transacción real firmada por quien se indica; el enlace abre su detalle en stellar.expert.

| | |
|---|---|
| Contrato `bolsa-fondo` | [`CDUNBRROSVYM2OYBO2J7A7Y3Y3VSDGV4G74XLP54E7HTNJV5I5VOCEO7`](https://stellar.expert/explorer/testnet/contract/CDUNBRROSVYM2OYBO2J7A7Y3Y3VSDGV4G74XLP54E7HTNJV5I5VOCEO7) |
| Token `SOLES` de prueba | [`CBZZ5MCF5UCZVWYVRVWAGPVUBTC6H4PQ7SN6CY4NXTLYJ5VIISZIHZ7S`](https://stellar.expert/explorer/testnet/contract/CBZZ5MCF5UCZVWYVRVWAGPVUBTC6H4PQ7SN6CY4NXTLYJ5VIISZIHZ7S) |
| Bolsa de esta corrida | `demo-20261204-104239` |
| Tesorero | [`GDXGOYKU…`](https://stellar.expert/explorer/testnet/account/GDXGOYKUNCDKF4GNDTOC6JVPNFR3IDAGGSJ6ES35MOVLDB2KGU3RTNGL) |
| Presidente | [`GDA6CSCH…`](https://stellar.expert/explorer/testnet/account/GDA6CSCHMRCCAXEKTITET2JBK3CN7HRSB4I5PS47UL6R6FGSOROGI2RC) |
| Secretaria | [`GBUUGYSG…`](https://stellar.expert/explorer/testnet/account/GBUUGYSGVVHTMBOM3MYF4YDDVEGZ5WS6BM57PWYW2COMGKVZ3H5SXAVV) |
| Proveedor | [`GDQXWXMO…`](https://stellar.expert/explorer/testnet/account/GDQXWXMOZVFYV4OG6OPO57BHKHGW3OQXBZGPUTGEMEIHUUOI3VDO5NMI) |

## Transacciones

| # | Paso | Firma | Transacción |
|---|---|---|---|
| 1 | Crear la bolsa con 3 responsables | admin de la app | [`c411e3c8d376…`](https://stellar.expert/explorer/testnet/tx/c411e3c8d376b62f04bc1a264b68b1b631cc56d10f214aa56a4a45d9b72a9e0e) |
| 2 | Familia deposita S/ 300.00 | familia | [`37342676e6ef…`](https://stellar.expert/explorer/testnet/tx/37342676e6efe33b2cb7b26f3f5c1a72197369f0f2dc638931af7cc1d757ba57) |
| 3 | Tesorero propone pagar S/ 120.00 al proveedor (1 de 3) | tesorero | [`437648e32279…`](https://stellar.expert/explorer/testnet/tx/437648e32279464345ae3afd67f038b595ca8c1c6caa2a297e7b4a1e38dc71d5) |
| 4 | Presidente aprueba (2 de 3): todavía no se paga | presidente | [`fd0afcb5b7d3…`](https://stellar.expert/explorer/testnet/tx/fd0afcb5b7d3fd8f4172f2d75fc4e010b6ad80861c2501bdaa38448ae5eecf2f) |
| 5 | Secretaria aprueba (3 de 3): el contrato paga al proveedor | secretaria | [`03fe78f3ef08…`](https://stellar.expert/explorer/testnet/tx/03fe78f3ef0821297089b84eeaee69ae1c38641c76daeb97b8c9f87d0a464bf3) |
| 6 | Tesorero propone otro pago de S/ 80.00 | tesorero | [`7278b54bbf39…`](https://stellar.expert/explorer/testnet/tx/7278b54bbf39e9e44ffa31e253d6276798a87e8e8e140505e5e44fea223c2ca0) |
| 7 | Presidente rechaza: se anula y se libera la reserva | presidente | [`369e036ed071…`](https://stellar.expert/explorer/testnet/tx/369e036ed07192f7f3b9fc5aa9c036b90fc5deddf27d6aa9ae70065c85963e91) |

## Lo que el contrato impidió

Estos intentos los rechaza el contrato en la simulación, así que nunca llegan a la red.

| Intento | Error del contrato |
|---|---|
| La familia intenta aprobar el pago | `NoEsResponsable` (`Error(Contract, #7)`) |
| El presidente intenta aprobar dos veces | `YaAprobo` (`Error(Contract, #13)`) |
| Proponer S/ 150.00 cuando solo quedan S/ 100.00 libres | `SaldoInsuficiente` (`Error(Contract, #8)`) |

## Estado final (leído del contrato)

| | |
|---|---|
| Saldo de la bolsa | S/ 180.00 (300 depositados − 120 pagados) |
| Reservado por pagos pendientes | S/ 0.00 |
| Pago `polos-promocion` | `Pagado` |
| Pago `banda-musical` | `Rechazado` |
| SOLES recibidos por el proveedor | S/ 120.00 |

## Qué demuestra

- El dinero sale del contrato **solo con la tercera aprobación**: con 2 de 3 el pago sigue pendiente.
- Quien no es responsable no puede aprobar, y nadie puede aprobar dos veces.
- Proponer un pago **reserva** el monto: no se pueden proponer pagos que superen el saldo libre.
- Un rechazo anula el pago y devuelve lo reservado al saldo disponible.

Este recorrido invoca el contrato directamente, sin pasar por la web, para mostrar que la regla 3 de 3
se cumple on-chain por sí sola. La web de Nuestra Bolsa usa el mismo contrato en cada aporte y decisión
del comité (ver «Cómo funciona» en el README).

Para repetirlo: `pnpm contrato:recorrido`.
