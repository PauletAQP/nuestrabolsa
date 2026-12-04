# Nuestra Bolsa

**El fondo de la promoción, a la vista de todos.**

Proyecto del equipo **Paulet** para la buildathon **Stellar Codember Perú 2026**.

| | |
| --- | --- |
| App en vivo | https://nuestrabolsa.vercel.app |
| Video (3 min) | [PEGAR ENLACE] |
| Repositorio | https://github.com/PauletAQP/nuestrabolsa |

---

## Problema

Cada año, miles de familias en Perú juntan por Yape o en efectivo el dinero de la fiesta, el viaje o el anuario de la promoción. Casi siempre el fondo vive en la cuenta o el celular de **una sola persona**, y el resto de las familias tiene que confiar sin poder comprobar nada.

- En 2025 se registraron **más de 2.500 denuncias** contra tesoreros de promociones escolares (Infobae, 24/12/2025).
- Un solo responsable puede mover todo el dinero sin que otro lo apruebe.
- Las familias no ven cuánto hay ni en qué se gastó; solo reciben mensajes de WhatsApp.
- Si alguien cuestiona una cuenta, no existe un registro que no pueda modificarse.

Son denuncias registradas, no condenas, y no existe una cifra oficial del total de promociones afectadas.

## Solución

Nuestra Bolsa es el fondo común de un salón donde **ningún retiro sale sin la aprobación de 3 responsables** (tesorero, presidente y secretario) y donde cada familia puede verificar, por sí misma, que el historial no fue alterado.

- **Familias:** entran con su DNI, pagan su cuota (Yape, Plin, tarjeta o efectivo), ven el saldo y en qué se gastó, y descargan un recibo en PDF. **Nunca tocan Stellar.**
- **Comité:** propone retiros para pagar a un proveedor, con su cotización. El monto no puede superar el saldo disponible (el saldo menos lo reservado en retiros pendientes). Los otros dos responsables aprueban o rechazan: con 3 aprobaciones el retiro se libera, si alguien rechaza se anula y a los 7 días sin completarse vence.
- **Registro verificable:** cada movimiento (aporte, retiro, aprobación) se encadena con SHA-256 al anterior, y esa huella se ancla en **Stellar testnet**. Cualquier persona, sin iniciar sesión, puede comprobar el historial en `/b/[código]/registro`.
- **Contrato Soroban `bolsa-fondo`:** lleva la misma regla 3 de 3 a la cadena con un token de prueba (SOLES): reserva el monto al proponer, paga al proveedor con la tercera aprobación y libera la reserva si se rechaza o vence.

**Por qué Stellar:** el registro lo escribe el mismo sistema que lo muestra. Anclar su huella en una red que no controlamos permite que nadie, ni nosotros, altere el historial sin que se note. En Stellar solo viajan huellas y saldos de prueba; los datos personales nunca salen de nuestra base de datos.

**Alcance:** los SOLES son un token de prueba y no representan dinero real, y los pagos con Yape, Plin o tarjeta son de demostración. En un piloto, el dinero estaría en la cuenta de un tesorero designado y la plataforma lo haría auditable; la entrada y salida de soles en mainnet queda como siguiente etapa.

## Roles

| Rol | Qué puede hacer |
| --- | --- |
| Superadmin | Crear usuarios administradores (`/superadmin`) |
| Administrador | Crear bolsas y asignar sus 3 responsables (`/admin`, `/crear`) |
| Comité (3 responsables) | Proponer, aprobar y rechazar retiros; registrar efectivo; ver los pagos de las familias y el CRM (`/comite`) |
| Familia | Pagar sus cuotas, ver el saldo y los movimientos, descargar recibos (`/inicio`) |
| Cualquier persona | Ver el registro encadenado de una bolsa (`/b/[código]/registro`) |

## Arquitectura

```
Familia / Comité (navegador, DNI + contraseña)
        │
        ▼
Next.js 16 (acciones del servidor, Zod)
        │
        ├──► PostgreSQL (Prisma): familias, aportes, retiros, aprobaciones
        │
        └──► Registro encadenado (SHA-256)
                  └──► Stellar testnet (Horizon): la huella va en el memo de una transacción

Contrato Soroban «bolsa-fondo» (Rust) en Stellar testnet:
saldo en SOLES, reserva, 3 aprobaciones
```

| En la base de datos | En Stellar testnet |
| --- | --- |
| Nombres, DNI, contraseñas, cotizaciones, comprobantes | La huella (hash) de cada movimiento |
| El detalle de cada movimiento | Saldo en SOLES y aprobaciones del contrato (de prueba) |

El anclaje se hace después de guardar el movimiento en la base de datos. Si Stellar falla, el movimiento queda guardado igual y se reintenta con `pnpm stellar:anclar-pendientes`.

**Estado del contrato:** `bolsa-fondo` está desplegado, inicializado y probado (14 pruebas con `cargo test`, que también corren en GitHub Actions). La app todavía no lo invoca: hoy la regla 3 de 3 la aplica el servidor, y la página del registro y el PDF del contrato de retiro enlazan al contrato en el explorador. Conectar cada aprobación de la app con una llamada al contrato es el siguiente paso.

