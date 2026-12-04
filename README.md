This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Roles

| Rol | Qué puede hacer |
| --- | --- |
| `superadmin` | Crear usuarios con rol administrador (`/superadmin`) |
| `admin` | Único que puede crear bolsas y sus 3 responsables (`/admin`, `/crear`) |
| padres (familia) | Pagar sus cuotas (`/inicio`) |
| comité (responsables) | Proponer y aprobar retiros, ver los pagos de los padres (`/comite`) |

El superadmin se crea con `pnpm db:seed` (`SUPERADMIN_DNI` / `SUPERADMIN_PASSWORD`, por defecto `10000001` / `superadmin2026`). Aplica la migración con `pnpm prisma migrate deploy`.

## Getting Started

First, run the development server:

```bash
pnpm install
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
integrantes del sistema:
-Erika Arias Bustos ,
-Juan Diego Huanaco ,
-Diego Bejarano ,
-Jairo lajo .

## Direcciones en testnet

Todo se ancla en **Stellar testnet** (nunca mainnet). Cualquiera puede comprobar en el explorador que un código existía en la fecha de su transacción. Para crear la cuenta de la app: `pnpm stellar:setup` y copiar la clave secreta a `STELLAR_SECRET` (en `.env` y en Vercel; nunca en el repositorio).

| Qué | Dirección | Explorador |
| --- | --- | --- |
| Cuenta de la app en testnet | `PENDIENTE` | `https://stellar.expert/explorer/testnet/account/PENDIENTE` |
| Contrato `bolsa-fondo` | `CDUNBRROSVYM2OYBO2J7A7Y3Y3VSDGV4G74XLP54E7HTNJV5I5VOCEO7` | [stellar.expert](https://stellar.expert/explorer/testnet/contract/CDUNBRROSVYM2OYBO2J7A7Y3Y3VSDGV4G74XLP54E7HTNJV5I5VOCEO7) |
| Token SOLES de prueba | `CBZZ5MCF5UCZVWYVRVWAGPVUBTC6H4PQ7SN6CY4NXTLYJ5VIISZIHZ7S` | [stellar.expert](https://stellar.expert/explorer/testnet/contract/CBZZ5MCF5UCZVWYVRVWAGPVUBTC6H4PQ7SN6CY4NXTLYJ5VIISZIHZ7S) |
| Admin del contrato | `GBKAZFODCOL2GTXIIS36EHD5RFTDBEX7IYNFDO7EG2EJFMO554OQMPUT` | [stellar.expert](https://stellar.expert/explorer/testnet/account/GBKAZFODCOL2GTXIIS36EHD5RFTDBEX7IYNFDO7EG2EJFMO554OQMPUT) |

El contrato se despliega con `pnpm contrato:deploy` (compila, emite el token SOLES de prueba, despliega e inicializa). Después, copiar el ID que imprime a `BOLSA_FONDO_CONTRACT_ID` (en `.env` y en Vercel). Si testnet se reinicia, basta con volver a ejecutarlo y actualizar esta tabla.

## Arquitectura

El navegador habla con Next.js. Las acciones del servidor guardan todo en PostgreSQL (Prisma). Cada movimiento (aporte, pago, aprobación) se agrega a una cadena de códigos SHA-256 donde cada código incluye el anterior. Después de guardar, el servidor publica ese código como memo de una transacción en Stellar testnet, sin datos personales. Los pagos y aportes no se hacen en Stellar: solo se ancla el código.

```mermaid
flowchart LR
  N[Navegador] --> X[Next.js]
  X -->|Prisma| P[(PostgreSQL)]
  X --> C[Cadena de códigos SHA-256]
  C -->|memo hash, después del commit| S[Stellar testnet]
  S -->|stellar.expert| N
```

## Uso de IA y código previo

- Uso de IA: `PENDIENTE`
- Código previo a la buildathon: `PENDIENTE`

## Limitaciones conocidas

- La cola de envíos a Stellar es por proceso: con varias instancias serverless puede haber choques de número de secuencia y reintentos (hasta 3 por envío).
- Los aportes digitales (Yape, Plin, tarjeta) son de demostración: no mueven dinero real.
- Si un anclaje falla, el movimiento queda guardado igual y se puede reintentar con `pnpm stellar:anclar-pendientes`.
- Stellar testnet se reinicia de forma periódica: pasado un tiempo, las transacciones antiguas pueden dejar de aparecer en el explorador.
