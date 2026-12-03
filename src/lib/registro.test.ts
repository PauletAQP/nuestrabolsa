import { describe, expect, it, vi } from "vitest";
import { computeChainCode } from "./crypto";

// verificarCadena no usa la base de datos; se simula para que la prueba no la necesite.
vi.mock("./prisma", () => ({ prisma: {} }));
import { verificarCadena } from "./registro";

type Eslabon = { bolsaId: string; secuencia: number; tipo: string; detalle: string; codigo: string; anterior: string | null };

function crearCadena(detalles: string[]): Eslabon[] {
  const cadena: Eslabon[] = [];
  for (const [i, detalle] of detalles.entries()) {
    const anterior = cadena[i - 1]?.codigo ?? null;
    const base = { bolsaId: "bolsa-1", secuencia: i + 1, tipo: "aporte", detalle, anterior };
    cadena.push({ ...base, codigo: computeChainCode(base) });
  }
  return cadena;
}

describe("computeChainCode", () => {
  const base = { bolsaId: "b", secuencia: 1, tipo: "aporte", detalle: "x", anterior: null };

  it("devuelve un SHA-256 en hex de 64 caracteres (32 bytes)", () => {
    expect(computeChainCode(base)).toMatch(/^[0-9a-f]{64}$/);
  });

  it("es determinista y cambia si cambia cualquier dato", () => {
    expect(computeChainCode(base)).toBe(computeChainCode({ ...base }));
    expect(computeChainCode({ ...base, detalle: "y" })).not.toBe(computeChainCode(base));
    expect(computeChainCode({ ...base, anterior: "abc" })).not.toBe(computeChainCode(base));
  });
});

describe("verificarCadena", () => {
  it("acepta una cadena válida", () => {
    const resultado = verificarCadena(crearCadena(["uno", "dos", "tres"]));
    expect(resultado.valido).toBe(true);
    expect(resultado.detalle.every((e) => e.valido)).toBe(true);
  });

  it("si se altera el detalle de un eslabón, falla ese eslabón", () => {
    const cadena = crearCadena(["uno", "dos", "tres", "cuatro"]);
    cadena[1] = { ...cadena[1], detalle: "dos alterado" };

    const resultado = verificarCadena(cadena);
    expect(resultado.valido).toBe(false);
    // Hoy verificarCadena usa el código guardado de cada eslabón como "anterior" del siguiente,
    // así que solo el eslabón alterado falla; los posteriores no se invalidan por sí solos.
    expect(resultado.detalle.map((e) => e.valido)).toEqual([true, false, true, true]);
  });

  it("si además se recalcula el código del eslabón alterado, falla el siguiente (su anterior ya no coincide)", () => {
    const cadena = crearCadena(["uno", "dos", "tres", "cuatro"]);
    const alterado = { ...cadena[1], detalle: "dos alterado" };
    cadena[1] = { ...alterado, codigo: computeChainCode(alterado) };

    const resultado = verificarCadena(cadena);
    expect(resultado.valido).toBe(false);
    expect(resultado.detalle.map((e) => e.valido)).toEqual([true, true, false, true]);
  });
});
