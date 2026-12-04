// Sin "server-only": también lo usan los scripts (pnpm contrato:sincronizar).
import type { Prisma } from "@prisma/client";
import { prisma } from "./prisma";

type DbSaldo = Pick<Prisma.TransactionClient, "aporte" | "pago">;

const aSoles = (n: number) => Math.round(n * 100) / 100;

/**
 * Saldo de la bolsa: lo aportado (confirmado) menos lo ya pagado. Nunca es negativo.
 * `reservado` es lo comprometido en pagos pendientes que aún pueden aprobarse, y
 * `disponible` es lo que todavía se puede proponer (saldo menos reservado).
 * Acepta la transacción de Prisma para validar dentro de ella.
 */
export async function getSaldoBolsa(bolsaId: string, db: DbSaldo = prisma) {
  const [aportes, pagos, pendientes] = await Promise.all([
    db.aporte.aggregate({ where: { bolsaId, estado: "confirmado" }, _sum: { monto: true } }),
    db.pago.aggregate({ where: { bolsaId, estado: "pagado" }, _sum: { monto: true } }),
    db.pago.aggregate({
      where: { bolsaId, estado: "pendiente", OR: [{ venceEn: null }, { venceEn: { gt: new Date() } }] },
      _sum: { monto: true },
    }),
  ]);
  const totalAportado = aSoles(Number(aportes._sum.monto ?? 0));
  const totalPagado = aSoles(Number(pagos._sum.monto ?? 0));
  const saldo = Math.max(0, aSoles(totalAportado - totalPagado));
  const reservado = aSoles(Number(pendientes._sum.monto ?? 0));
  return { totalAportado, totalPagado, saldo, reservado, disponible: Math.max(0, aSoles(saldo - reservado)) };
}
