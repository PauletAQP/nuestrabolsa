// Crea una cuenta nueva en Stellar TESTNET y la fondea con Friendbot.
// No escribe nada en disco: copia la clave secreta a tu .env y a Vercel (STELLAR_SECRET).
import { Keypair } from "@stellar/stellar-sdk";

async function main() {
  const clave = Keypair.random();
  const publica = clave.publicKey();

  const respuesta = await fetch(`https://friendbot.stellar.org/?addr=${encodeURIComponent(publica)}`);
  if (!respuesta.ok) {
    throw new Error(`Friendbot respondió ${respuesta.status}: ${await respuesta.text()}`);
  }

  console.log("Cuenta creada y fondeada en Stellar TESTNET\n");
  console.log(`Clave pública : ${publica}`);
  console.log(`Explorador    : https://stellar.expert/explorer/testnet/account/${publica}\n`);
  console.log("Pega esta línea en .env y en las variables de entorno de Vercel (no la subas al repositorio):");
  console.log(`STELLAR_SECRET=${clave.secret()}`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
