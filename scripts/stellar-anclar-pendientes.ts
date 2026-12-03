// Ancla en Stellar testnet todos los registros que siguen como "demostracion",
// por bolsa y en orden de secuencia. Sirve para el seed y para reintentos.
import { PrismaClient } from "@prisma/client";
import { anclarEnStellar, direccionTestnet } from "../src/lib/stellar";

const prisma = new PrismaClient();

async function main() {
  const cuenta = direccionTestnet();
  if (!cuenta) {
    console.error("Falta STELLAR_SECRET en .env. Ejecuta primero: pnpm stellar:setup");
    process.exit(1);
  }
  console.log(`Cuenta de la app en testnet: ${cuenta.publica}\n${cuenta.enlace}\n`);

  const bolsas = await prisma.registro.findMany({ where: { fuente: "demostracion" }, select: { bolsaId: true }, distinct: ["bolsaId"] });
  let anclados = 0;
  let fallidos = 0;

  for (const { bolsaId } of bolsas) {
    const pendientes = await prisma.registro.findMany({
      where: { bolsaId, fuente: "demostracion" },
      orderBy: { secuencia: "asc" },
    });
    for (const registro of pendientes) {
      try {
        const anclaje = await anclarEnStellar(registro.codigo);
        if (!anclaje) throw new Error("sin STELLAR_SECRET");
        await prisma.registro.update({
          where: { id: registro.id },
          data: { fuente: "stellar", enlaceVerificable: anclaje.enlace },
        });
        anclados++;
        console.log(`OK    bolsa ${bolsaId} #${registro.secuencia}  ${anclaje.enlace}`);
      } catch (error) {
        fallidos++;
        console.error(`FALLÓ bolsa ${bolsaId} #${registro.secuencia}: ${error instanceof Error ? error.message : error}`);
      }
    }
  }

  console.log(`\nResumen: ${anclados} anclados, ${fallidos} con error, ${bolsas.length} bolsa(s) revisadas.`);
  if (fallidos > 0) process.exitCode = 1;
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
