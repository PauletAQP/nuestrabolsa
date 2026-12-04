// Lleva al contrato Soroban bolsa-fondo (testnet) todo lo que falte de cada bolsa: la bolsa,
// los aportes confirmados, las propuestas, aprobaciones y rechazos. Sirve después del seed,
// para bolsas creadas antes de conectar el contrato y para reintentar lo que falló.
// Al final compara el saldo del contrato con el de la base.
import { PrismaClient } from "@prisma/client";
import { configContrato, enlaceContrato, leerFondo, sincronizarBolsa } from "../src/lib/contrato";
import { getSaldoBolsa } from "../src/lib/saldo";

const prisma = new PrismaClient();

async function main() {
  const cfg = configContrato();
  if (!cfg) {
    console.error(
      "Faltan variables en .env: BOLSA_FONDO_CONTRACT_ID, STELLAR_SECRET, STELLAR_FONDO_ADMIN_SECRET y STELLAR_SOLES_EMISOR_SECRET."
    );
    process.exit(1);
  }
  console.log(`Contrato: ${enlaceContrato(cfg.contratoId)}\n`);

  const bolsas = await prisma.bolsa.findMany({ select: { id: true, nombre: true }, orderBy: { createdDate: "asc" } });
  let conError = 0;

  for (const bolsa of bolsas) {
    console.log(`== ${bolsa.nombre} (${bolsa.id})`);
    const ok = await sincronizarBolsa(bolsa.id, (linea) => console.log(`   ${linea}`));
    if (!ok) conError++;

    const [fondo, saldo] = await Promise.all([leerFondo(bolsa.id), getSaldoBolsa(bolsa.id)]);
    if (!fondo) {
      console.log("   (la bolsa todavía no está en el contrato)\n");
      continue;
    }
    const coincide = Math.abs(fondo.saldo - saldo.saldo) < 0.005;
    console.log(
      `   contrato: saldo S/ ${fondo.saldo.toFixed(2)}, reservado S/ ${fondo.reservado.toFixed(2)} · ` +
        `base: saldo S/ ${saldo.saldo.toFixed(2)} → ${coincide ? "coinciden" : "NO coinciden"}\n`
    );
    if (!coincide) conError++;
  }

  console.log(`Resumen: ${bolsas.length} bolsa(s) revisadas, ${conError} con pendientes o diferencias.`);
  if (conError > 0) process.exitCode = 1;
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
