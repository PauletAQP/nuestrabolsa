// Solo servidor: usa las claves secretas de testnet. No importar desde componentes de cliente.
//
// Replica en el contrato Soroban `bolsa-fondo` (Stellar TESTNET) lo que pasa en la app:
//   bolsa creada        → crear_bolsa   (firma el admin del contrato)
//   aporte confirmado   → depositar     (el emisor de SOLES acuña el monto dentro del contrato)
//   pago propuesto      → proponer      (firma quien propone)
//   aprobación/rechazo  → aprobar / rechazar (firma cada responsable)
//   pago vencido        → marcar_vencido
// Con la tercera aprobación es el contrato el que suelta los SOLES: van al emisor (se queman),
// que representa el pago en soles reales al proveedor fuera de la cadena.
//
// PostgreSQL sigue siendo la fuente de la interfaz. `sincronizarBolsa` compara la base con lo ya
// replicado (columna contrato_tx) y envía lo que falta, en orden. Es idempotente: se puede llamar
// después de cada acción y desde `pnpm contrato:sincronizar` para reintentar.
//
// Las familias y el comité no manejan llaves: la app deriva una cuenta de testnet por responsable
// a partir de STELLAR_SECRET y firma por ellos (custodia de la app, solo para la demo en testnet).
import { createHmac } from "crypto";
import {
  Account,
  Address,
  Asset,
  BASE_FEE,
  Keypair,
  Networks,
  Operation,
  TransactionBuilder,
  nativeToScVal,
  rpc,
  scValToNative,
  xdr,
  type Transaction,
} from "@stellar/stellar-sdk";
import { prisma } from "./prisma";

const RPC_TESTNET = "https://soroban-testnet.stellar.org";
const PASSPHRASE = Networks.TESTNET;
const EXPLORADOR = "https://stellar.expert/explorer/testnet";
const DIAS_VENCIMIENTO = 7;
const XLM_INICIAL_RESPONSABLE = "5"; // para pagar sus propias comisiones en testnet
/** Una transacción "enviando" sin resolver por más de esto ya venció (timeout de 60 s) o nunca salió. */
const EN_VUELO_MS = 5 * 60_000;
const MAX_VUELTAS = 6;

/** Códigos del enum Error de contracts/bolsa-fondo/src/lib.rs. */
export const ERROR_CONTRATO = {
  BolsaExiste: 3,
  BolsaNoExiste: 4,
  SaldoInsuficiente: 8,
  PagoExiste: 9,
  PagoNoPendiente: 11,
  PagoVencido: 12,
  YaAprobo: 13,
  AunNoVence: 14,
} as const;

export class ErrorContrato extends Error {
  constructor(public codigo: number, mensaje: string) {
    super(mensaje);
  }
}

type Config = { contratoId: string; admin: Keypair; emisor: Keypair; app: Keypair; token: string };

function secreta(nombre: string): Keypair | null {
  const valor = process.env[nombre]?.trim();
  return valor ? Keypair.fromSecret(valor) : null;
}

/** Devuelve null si falta alguna variable: entonces la app funciona igual, sin replicar en el contrato. */
export function configContrato(): Config | null {
  const contratoId = process.env.BOLSA_FONDO_CONTRACT_ID?.trim();
  const admin = secreta("STELLAR_FONDO_ADMIN_SECRET");
  const emisor = secreta("STELLAR_SOLES_EMISOR_SECRET");
  const app = secreta("STELLAR_SECRET");
  if (!contratoId || !admin || !emisor || !app) return null;
  const token = new Asset("SOLES", emisor.publicKey()).contractId(PASSPHRASE);
  return { contratoId, admin, emisor, app, token };
}

export function enlaceContrato(contratoId: string) {
  return `${EXPLORADOR}/contract/${contratoId}`;
}

export function enlaceTxContrato(contratoTx: string | null | undefined): string | null {
  return contratoTx && /^[0-9a-f]{64}$/.test(contratoTx) ? `${EXPLORADOR}/tx/${contratoTx}` : null;
}

/** Cuenta de testnet de un responsable: siempre la misma para el mismo id, sin guardar la llave. */
export function cuentaResponsable(cfg: Config, responsableId: string): Keypair {
  const semilla = createHmac("sha256", cfg.app.rawSecretKey()).update(`nuestrabolsa/responsable/${responsableId}`).digest();
  return Keypair.fromRawEd25519Seed(semilla);
}

