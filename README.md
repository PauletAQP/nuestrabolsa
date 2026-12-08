# Nuestra Bolsa

**Stellar Codember Perú 2026 · Equipo Paulet**

Un fondo común para promociones escolares donde **ningún retiro sale sin la aprobación de 3 responsables** y cada movimiento queda anclado en Stellar testnet — sin depender de la palabra de una sola persona.

| | |
|---|---|
| App en vivo | [nuestrabolsa.vercel.app](https://nuestrabolsa.vercel.app) |
| Video (3 min) | https://youtu.be/REKr3r1Z_kM |
| Repositorio | [github.com/PauletAQP/nuestrabolsa](https://github.com/PauletAQP/nuestrabolsa) |

## El mecanismo

Tres reglas, cinco niveles de acceso:

- **Familias** entran con su DNI, pagan su cuota (Yape, Plin, tarjeta o efectivo), revisan el saldo y descargan recibos en PDF. **Nunca tocan Stellar.**
- **Comité (3 responsables: tesorero, presidente y secretario)** propone retiros con cotización y aprueba o rechaza. El monto no puede superar el saldo disponible (saldo total menos lo reservado en retiros pendientes). Con **3 aprobaciones** el retiro se libera; si alguien rechaza, se anula; a los **7 días** sin completarse, vence.
- **Cualquier persona** (sin cuenta, mediante `/b/[código]/registro`) verifica que la cadena de movimientos no fue alterada.

Cada movimiento (aporte, retiro o aprobación) se encadena mediante **SHA-256** al anterior y esa huella se escribe en el `memo` de una transacción en Stellar testnet. Los datos personales nunca salen de PostgreSQL; a la red pública solo viajan hashes y saldos de prueba.

Además, **el dinero de cada bolsa vive en el contrato Soroban `bolsa-fondo`**, en un token de prueba (`SOLES`, 1 token = 1 sol). La app lo invoca en cada paso: crea la bolsa con sus 3 responsables, deposita cada aporte confirmado, y cada propuesta, aprobación o rechazo lo firma la cuenta Stellar del responsable que lo hizo. El contrato reserva el monto al proponer, **libera el pago solo con la tercera firma** y devuelve la reserva si el retiro se rechaza o vence. Las familias y el comité no manejan wallets: la app custodia una cuenta de testnet por responsable y firma por ellos.

Este mecanismo no depende del tipo de evento escolar. Lo que está calibrado para el piloto es el flujo de cuotas y pagos a proveedores de promociones.

## Caso real: el fondo del salón

Cada año, miles de familias en Perú juntan por Yape o en efectivo el dinero de la fiesta, el viaje o el anuario de la promoción. En casi todos los casos, el fondo vive en la cuenta o el celular de **una sola persona**, y el resto tiene que confiar sin poder auditar nada.

Solo en 2025, la Defensa Pública del Ministerio de Justicia registró **más de 2.500 denuncias** vinculadas a situaciones de este tipo (Panamericana, diciembre de 2025). Son denuncias y no condenas, y la cifra no se limita a tesoreros de promociones, pero el patrón se repite: un responsable mueve el dinero sin contrapeso, las familias solo ven capturas de WhatsApp y, ante un reclamo, no existe un historial inmutable.

El sistema debía hacer innecesaria esa confianza ciega: **el dinero de un grupo no puede depender de la honestidad unilateral de quien custodia la cuenta.**

## Cómo funciona

```mermaid
flowchart LR
    A["Familia paga cuota<br/>en /inicio"] --> B[("(PostgreSQL<br/>Prisma ORM)")]
    C["Comité propone retiro<br/>en /comite"] --> B
    B --> D{"¿3 de 3<br/>aprobaciones?"}
    D -- Sí --> E["Retiro liberado<br/>al proveedor"]
    D -- Rechazo o 7 días --> F["Retiro anulado /<br/>reserva liberada"]
    B --> G["Encadenamiento SHA-256<br/>(hash_anterior + movimiento)"]
    G --> H["Horizon Testnet Stellar<br/>(hash en memo TX)"]
    H --> I["Verificación pública<br/>en /b/[código]/registro"]
    B --> J["Contrato Soroban bolsa-fondo<br/>depositar · proponer · aprobar · rechazar"]
    J -->|"3.ª firma: el contrato paga"| E
```

1. En `/superadmin` se crean los usuarios administradores.
2. El **Administrador** entra a `/admin` o `/crear`, abre una bolsa y asigna a los **3 responsables** del comité (tesorero, presidente y secretario).
3. Las **Familias** ingresan en `/inicio` con su DNI y contraseña, abonan cuotas y descargan sus comprobantes en PDF.
4. En `/comite`, cualquiera de los 3 responsables registra pagos en efectivo o propone un retiro adjuntando la cotización del proveedor. El sistema bloquea propuestas que excedan el saldo libre.
5. Los otros dos miembros del comité revisan la propuesta y votan. Al alcanzarse las 3 aprobaciones, el retiro queda aprobado; un solo rechazo lo cancela inmediatamente.
6. Tras cada escritura en PostgreSQL, el servidor calcula el hash SHA-256 encadenado y lo envía a Horizon Testnet.
7. En paralelo, el servidor replica el movimiento en el contrato `bolsa-fondo`: cada aporte confirmado se deposita y cada decisión del comité se firma con la cuenta del responsable. En el detalle del pago, cada aprobación enlaza a su firma en el contrato.
8. Cualquier padre de familia entra a `/b/[código]/registro` sin iniciar sesión: comprueba la insignia de integridad de la cadena y ve el **saldo leído del contrato**, comparado con el de la app.

| Rol | Ruta | Permisos |
|---|---|---|
| Superadmin | `/superadmin` | Crear usuarios administradores |
| Administrador | `/admin`, `/crear` | Crear bolsas y asignar los 3 responsables |
| Comité (3 responsables) | `/comite` | Proponer/aprobar/rechazar retiros, registrar efectivo, ver CRM |
| Familia | `/inicio` | Pagar cuotas, consultar saldo/movimientos, descargar recibos |
| Público general | `/b/[código]/registro` | Auditar la cadena de hashes y el saldo del contrato en Stellar |

## Por qué esto no es "otra app de colectas"

Un Excel compartido o una app tradicional de gastos dependen de la buena fe del administrador de la base de datos: si alguien edita un monto o borra un registro en el servidor, nadie tiene forma de probarlo.

Anclar hashes encadenados en Stellar mueve la prueba de integridad fuera de nuestro propio servidor. Incluso si alguien alterara la base de datos de Nuestra Bolsa, la huella dejaría de coincidir con el memo registrado en `stellar.expert`.

Además, la arquitectura separa la usabilidad de la verificabilidad: las familias operan en soles y medios locales sin lidiar con wallets, llaves privadas ni gas, mientras la auditoría criptográfica corre por debajo.

## Límites conocidos

- **El contrato se actualiza justo después de la app, no antes.** Cada acción se guarda primero en PostgreSQL (que es lo que muestra la interfaz) y enseguida se replica en `bolsa-fondo`. Si testnet falla, queda pendiente y se reintenta en la siguiente acción o con `pnpm contrato:sincronizar`. La app valida las mismas reglas que el contrato, así que no deberían divergir; la página pública muestra si los saldos coinciden. [docs/pruebas-testnet.md](docs/pruebas-testnet.md) muestra además un recorrido del contrato con los intentos que bloquea.
- **Cuentas custodiadas.** Para que nadie tenga que manejar una wallet, la app deriva y custodia la cuenta de testnet de cada responsable. En un piloto real cada responsable firmaría con su propia llave (por ejemplo, una passkey).
- **El pago sale como quema de SOLES.** Con la tercera firma, el contrato envía los SOLES al emisor del token, lo que representa que el dinero salió del fondo hacia el proveedor (que cobra en soles, fuera de la cadena).
- **Dinero y pagos simulados.** Los `SOLES` en Soroban son un token de prueba y las pasarelas (Yape, Plin, tarjeta) operan en modo demostración. En un piloto real, el dinero fiduciario viviría en una cuenta bancaria mancomunada o de un tesorero auditado por la plataforma; la rampa fiat en mainnet queda fuera de esta etapa.
- **Anclaje asíncrono con fallback.** Si Horizon falla o hay demoras de red, el movimiento se guarda primero en PostgreSQL para no frenar la operación y queda pendiente de anclaje hasta ejecutar `pnpm stellar:anclar-pendientes`.
- **Aportes digitales confirmados al instante.** Un aporte por Yape, Plin o tarjeta se marca como confirmado con el monto que envía el cliente, sin que un responsable lo verifique contra la cuenta que recibe el dinero.
- **Nombres en el registro público.** El texto de cada movimiento en `/b/[código]/registro` incluye el nombre del padre o madre y el del estudiante, que es menor de edad. Como ese texto entra en el hash de la cadena, corregirlo exige regenerar el registro con un formato seudónimo.
- **Escrituras simultáneas al registro.** Dos movimientos de la misma bolsa al mismo tiempo leen la misma última secuencia y uno falla por la restricción única `(bolsaId, secuencia)`.
- **Sin reemplazo de responsables ni rotación del admin.** Si un responsable pierde su llave, el contrato no permite reemplazarlo, y la llave admin del contrato es una sola.
- **Reinicios de testnet.** Stellar testnet se resetea periódicamente; tras cada reinicio es necesario volver a correr los scripts de despliegue y actualizar las direcciones.

## Seguridad: quién controla cada llave

| Llave | Qué puede hacer | Qué **no** puede hacer | Si se compromete hoy (testnet) |
|---|---|---|---|
| **Admin del contrato** (`STELLAR_FONDO_ADMIN_SECRET`) | Inicializar el contrato una vez y registrar bolsas nuevas con sus 3 responsables | Mover fondos, aprobar pagos, cambiar los responsables de una bolsa que ya existe | El atacante podría crear bolsas falsas, pero no tocar el dinero de las existentes |
| **Responsables del comité** (3 por bolsa) | Proponer, aprobar y rechazar pagos de **su** bolsa | Aprobar dos veces, aprobar en otra bolsa, proponer más que el saldo libre | Con una sola llave no se libera nada: un pago necesita las 3 firmas |
| **Emisor del token `SOLES`** (`STELLAR_SOLES_EMISOR_SECRET`) | Acuñar SOLES de prueba y depositarlos en una bolsa (así se reflejan los aportes) | Retirar fondos del contrato | Podría inflar saldos con depósitos falsos, pero no sacar dinero |
| **Cuenta de la app** (`STELLAR_SECRET`) | Anclar las huellas SHA-256 en el `memo` y servir de semilla para las cuentas de los responsables | — | **Riesgo principal:** hoy controla las 3 firmas de cada bolsa (ver abajo) |

Reglas que el contrato garantiza sin depender del servidor: 3 aprobaciones distintas para liberar un pago, reserva del monto al proponer, vencimiento a los 7 días que cualquiera puede ejecutar, y un rechazo que anula el pago. No tiene función de actualización: el código desplegado no se puede cambiar.

**Lo que falta resolver.** En esta versión, la app deriva las llaves de los 3 responsables desde `STELLAR_SECRET` y firma por ellos, para que nadie tenga que manejar una wallet. Es aceptable para una demo en testnet, pero anula el contrapeso: quien comprometa el servidor tiene las 3 firmas. El siguiente sprint (ver *Hoja de ruta*) quita esa custodia, agrega el reemplazo de responsables con un timelock de 72 horas y pasa las llaves de administración a una cuenta multisig 2 de 3 con rotación diferida, para que comprometer una sola llave no baste.

La lógica tributaria y regulatoria (comprobantes, custodia del dinero fiduciario) queda fuera del contrato a propósito.

## Hoja de ruta

**Sprint de 30 días (testnet).** Cada entregable con repositorio público, demo y transacciones verificables en stellar.expert:

1. **Aportes que cuentan solo una vez confirmados y registro público sin nombres.** Un aporte digital queda pendiente hasta que un responsable lo confirma contra la cuenta que recibe el dinero, y recién entonces se deposita en `bolsa-fondo`. El registro público muestra códigos seudónimos en lugar de nombres, y las escrituras simultáneas al registro se serializan.
2. **El contrato como fuente de verdad, firmado con la llave de cada responsable.** Primero se ejecuta en el contrato y, si la transacción se confirma, PostgreSQL refleja el resultado; la app lee saldo, reservas y estado de los pagos desde la cadena. Cada responsable firma con su propia wallet (Freighter; passkey como meta adicional) y la app deja de derivar o guardar sus llaves.
3. **Recuperación de llaves, gobierno del admin con timelock y sesiones de prueba con comités reales.** Dos responsables pueden proponer reemplazar al tercero; el cambio rige recién a las 72 horas, el responsable saliente puede cancelarlo en ese plazo y, al ejecutarse, se anulan los pagos pendientes. La rotación del admin sigue el mismo flujo diferido, y el admin y el emisor de `SOLES` pasan a una cuenta multisig 2 de 3. Además, 2 o 3 comités de padres reales recorren el flujo completo en testnet, firmando con sus propias wallets, en sesiones grabadas con su consentimiento, con tokens de prueba y datos ficticios; los hallazgos se publican en un informe en el repositorio.

**Visión de producción (mainnet).** Los usuarios son comités de promoción escolar y APAFAs en Perú, empezando con salones piloto cuando se reanuden las clases en marzo. Para llegar ahí faltan: reemplazar `SOLES` de prueba por un activo real (USDC o una stablecoin en soles a través de un anchor), integrar una rampa fiat por SEP-24, hacer una auditoría externa del contrato y definir el marco de custodia del dinero fiduciario con una entidad regulada.

## Stack

| Pieza | Elección |
|---|---|
| Frontend & Backend | Next.js 16 (Server Actions, Zod), React 19, TypeScript, Tailwind CSS 4 |
| Base de datos | PostgreSQL + Prisma ORM |
| Stellar & Contratos | `@stellar/stellar-sdk` (Horizon y Soroban RPC en testnet), Rust + `soroban-sdk` 30 |
| Testing & Deploy | Vitest, `cargo test`, GitHub Actions, Vercel |

Fuera de alcance en esta versión: rampa fiat en mainnet, custodia bancaria automatizada, notificaciones push/WhatsApp automatizadas.

### Evidencia en Stellar Testnet

| Elemento | Dirección / Hash | Explorador |
|---|---|---|
| Cuenta de anclaje | `GCAY3OH7XGNKUCEQBJTG4ETLO4LRB62BGEIIXDK5GV7S7HARKX7BZHF2` | [stellar.expert](https://stellar.expert/explorer/testnet/account/GCAY3OH7XGNKUCEQBJTG4ETLO4LRB62BGEIIXDK5GV7S7HARKX7BZHF2) |
| Admin del contrato | `GBKAZFODCOL2GTXIIS36EHD5RFTDBEX7IYNFDO7EG2EJFMO554OQMPUT` | [stellar.expert](https://stellar.expert/explorer/testnet/account/GBKAZFODCOL2GTXIIS36EHD5RFTDBEX7IYNFDO7EG2EJFMO554OQMPUT) |
| Contrato `bolsa-fondo` | `CDUNBRROSVYM2OYBO2J7A7Y3Y3VSDGV4G74XLP54E7HTNJV5I5VOCEO7` | [stellar.expert](https://stellar.expert/explorer/testnet/contract/CDUNBRROSVYM2OYBO2J7A7Y3Y3VSDGV4G74XLP54E7HTNJV5I5VOCEO7) |
| Token de prueba `SOLES` | `CBZZ5MCF5UCZVWYVRVWAGPVUBTC6H4PQ7SN6CY4NXTLYJ5VIISZIHZ7S` | [stellar.expert](https://stellar.expert/explorer/testnet/contract/CBZZ5MCF5UCZVWYVRVWAGPVUBTC6H4PQ7SN6CY4NXTLYJ5VIISZIHZ7S) |
| Ejemplo de huella anclada | `9c84cf69…6606f1d5` | [stellar.expert](https://stellar.expert/explorer/testnet/tx/9c84cf69fd1983b7e720d19f0bec299a9cbf9babfec2b1df45860a976606f1d5) |

## Cómo ejecutarlo

### Opción 1: Probar en vivo (sin instalar)

Entra a [nuestrabolsa.vercel.app](https://nuestrabolsa.vercel.app) con los usuarios de demostración:

| Rol | DNI | Contraseña |
|---|---|---|
| Administrador | `10000002` | `admin2026` |
| Comité: tesorera | `50111222` | `comite2026` |
| Comité: presidente | `50222333` | `comite2026` |
| Comité: secretaria | `50333444` | `comite2026` |
| Familia | `40123456` | `demo2026` |

Flujo recomendado:
1. Inicia sesión como **Familia**, revisa el saldo y descarga un recibo en PDF.
2. Entra como **Tesorera** y propone un retiro.
3. Aprueba el retiro iniciando sesión con **Presidente** y **Secretaria**. En el detalle del pago, cada aprobación enlaza a su firma en el contrato; la tercera es la que paga.
4. Abre `/b/[código]/registro`: verifica la insignia «verificado en Stellar» y el saldo leído del contrato.

### Opción 2: Ejecutar en local

Requisitos: Node.js 20.9+, `pnpm` y PostgreSQL. Para compilar y desplegar el contrato: Rust (target `wasm32v1-none`) y Stellar CLI.

```bash
pnpm install
cp .env.example .env
```

Completa `.env` (nunca subas el archivo real al repositorio):

```env
DATABASE_URL=
SESSION_SECRET=
STELLAR_SECRET=               # opcional; clave secreta de la cuenta que ancla en testnet
BOLSA_FONDO_CONTRACT_ID=      # opcional; ID del contrato Soroban desplegado
STELLAR_FONDO_ADMIN_SECRET=   # opcional; admin del contrato (stellar keys show nb-fondo-admin)
STELLAR_SOLES_EMISOR_SECRET=  # opcional; emisor del token SOLES (stellar keys show nb-soles)
```

Con las cuatro variables de Stellar la app replica cada movimiento en el contrato; sin ellas funciona igual, sin contrato.

Prepara la base de datos y levanta la aplicación:

```bash
pnpm prisma migrate deploy
pnpm db:seed                  # carga superadmin, admin, comité y familias demo
pnpm dev                      # http://localhost:3000
```

Para habilitar el anclaje y desplegar el contrato en Stellar testnet:

```bash
pnpm stellar:setup              # crea y fondea cuenta de anclaje; copiar clave a STELLAR_SECRET
pnpm contrato:deploy            # emite SOLES, despliega e inicializa bolsa-fondo; copiar ID a BOLSA_FONDO_CONTRACT_ID
pnpm contrato:sincronizar       # lleva al contrato las bolsas existentes (después del seed) y reintenta pendientes
pnpm contrato:recorrido         # recorre el contrato en testnet y regenera docs/pruebas-testnet.md
pnpm stellar:anclar-pendientes  # reintenta el anclaje de movimientos pendientes
```

Pruebas y validación:

```bash
pnpm test                       # pruebas unitarias (Vitest)
pnpm lint && pnpm build         # linting y build de producción
cd contracts/bolsa-fondo && cargo test   # 14 pruebas del contrato Soroban
```

## Uso de IA y código previo

- **Código previo:** Ninguno. Todo el proyecto, incluyendo la aplicación web en Next.js, el esquema de base de datos, los scripts de anclaje en Horizon y el contrato inteligente `bolsa-fondo` en Soroban/Rust, fue diseñado y desarrollado desde cero para **Stellar Codember Perú 2026**.
- **Uso de IA:** Se utilizó **Claude** como asistente de desarrollo para apoyar en la generación de código repetitivo (boilerplate), redacción de pruebas unitarias (Vitest y `cargo test`), depuración y revisión de documentación. Toda la arquitectura, lógica de negocio, reglas de seguridad y validación final fueron definidas y verificadas por el equipo.

## Equipo

| Integrante | GitHub |
|---|---|
| Diego Armando Bejarano Trujillano | [@diegodolu](https://github.com/diegodolu) |
| Erika Arias Bustos | [@Ariaserika](https://github.com/Ariaserika) |
| Jairo Sebastian Ramses Lajo Huanaco | [@jairoxzn](https://github.com/jairoxzn) |
| Juan Diego Huanaco Quispe | [@juanhuanaco](https://github.com/juanhuanaco) |
