// Solo servidor: usa STELLAR_SECRET. No importar desde componentes de cliente.
//
// Ancla en Stellar TESTNET el código SHA-256 de cada movimiento del registro
// encadenado. La transacción es un pago simbólico de la cuenta de la app hacia
// sí misma y el memo es únicamente el hash (sin datos personales).
import { Asset, BASE_FEE, Horizon, Keypair, Memo, Networks, Operation, TransactionBuilder } from "@stellar/stellar-sdk";

const HORIZON_TESTNET = "https://horizon-testnet.stellar.org";
const EXPLORADOR = "https://stellar.expert/explorer/testnet";
const MONTO_ANCLAJE = "0.0000001"; // 1 stroop de XLM
const TIMEOUT_MS = 10_000;
const MAX_REINTENTOS_SECUENCIA = 3;
const CACHE_VERIFICACION_MS = 60_000;

export type Anclaje = { txHash: string; enlace: string };

function servidor() {
  return new Horizon.Server(HORIZON_TESTNET);
}

function claveApp(): Keypair | null {
  const secreta = process.env.STELLAR_SECRET?.trim();
  if (!secreta) return null;
  return Keypair.fromSecret(secreta);
}

export function enlaceTransaccion(txHash: string) {
  return `${EXPLORADOR}/tx/${txHash}`;
}

/** Clave pública de la app en testnet y su enlace al explorador. Nunca expone la secreta. */
export function direccionTestnet(): { publica: string; enlace: string } | null {
  try {
    const clave = claveApp();
    if (!clave) return null;
    const publica = clave.publicKey();
    return { publica, enlace: `${EXPLORADOR}/account/${publica}` };
  } catch {
    return null;
  }
}

function conTimeout<T>(promesa: Promise<T>, mensaje: string): Promise<T> {
  let temporizador: ReturnType<typeof setTimeout>;
  const limite = new Promise<never>((_, reject) => {
    temporizador = setTimeout(() => reject(new Error(mensaje)), TIMEOUT_MS);
  });
  return Promise.race([promesa, limite]).finally(() => clearTimeout(temporizador));
}

type ErrorHorizon = { response?: { status?: number; data?: { extras?: { result_codes?: { transaction?: string } } } } };

function esSecuenciaInvalida(error: unknown) {
  return (error as ErrorHorizon)?.response?.data?.extras?.result_codes?.transaction === "tx_bad_seq";
}

function esNoEncontrado(error: unknown) {
  return (error as ErrorHorizon)?.response?.status === 404;
}

// Cola simple dentro del proceso: un envío a la vez para no repetir números de secuencia.
// No coordina varias instancias serverless; ahí los reintentos por tx_bad_seq cubren el choque.
let cola: Promise<unknown> = Promise.resolve();
function enSerie<T>(tarea: () => Promise<T>): Promise<T> {
  const resultado = cola.then(tarea);
  cola = resultado.catch(() => undefined);
  return resultado;
}

async function enviarAnclaje(clave: Keypair, codigo: string): Promise<Anclaje> {
  const server = servidor();
  const publica = clave.publicKey();

  for (let intento = 0; ; intento++) {
    let cuenta;
    try {
      cuenta = await conTimeout(server.loadAccount(publica), "Horizon no respondió al cargar la cuenta");
    } catch (error) {
      if (esNoEncontrado(error)) {
        throw new Error(
          `La cuenta ${publica} no existe en Stellar testnet. Ejecuta "pnpm stellar:setup" y usa la clave secreta nueva.`
        );
      }
      throw error;
    }

    const transaccion = new TransactionBuilder(cuenta, { fee: BASE_FEE, networkPassphrase: Networks.TESTNET })
      .addOperation(Operation.payment({ destination: publica, asset: Asset.native(), amount: MONTO_ANCLAJE }))
      .addMemo(Memo.hash(codigo))
      .setTimeout(30)
      .build();
    transaccion.sign(clave);

    try {
      const respuesta = await conTimeout(server.submitTransaction(transaccion), "Horizon no respondió al enviar");
      return { txHash: respuesta.hash, enlace: enlaceTransaccion(respuesta.hash) };
    } catch (error) {
      if (esSecuenciaInvalida(error) && intento < MAX_REINTENTOS_SECUENCIA) continue;
      throw error;
    }
  }
}

/**
 * Publica `codigo` (SHA-256 en hex, 32 bytes) como memo de una transacción en testnet.
 * Devuelve null si no hay STELLAR_SECRET. Lanza si Stellar falla.
 */
export async function anclarEnStellar(codigo: string): Promise<Anclaje | null> {
  const clave = claveApp();
  if (!clave) return null;
  return enSerie(() => enviarAnclaje(clave, codigo));
}

const cacheVerificacion = new Map<string, { valor: boolean; expira: number }>();

/**
 * true solo si la transacción existe, su memo es de tipo hash y coincide con `codigo`.
 * false si no existe o no coincide. Lanza si Horizon no responde (no es lo mismo que "inválido").
 */
export async function verificarEnStellar(txHash: string, codigo: string): Promise<boolean> {
  const clave = `${txHash}:${codigo}`;
  const enCache = cacheVerificacion.get(clave);
  if (enCache && enCache.expira > Date.now()) return enCache.valor;

  let valor: boolean;
  try {
    const tx = await conTimeout(servidor().transactions().transaction(txHash).call(), "Horizon no respondió");
    valor =
      tx.memo_type === "hash" &&
      typeof tx.memo === "string" &&
      Buffer.from(tx.memo, "base64").toString("hex") === codigo.toLowerCase();
  } catch (error) {
    if (!esNoEncontrado(error)) throw error;
    valor = false;
  }

  cacheVerificacion.set(clave, { valor, expira: Date.now() + CACHE_VERIFICACION_MS });
  return valor;
}

/** Solo para pruebas. */
export function _limpiarCacheVerificacion() {
  cacheVerificacion.clear();
}