**Stack:** Next.js 16, React 19, TypeScript, Tailwind CSS 4, PostgreSQL con Prisma, `@stellar/stellar-sdk` (Horizon), contrato en Rust con `soroban-sdk` 30, Vitest, despliegue en Vercel.

### Direcciones en testnet

| Elemento | Dirección | Explorador |
| --- | --- | --- |
| Cuenta de anclaje | `GCAY3OH7XGNKUCEQBJTG4ETLO4LRB62BGEIIXDK5GV7S7HARKX7BZHF2` | [stellar.expert](https://stellar.expert/explorer/testnet/account/GCAY3OH7XGNKUCEQBJTG4ETLO4LRB62BGEIIXDK5GV7S7HARKX7BZHF2) |
| Admin del contrato | `GBKAZFODCOL2GTXIIS36EHD5RFTDBEX7IYNFDO7EG2EJFMO554OQMPUT` | [stellar.expert](https://stellar.expert/explorer/testnet/account/GBKAZFODCOL2GTXIIS36EHD5RFTDBEX7IYNFDO7EG2EJFMO554OQMPUT) |
| Contrato `bolsa-fondo` | `CDUNBRROSVYM2OYBO2J7A7Y3Y3VSDGV4G74XLP54E7HTNJV5I5VOCEO7` | [stellar.expert](https://stellar.expert/explorer/testnet/contract/CDUNBRROSVYM2OYBO2J7A7Y3Y3VSDGV4G74XLP54E7HTNJV5I5VOCEO7) |
| Contrato del token SOLES | `CBZZ5MCF5UCZVWYVRVWAGPVUBTC6H4PQ7SN6CY4NXTLYJ5VIISZIHZ7S` | [stellar.expert](https://stellar.expert/explorer/testnet/contract/CBZZ5MCF5UCZVWYVRVWAGPVUBTC6H4PQ7SN6CY4NXTLYJ5VIISZIHZ7S) |
| Ejemplo de huella anclada | `9c84cf69…6606f1d5` | [stellar.expert](https://stellar.expert/explorer/testnet/tx/9c84cf69fd1983b7e720d19f0bec299a9cbf9babfec2b1df45860a976606f1d5) |

Stellar testnet se reinicia de forma periódica. Si eso pasa, se vuelve a ejecutar `pnpm stellar:setup` y `pnpm contrato:deploy` y se actualiza esta tabla.

## Instrucciones

**Probar sin instalar nada:** entra a https://nuestrabolsa.vercel.app con una cuenta de demostración.

| Rol | DNI | Contraseña |
| --- | --- | --- |
| Administrador | 10000002 | admin2026 |
| Comité: tesorera | 50111222 | comite2026 |
| Comité: presidente | 50222333 | comite2026 |
| Comité: secretaria | 50333444 | comite2026 |
| Familia | 40123456 | demo2026 |

Recorrido sugerido:

1. Entra como familia, revisa el saldo y descarga un recibo.
2. Entra como tesorera y propone un retiro.
3. Apruébalo con el presidente y la secretaria.
4. Abre `/b/[código]/registro` y comprueba la insignia «verificado en Stellar».

**Ejecutarlo en local.** Requisitos: Node.js 20.9 o superior, `pnpm` y PostgreSQL. Para el contrato, además, Rust (con el target `wasm32v1-none`) y Stellar CLI.

```bash
pnpm install
cp .env.example .env          # completa DATABASE_URL y SESSION_SECRET
pnpm prisma migrate deploy
pnpm db:seed                  # superadmin, admin, comité y familias de demostración
pnpm dev                      # http://localhost:3000
```

**Activar Stellar testnet** (opcional; sin esto la app usa solo el registro propio):

```bash
pnpm stellar:setup            # crea y fondea la cuenta de anclaje; copia la clave a STELLAR_SECRET
pnpm contrato:deploy          # emite SOLES de prueba, despliega e inicializa bolsa-fondo; copia el ID a BOLSA_FONDO_CONTRACT_ID
pnpm stellar:anclar-pendientes  # ancla los movimientos que quedaron sin anclar
```

`STELLAR_SECRET` y `BOLSA_FONDO_CONTRACT_ID` van en `.env` y en las variables de entorno de Vercel, nunca en el repositorio.

Otros comandos: `pnpm test` (Vitest), `pnpm lint`, `pnpm build` y, dentro de `contracts/bolsa-fondo`, `cargo test`.



## Equipo

| Integrante | GitHub |
| --- | --- |
| Diego Armando Bejarano Trujillano | [@diegodolu](https://github.com/diegodolu) |
| Erika Arias Bustos | [@Ariaserika](https://github.com/Ariaserika) |
| Jairo Sebastian Ramses Lajo Huanaco | [@jairoxzn](https://github.com/jairoxzn) |
| Juan Diego Huanaco Quispe | [@juanhuanaco](https://github.com/juanhuanaco) |
