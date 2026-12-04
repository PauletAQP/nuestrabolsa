import { Keypair } from "@stellar/stellar-sdk";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("./prisma", () => ({ prisma: {} }));

import { configContrato, cuentaResponsable, enlaceTxContrato, solesAUnidades, unidadesASoles } from "./contrato";

const VARIABLES = ["BOLSA_FONDO_CONTRACT_ID", "STELLAR_FONDO_ADMIN_SECRET", "STELLAR_SOLES_EMISOR_SECRET", "STELLAR_SECRET"];

function conVariables() {
  vi.stubEnv("BOLSA_FONDO_CONTRACT_ID", "CDUNBRROSVYM2OYBO2J7A7Y3Y3VSDGV4G74XLP54E7HTNJV5I5VOCEO7");
  vi.stubEnv("STELLAR_FONDO_ADMIN_SECRET", Keypair.random().secret());
  vi.stubEnv("STELLAR_SOLES_EMISOR_SECRET", Keypair.random().secret());
  vi.stubEnv("STELLAR_SECRET", Keypair.random().secret());
  return configContrato()!;
}

afterEach(() => vi.unstubAllEnvs());

describe("montos en SOLES (7 decimales)", () => {
  it("convierte soles a unidades sin errores de redondeo", () => {
    expect(solesAUnidades(50)).toBe(BigInt("500000000"));
    expect(solesAUnidades("120.50")).toBe(BigInt("1205000000"));
    expect(solesAUnidades(0.1 + 0.2)).toBe(BigInt("3000000"));
  });

  it("vuelve de unidades a soles", () => {
    expect(unidadesASoles(BigInt("1205000000"))).toBe(120.5);
  });
});

describe("configContrato", () => {
  it("devuelve null si falta alguna variable: la app sigue sin contrato", () => {
    for (const nombre of VARIABLES) vi.stubEnv(nombre, "");
    expect(configContrato()).toBeNull();
  });

  it("calcula el token SOLES a partir del emisor", () => {
    const cfg = conVariables();
    expect(cfg.token).toMatch(/^C[A-Z2-7]{55}$/);
  });
});

describe("cuentaResponsable", () => {
  it("da siempre la misma cuenta al mismo responsable y otra a otro", () => {
    const cfg = conVariables();
    expect(cuentaResponsable(cfg, "r1").publicKey()).toBe(cuentaResponsable(cfg, "r1").publicKey());
    expect(cuentaResponsable(cfg, "r1").publicKey()).not.toBe(cuentaResponsable(cfg, "r2").publicKey());
  });
});

describe("enlaceTxContrato", () => {
  it("solo enlaza hashes reales, no las marcas internas", () => {
    const hash = "a".repeat(64);
    expect(enlaceTxContrato(hash)).toBe(`https://stellar.expert/explorer/testnet/tx/${hash}`);
    expect(enlaceTxContrato(`enviando:1:${hash}`)).toBeNull();
    expect(enlaceTxContrato("registrado")).toBeNull();
    expect(enlaceTxContrato(null)).toBeNull();
  });
});
