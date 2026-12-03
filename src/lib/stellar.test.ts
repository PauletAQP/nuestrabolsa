import { Account, Keypair } from "@stellar/stellar-sdk";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Horizon simulado: ninguna prueba llama a la red.
const horizon = vi.hoisted(() => ({
  loadAccount: vi.fn(),
  submitTransaction: vi.fn(),
  call: vi.fn(),
  transaction: vi.fn(),
}));

vi.mock("@stellar/stellar-sdk", async (importOriginal) => {
  const real = await importOriginal<typeof import("@stellar/stellar-sdk")>();
  class ServidorSimulado {
    loadAccount = horizon.loadAccount;
    submitTransaction = horizon.submitTransaction;
    transactions() {
      return { transaction: (hash: string) => (horizon.transaction(hash), { call: horizon.call }) };
    }
  }
  return { ...real, Horizon: { ...real.Horizon, Server: ServidorSimulado } };
});

import { _limpiarCacheVerificacion, anclarEnStellar, direccionTestnet, verificarEnStellar } from "./stellar";

const CODIGO = "ab".repeat(32); // 64 caracteres hex = 32 bytes
const clave = Keypair.random(); // clave de prueba generada en memoria
const errorSecuencia = { response: { status: 400, data: { extras: { result_codes: { transaction: "tx_bad_seq" } } } } };

beforeEach(() => {
  vi.resetAllMocks();
  _limpiarCacheVerificacion();
  process.env.STELLAR_SECRET = clave.secret();
  horizon.loadAccount.mockImplementation(async () => new Account(clave.publicKey(), "100"));
});

afterEach(() => {
  delete process.env.STELLAR_SECRET;
});

describe("anclarEnStellar", () => {
  it("devuelve null sin STELLAR_SECRET y no consulta Horizon", async () => {
    delete process.env.STELLAR_SECRET;
    await expect(anclarEnStellar(CODIGO)).resolves.toBeNull();
    expect(horizon.loadAccount).not.toHaveBeenCalled();
  });

  it("envía una transacción con el código como memo hash y devuelve el enlace", async () => {
    horizon.submitTransaction.mockResolvedValue({ hash: "h".repeat(64) });

    const resultado = await anclarEnStellar(CODIGO);

    expect(resultado).toEqual({
      txHash: "h".repeat(64),
      enlace: `https://stellar.expert/explorer/testnet/tx/${"h".repeat(64)}`,
    });
    const enviada = horizon.submitTransaction.mock.calls[0][0];
    expect(enviada.memo.type).toBe("hash");
    expect(Buffer.from(enviada.memo.value).toString("hex")).toBe(CODIGO);
    expect(enviada.networkPassphrase).toBe("Test SDF Network ; September 2015");
    expect(enviada.operations[0]).toMatchObject({ type: "payment", destination: clave.publicKey(), amount: "0.0000001" });
    expect(enviada.signatures).toHaveLength(1);
  });

  it("reintenta ante tx_bad_seq recargando la cuenta", async () => {
    horizon.submitTransaction
      .mockRejectedValueOnce(errorSecuencia)
      .mockRejectedValueOnce(errorSecuencia)
      .mockResolvedValue({ hash: "ok".repeat(32) });

    const resultado = await anclarEnStellar(CODIGO);

    expect(resultado?.txHash).toBe("ok".repeat(32));
    expect(horizon.submitTransaction).toHaveBeenCalledTimes(3);
    expect(horizon.loadAccount).toHaveBeenCalledTimes(3);
  });

  it("deja de reintentar después de 3 reintentos", async () => {
    horizon.submitTransaction.mockRejectedValue(errorSecuencia);
    await expect(anclarEnStellar(CODIGO)).rejects.toBe(errorSecuencia);
    expect(horizon.submitTransaction).toHaveBeenCalledTimes(4);
  });

  it("no reintenta otros errores", async () => {
    horizon.submitTransaction.mockRejectedValue(new Error("tx_failed"));
    await expect(anclarEnStellar(CODIGO)).rejects.toThrow("tx_failed");
    expect(horizon.submitTransaction).toHaveBeenCalledTimes(1);
  });

  it("falla con un mensaje claro si la cuenta no existe en testnet", async () => {
    horizon.loadAccount.mockRejectedValue({ response: { status: 404 } });
    await expect(anclarEnStellar(CODIGO)).rejects.toThrow(/no existe en Stellar testnet/);
    expect(horizon.submitTransaction).not.toHaveBeenCalled();
  });
});

describe("verificarEnStellar", () => {
  const memoBase64 = Buffer.from(CODIGO, "hex").toString("base64");

  it("true si el memo hash coincide con el código", async () => {
    horizon.call.mockResolvedValue({ memo_type: "hash", memo: memoBase64 });
    await expect(verificarEnStellar("tx1", CODIGO)).resolves.toBe(true);
    expect(horizon.transaction).toHaveBeenCalledWith("tx1");
  });

  it("false si el memo es distinto", async () => {
    horizon.call.mockResolvedValue({ memo_type: "hash", memo: Buffer.from("cd".repeat(32), "hex").toString("base64") });
    await expect(verificarEnStellar("tx2", CODIGO)).resolves.toBe(false);
  });

  it("false si el memo es de otro tipo", async () => {
    horizon.call.mockResolvedValue({ memo_type: "text", memo: memoBase64 });
    await expect(verificarEnStellar("tx3", CODIGO)).resolves.toBe(false);
  });

  it("false si la transacción no existe (404)", async () => {
    horizon.call.mockRejectedValue({ response: { status: 404 } });
    await expect(verificarEnStellar("tx4", CODIGO)).resolves.toBe(false);
  });

  it("lanza si Horizon está caído (no es lo mismo que inválido) y no lo guarda en caché", async () => {
    horizon.call.mockRejectedValueOnce(new Error("ECONNREFUSED")).mockResolvedValue({ memo_type: "hash", memo: memoBase64 });
    await expect(verificarEnStellar("tx5", CODIGO)).rejects.toThrow("ECONNREFUSED");
    await expect(verificarEnStellar("tx5", CODIGO)).resolves.toBe(true);
  });

  it("guarda en caché un resultado conocido", async () => {
    horizon.call.mockResolvedValue({ memo_type: "hash", memo: memoBase64 });
    await verificarEnStellar("tx6", CODIGO);
    await verificarEnStellar("tx6", CODIGO);
    expect(horizon.call).toHaveBeenCalledTimes(1);
  });
});

describe("direccionTestnet", () => {
  it("devuelve la clave pública y el enlace, nunca la secreta", () => {
    const direccion = direccionTestnet();
    expect(direccion).toEqual({
      publica: clave.publicKey(),
      enlace: `https://stellar.expert/explorer/testnet/account/${clave.publicKey()}`,
    });
    expect(JSON.stringify(direccion)).not.toContain(clave.secret());
  });

  it("devuelve null sin STELLAR_SECRET", () => {
    delete process.env.STELLAR_SECRET;
    expect(direccionTestnet()).toBeNull();
  });
});
