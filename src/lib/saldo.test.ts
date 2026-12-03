import { describe, expect, it, vi } from "vitest";

// queries.ts toca la base de datos y la sesión; aquí solo se prueba el cálculo con un db simulado.
vi.mock("server-only", () => ({}));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/lib/session", () => ({ getSession: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
import { getSaldoBolsa } from "./queries";

/** db simulado: devuelve la suma según el estado que se pide en el filtro. */
function dbCon(sumas: { aportes: number; pagados: number; pendientes: number }) {
  return {
    aporte: { aggregate: vi.fn(async () => ({ _sum: { monto: sumas.aportes } })) },
    pago: {
      aggregate: vi.fn(async ({ where }: { where: { estado: string } }) => ({
        _sum: { monto: where.estado === "pagado" ? sumas.pagados : sumas.pendientes },
      })),
    },
  };
}

describe("getSaldoBolsa", () => {
  it("saldo = aportado - pagado, y disponible descuenta lo reservado en pagos pendientes", async () => {
    const r = await getSaldoBolsa("b", dbCon({ aportes: 500, pagados: 120, pendientes: 80 }) as never);
    expect(r).toMatchObject({ totalAportado: 500, totalPagado: 120, saldo: 380, reservado: 80, disponible: 300 });
  });

  it("el saldo nunca es negativo, aunque lo pagado supere a lo aportado", async () => {
    const r = await getSaldoBolsa("b", dbCon({ aportes: 100, pagados: 250, pendientes: 0 }) as never);
    expect(r.saldo).toBe(0);
    expect(r.disponible).toBe(0);
  });

  it("lo disponible nunca es negativo si lo reservado supera al saldo", async () => {
    const r = await getSaldoBolsa("b", dbCon({ aportes: 100, pagados: 0, pendientes: 150 }) as never);
    expect(r.saldo).toBe(100);
    expect(r.disponible).toBe(0);
  });

  it("sin movimientos todo es 0 y no hay errores de redondeo con decimales", async () => {
    expect(await getSaldoBolsa("b", dbCon({ aportes: 0, pagados: 0, pendientes: 0 }) as never)).toMatchObject({ saldo: 0, disponible: 0 });
    const r = await getSaldoBolsa("b", dbCon({ aportes: 0.3, pagados: 0.1, pendientes: 0 }) as never);
    expect(r.saldo).toBe(0.2);
  });

  it("solo cuenta como reservados los pagos pendientes que aún no vencieron", async () => {
    const db = dbCon({ aportes: 100, pagados: 0, pendientes: 10 });
    await getSaldoBolsa("b", db as never);
    const filtroPendientes = db.pago.aggregate.mock.calls.map(([a]) => a.where).find((w) => w.estado === "pendiente") as unknown as { OR: unknown[] };
    expect(filtroPendientes.OR).toEqual([{ venceEn: null }, { venceEn: { gt: expect.any(Date) } }]);
  });
});