/** SOLES tiene 7 decimales: S/ 1.00 = 10_000_000 unidades. */
export function solesAUnidades(monto: number | { toString(): string }): bigint {
  return BigInt(Math.round(Number(monto) * 100)) * BigInt(100_000);
}

export function unidadesASoles(unidades: bigint): number {
  return Number(unidades / BigInt(100_000)) / 100;
}

// --- Transacciones -------------------------------------------------------------------------

const str = (valor: string) => nativeToScVal(valor, { type: "string" });
const dir = (cuenta: string) => new Address(cuenta).toScVal();
const i128 = (valor: bigint) => nativeToScVal(valor, { type: "i128" });
const u32 = (valor: number) => nativeToScVal(valor, { type: "u32" });

function servidor() {
  return new rpc.Server(RPC_TESTNET);
}

function codigoDeError(mensaje: string): number | null {
  const m = /Error\(Contract, #(\d+)\)/.exec(mensaje);
  return m ? Number(m[1]) : null;
}

async function cargarCuenta(cfg: Config, server: rpc.Server, firmante: Keypair): Promise<Account> {
  try {
    return await server.getAccount(firmante.publicKey());
  } catch (error) {
    if (!String(error).includes("not found")) throw error;
    // Primera vez que firma este responsable: el emisor le crea la cuenta en testnet.
    await enviar(cfg, cfg.emisor, Operation.createAccount({
      destination: firmante.publicKey(),
      startingBalance: XLM_INICIAL_RESPONSABLE,
    }), undefined, false);
    return server.getAccount(firmante.publicKey());
  }
}

/**
 * Firma y envía una operación con `firmante` como cuenta de origen (así su firma autoriza la
 * llamada al contrato). `alFirmar` recibe el hash antes de enviar, para guardarlo y no repetir.
 */
async function enviar(
  cfg: Config,
  firmante: Keypair,
  operacion: xdr.Operation,
  alFirmar?: (hash: string) => Promise<void>,
  esContrato = true
): Promise<string> {
  const server = servidor();

  for (let intento = 0; ; intento++) {
    const cuenta = await cargarCuenta(cfg, server, firmante);
    let tx: Transaction = new TransactionBuilder(cuenta, { fee: BASE_FEE, networkPassphrase: PASSPHRASE })
      .addOperation(operacion)
      .setTimeout(60)
      .build();

    if (esContrato) {
      try {
        tx = await server.prepareTransaction(tx);
      } catch (error) {
        const mensaje = error instanceof Error ? error.message : String(error);
        const codigo = codigoDeError(mensaje);
        if (codigo !== null) throw new ErrorContrato(codigo, `El contrato rechazó la operación (Error #${codigo})`);
        throw new Error(`La simulación falló: ${mensaje.slice(0, 300)}`);
      }
    }

    tx.sign(firmante);
    const hash = Buffer.from(tx.hash()).toString("hex");
    await alFirmar?.(hash);

    const envio = await server.sendTransaction(tx);
    if (envio.status === "ERROR" || envio.status === "TRY_AGAIN_LATER") {
      const resultado = envio.errorResult ? JSON.stringify(envio.errorResult.toXdrObject(), (_, v) => (typeof v === "bigint" ? String(v) : v)) : envio.status;
      // Otro envío usó el mismo número de secuencia: se reintenta con la cuenta recargada.
      if (esSecuenciaInvalida(envio) && intento < 3) continue;
      throw new TransaccionRechazada(`La red rechazó la transacción ${hash}: ${resultado}`);
    }

    const final = await server.pollTransaction(hash, { attempts: 30 });
    if (final.status === "SUCCESS") return hash;
    if (final.status === "FAILED") throw new TransaccionRechazada(`La transacción ${hash} falló en la red`);
    throw new Error(`La transacción ${hash} no se confirmó a tiempo`); // queda "en vuelo"
  }
}

function esSecuenciaInvalida(envio: rpc.Api.SendTransactionResponse): boolean {
  const detalle = JSON.stringify(envio.errorResult?.toXdrObject() ?? {}, (_, v) => (typeof v === "bigint" ? String(v) : v));
  return /bad_?seq/i.test(detalle);
}

/** La transacción no entró a la red: se puede volver a intentar sin riesgo de duplicar. */
class TransaccionRechazada extends Error {}

/** Lectura sin firma ni costo: simula la llamada. */
async function leer(cfg: Config, metodo: string, ...args: xdr.ScVal[]): Promise<unknown> {
  const server = servidor();
  const tx = new TransactionBuilder(new Account(cfg.admin.publicKey(), "0"), { fee: BASE_FEE, networkPassphrase: PASSPHRASE })
    .addOperation(Operation.invokeContractFunction({ contract: cfg.contratoId, function: metodo, args }))
    .setTimeout(30)
    .build();
  const sim = await server.simulateTransaction(tx);
  if (rpc.Api.isSimulationError(sim)) {
    const codigo = codigoDeError(sim.error);
    throw codigo !== null ? new ErrorContrato(codigo, `Error #${codigo}`) : new Error(sim.error);
  }
  return sim.result ? scValToNative(sim.result.retval) : null;
}

function llamada(cfg: Config, metodo: string, ...args: xdr.ScVal[]) {
  return Operation.invokeContractFunction({ contract: cfg.contratoId, function: metodo, args });
}

/** Saldo y reservado de la bolsa según el contrato, en soles. null si la bolsa aún no está en el contrato. */
export async function leerFondo(bolsaId: string): Promise<{ saldo: number; reservado: number } | null> {
  const cfg = configContrato();
  if (!cfg) return null;
  try {
    const [saldo, reservado] = await Promise.all([
      leer(cfg, "saldo", str(bolsaId)) as Promise<bigint>,
      leer(cfg, "reservado", str(bolsaId)) as Promise<bigint>,
    ]);
    return { saldo: unidadesASoles(BigInt(saldo)), reservado: unidadesASoles(BigInt(reservado)) };
  } catch (error) {
    if (error instanceof ErrorContrato && error.codigo === ERROR_CONTRATO.BolsaNoExiste) return null;
    throw error;
  }
}

// --- Marcas en la base (contrato_tx) ----------------------------------------------------------

type Tabla = "bolsa" | "aporte" | "pago" | "aprobacion";
type Delegado = {
  updateMany(args: { where: Record<string, unknown>; data: { contratoTx: string | null } }): Promise<{ count: number }>;
  findMany(args: { where: Record<string, unknown>; select: { id: true; contratoTx: true } }): Promise<
    { id: string; contratoTx: string | null }[]
  >;
};

function tabla(nombre: Tabla): Delegado {
  return prisma[nombre] as unknown as Delegado;
}

async function marcar(nombre: Tabla, id: string, contratoTx: string | null, solo?: { contratoTx: string | null }) {
  const { count } = await tabla(nombre).updateMany({ where: { id, ...solo }, data: { contratoTx } });
  return count === 1;
}

type Log = (mensaje: string) => void;

/**
 * Ejecuta una operación del contrato para una fila, una sola vez aunque haya varias
 * sincronizaciones en paralelo: primero la reclama ("enviando"), luego guarda el hash.
 * `yaHecho` son errores del contrato que significan que esa operación ya estaba aplicada.
 */
async function replicar(
  nombre: Tabla,
  id: string,
  descripcion: string,
  log: Log,
  accion: (alFirmar: (hash: string) => Promise<void>) => Promise<string>,
  yaHecho: number[] = []
): Promise<"hecho" | "ocupado"> {
  const desde = Date.now();
  if (!(await marcar(nombre, id, `enviando:${desde}`, { contratoTx: null }))) return "ocupado";
  let enviado = false;
  try {
    const hash = await accion(async (h) => {
      enviado = true;
      await marcar(nombre, id, `enviando:${desde}:${h}`);
    });
    await marcar(nombre, id, hash);
    log(`OK    ${descripcion}  ${EXPLORADOR}/tx/${hash}`);
    return "hecho";
  } catch (error) {
    if (error instanceof ErrorContrato && yaHecho.includes(error.codigo)) {
      await marcar(nombre, id, "registrado");
      log(`YA    ${descripcion} (ya estaba en el contrato)`);
      return "hecho";
    }
    // Si llegó a enviarse y no sabemos cómo terminó, queda "enviando:<ms>:<hash>" y se resuelve después.
    if (!enviado || error instanceof TransaccionRechazada) await marcar(nombre, id, null);
    throw error;
  }
}

/** Resuelve lo que quedó "enviando": confirma, libera para reintentar o espera. Devuelve si sigue algo en vuelo. */
async function resolverEnVuelo(bolsaId: string): Promise<boolean> {
  const server = servidor();
  const filtros: Record<Tabla, Record<string, unknown>> = {
    bolsa: { id: bolsaId },
    aporte: { bolsaId },
    pago: { bolsaId },
    aprobacion: { pago: { bolsaId } },
  };
  let quedaEnVuelo = false;
  for (const nombre of Object.keys(filtros) as Tabla[]) {
    const filas = await tabla(nombre).findMany({
      where: { ...filtros[nombre], contratoTx: { startsWith: "enviando" } },
      select: { id: true, contratoTx: true },
    });
    for (const fila of filas) {
      const [, desde, hash] = fila.contratoTx!.split(":");
      const viejo = !(Number(desde) > Date.now() - EN_VUELO_MS);
      if (!hash) {
        if (viejo) await marcar(nombre, fila.id, null, { contratoTx: fila.contratoTx });
        else quedaEnVuelo = true;
        continue;
      }
      const estado = await server.getTransaction(hash);
      if (estado.status === "SUCCESS") await marcar(nombre, fila.id, hash, { contratoTx: fila.contratoTx });
      else if (estado.status === "FAILED" || viejo) await marcar(nombre, fila.id, null, { contratoTx: fila.contratoTx });
      else quedaEnVuelo = true;
    }
  }
  return quedaEnVuelo;
}

// --- Sincronización -------------------------------------------------------------------------

const enVuelo = (contratoTx: string | null) => contratoTx?.startsWith("enviando") ?? false;

/** Una pasada: envía en orden lo que falta. Devuelve "hizo" si envió algo, "listo" o "ocupado". */
async function unaPasada(cfg: Config, bolsaId: string, log: Log): Promise<"hizo" | "listo" | "ocupado"> {
  let hizo = false;
  const paso = async (resultado: Promise<"hecho" | "ocupado">) => {
    if ((await resultado) === "ocupado") return false;
    hizo = true;
    return true;
  };

  // 1. La bolsa con sus 3 responsables.
  const bolsa = await prisma.bolsa.findUniqueOrThrow({
    where: { id: bolsaId },
    select: { id: true, contratoTx: true, responsables: { select: { id: true }, orderBy: { cargo: "asc" } } },
  });
  if (enVuelo(bolsa.contratoTx)) return "ocupado";
  if (!bolsa.contratoTx) {
    if (bolsa.responsables.length !== 3) return "listo";
    const cuentas = nativeToScVal(bolsa.responsables.map((r) => new Address(cuentaResponsable(cfg, r.id).publicKey())));
    const ok = await paso(
      replicar("bolsa", bolsa.id, `bolsa ${bolsa.id}: crear con 3 responsables`, log, (alFirmar) =>
        enviar(cfg, cfg.admin, llamada(cfg, "crear_bolsa", str(bolsa.id), cuentas), alFirmar),
        [ERROR_CONTRATO.BolsaExiste]
      )
    );
    if (!ok) return "ocupado";
  }

  // 2. Aportes confirmados: primero todo lo que entra, así las propuestas siempre tienen saldo.
  const aportes = await prisma.aporte.findMany({
    where: { bolsaId, estado: "confirmado", OR: [{ contratoTx: null }, { contratoTx: { startsWith: "enviando" } }] },
    orderBy: { fecha: "asc" },
    select: { id: true, monto: true, contratoTx: true },
  });
  for (const aporte of aportes) {
    if (enVuelo(aporte.contratoTx)) return "ocupado";
    const monto = solesAUnidades(aporte.monto);
    const ok = await paso(
      replicar("aporte", aporte.id, `aporte ${aporte.id}: depositar S/ ${Number(aporte.monto).toFixed(2)}`, log, (alFirmar) =>
        enviar(cfg, cfg.emisor, llamada(cfg, "depositar", str(bolsaId), dir(cfg.emisor.publicKey()), i128(monto)), alFirmar)
      )
    );
    if (!ok) return "ocupado";
  }

  // 3. Pagos, en el orden en que se propusieron, con sus decisiones en orden.
  const pagos = await prisma.pago.findMany({
    where: {
      bolsaId,
      OR: [{ aprobaciones: { some: { OR: [{ contratoTx: null }, { contratoTx: { startsWith: "enviando" } }] } } }, { estado: "vencido", contratoTx: null }],
    },
    orderBy: { createdDate: "asc" },
    include: { aprobaciones: { orderBy: { fecha: "asc" } } },
  });

  for (const pago of pagos) {
    if (pago.aprobaciones.some((a) => enVuelo(a.contratoTx)) || enVuelo(pago.contratoTx)) return "ocupado";
    const propuesta = pago.aprobaciones.find((a) => a.responsableId === pago.proponenteId);
    const propuestoEnContrato = Boolean(propuesta?.contratoTx);

    if (!propuestoEnContrato) {
      // Un pago que ya venció en la app y nunca llegó al contrato no se replica: no movió dinero.
      const vencido = pago.estado === "vencido" || (pago.estado === "pendiente" && pago.venceEn && pago.venceEn < new Date());
      if (vencido || !propuesta) {
        if (pago.estado === "vencido") await marcar("pago", pago.id, "omitido", { contratoTx: null });
        continue;
      }
      const ok = await paso(
        replicar("aprobacion", propuesta.id, `pago ${pago.id}: proponer S/ ${Number(pago.monto).toFixed(2)}`, log, (alFirmar) =>
          enviar(
            cfg,
            cuentaResponsable(cfg, pago.proponenteId),
            llamada(
              cfg,
              "proponer",
              str(bolsaId),
              str(pago.id),
              dir(cuentaResponsable(cfg, pago.proponenteId).publicKey()),
              dir(cfg.emisor.publicKey()),
              i128(solesAUnidades(pago.monto)),
              u32(DIAS_VENCIMIENTO)
            ),
            alFirmar
          ),
          [ERROR_CONTRATO.PagoExiste]
        )
      );
      if (!ok) return "ocupado";
    }

    for (const aprobacion of pago.aprobaciones) {
      if (aprobacion.id === propuesta?.id || aprobacion.contratoTx) continue;
      const cuenta = cuentaResponsable(cfg, aprobacion.responsableId);
      const metodo = aprobacion.decision === "aprobo" ? "aprobar" : "rechazar";
      const ok = await paso(
        replicar("aprobacion", aprobacion.id, `pago ${pago.id}: ${metodo}`, log, (alFirmar) =>
          enviar(cfg, cuenta, llamada(cfg, metodo, str(bolsaId), str(pago.id), dir(cuenta.publicKey())), alFirmar),
          [ERROR_CONTRATO.YaAprobo, ERROR_CONTRATO.PagoNoPendiente]
        )
      );
      if (!ok) return "ocupado";
    }

    if (pago.estado === "vencido" && !pago.contratoTx) {
      try {
        await paso(
          replicar("pago", pago.id, `pago ${pago.id}: marcar vencido`, log, (alFirmar) =>
            enviar(cfg, cfg.emisor, llamada(cfg, "marcar_vencido", str(bolsaId), str(pago.id)), alFirmar),
            [ERROR_CONTRATO.PagoNoPendiente]
          )
        );
      } catch (error) {
        // En la cadena el plazo empezó a contar al replicarse: se vuelve a intentar más adelante.
        if (!(error instanceof ErrorContrato && error.codigo === ERROR_CONTRATO.AunNoVence)) throw error;
      }
    }
  }

  return hizo ? "hizo" : "listo";
}

/**
 * Lleva al contrato todo lo que falta de una bolsa. Nunca lanza: si algo falla queda pendiente
 * y se reintenta en la siguiente acción o con `pnpm contrato:sincronizar`.
 */
export async function sincronizarBolsa(bolsaId: string, log: Log = () => {}): Promise<boolean> {
  const cfg = configContrato();
  if (!cfg) return false;
  try {
    for (let vuelta = 0; vuelta < MAX_VUELTAS; vuelta++) {
      if (await resolverEnVuelo(bolsaId)) return false;
      const resultado = await unaPasada(cfg, bolsaId, log);
      if (resultado === "listo") return true;
      if (resultado === "ocupado") return false;
    }
    return false;
  } catch (error) {
    const mensaje = error instanceof Error ? error.message : String(error);
    log(`FALLÓ bolsa ${bolsaId}: ${mensaje}`);
    console.error(`No se pudo sincronizar la bolsa ${bolsaId} con el contrato:`, mensaje);
    return false;
  }
}
