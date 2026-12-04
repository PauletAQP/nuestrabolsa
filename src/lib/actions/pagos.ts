"use server";

import { prisma } from "@/lib/prisma";
import { anclarRegistro, appendRegistro } from "@/lib/registro";
import { sincronizarBolsa } from "@/lib/contrato";
import { getSession } from "@/lib/session";
import { getNombreResponsable, getSaldoBolsa } from "@/lib/queries";
import { proponerPagoSchema, decidirPagoSchema, type ProponerPagoInput } from "@/lib/schemas";
import { formatSoles } from "@/lib/format";
import { revalidatePath } from "next/cache";
import { after } from "next/server";

export type FormResult = { ok: true } | { ok: false; error: string };

const DIAS_VENCIMIENTO = 7;

class SaldoInsuficienteError extends Error {
  constructor(public saldo: number) {
    super("Saldo insuficiente");
  }
}

export async function proponerPagoAction(input: ProponerPagoInput): Promise<FormResult> {
  const session = await getSession();
  if (!session || session.tipo !== "responsable") {
    return { ok: false, error: "Solo un responsable del comité puede proponer un retiro" };
  }
  const parsed = proponerPagoSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Datos inválidos" };
  }
  const data = parsed.data;

  const saldo = await getSaldoBolsa(session.bolsaId);
  if (data.monto > saldo.disponible) {
    const reservado = saldo.reservado > 0 ? ` (${formatSoles(saldo.reservado)} ya están reservados en pagos pendientes)` : "";
    return {
      ok: false,
      error: `El monto supera el saldo disponible de ${formatSoles(saldo.disponible)}${reservado}`,
    };
  }

  const proponente = { id: session.responsableId, nombre: await getNombreResponsable(session.responsableId) };
  const venceEn = new Date(Date.now() + DIAS_VENCIMIENTO * 24 * 60 * 60 * 1000);

  const registroId = await prisma.$transaction(async (tx) => {
    const registro = await appendRegistro(tx, {
      bolsaId: session.bolsaId,
      tipo: "pago_propuesto",
      detalle: `${proponente.nombre} propone pagar S/ ${data.monto.toFixed(2)} a ${data.proveedor}: ${data.motivo}`,
    });

    const pago = await tx.pago.create({
      data: {
        bolsaId: session.bolsaId,
        proveedor: data.proveedor,
        cuentaProveedor: data.cuentaProveedor,
        monto: data.monto,
        motivo: data.motivo,
        proponenteId: proponente.id,
        proponenteNombre: proponente.nombre,
        estado: "pendiente",
        venceEn,
        comprobanteUri: data.comprobanteUri,
        registroId: registro.id,
      },
    });

    await tx.aprobacion.create({
      data: {
        bolsaId: session.bolsaId,
        pagoId: pago.id,
        responsableId: proponente.id,
        responsableNombre: proponente.nombre,
        decision: "aprobo",
      },
    });
    return registro.id;
  });

  after(() => anclarRegistro(registroId));
  after(() => sincronizarBolsa(session.bolsaId));

  revalidatePath("/comite");
  return { ok: true };
}

export async function decidirPagoAction(input: {
  pagoId: string;
  decision: "aprobo" | "rechazo";
  motivoRechazo?: string;
}): Promise<FormResult> {
  const session = await getSession();
  if (!session || session.tipo !== "responsable") {
    return { ok: false, error: "Solo un responsable del comité puede decidir sobre un pago" };
  }
  const parsed = decidirPagoSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Datos inválidos" };
  }
  const data = parsed.data;

  const pago = await prisma.pago.findFirst({
    where: { id: data.pagoId, bolsaId: session.bolsaId },
    include: { aprobaciones: true },
  });
  if (!pago) return { ok: false, error: "Pago no encontrado" };
  if (pago.estado !== "pendiente") return { ok: false, error: "Este pago ya no está pendiente" };

  const yaDecidio = pago.aprobaciones.some((a) => a.responsableId === session.responsableId);
  if (yaDecidio) return { ok: false, error: "Ya registraste una decisión sobre este pago" };

  const responsable = { id: session.responsableId, nombre: await getNombreResponsable(session.responsableId) };

  if (data.decision === "rechazo") {
    const registroRechazoId = await prisma.$transaction(async (tx) => {
      await tx.aprobacion.create({
        data: {
          bolsaId: session.bolsaId,
          pagoId: pago.id,
          responsableId: responsable.id,
          responsableNombre: responsable.nombre,
          decision: "rechazo",
        },
      });

      const registro = await appendRegistro(tx, {
        bolsaId: session.bolsaId,
        tipo: "pago_rechazado",
        detalle: `${responsable.nombre} rechazó el pago a ${pago.proveedor}: ${data.motivoRechazo ?? "sin motivo indicado"}`,
      });

      await tx.pago.update({
        where: { id: pago.id },
        data: { estado: "rechazado", motivoRechazo: data.motivoRechazo, registroId: registro.id },
      });
      return registro.id;
    });

    after(() => anclarRegistro(registroRechazoId));
    after(() => sincronizarBolsa(session.bolsaId));

    revalidatePath("/comite");
    return { ok: true };
  }

  const totalAprobaciones = pago.aprobaciones.length + 1;

  let registroDecisionId: string;
  try {
    registroDecisionId = await prisma.$transaction(async (tx) => {
      if (totalAprobaciones >= 3) {
        // Con la tercera aprobación se paga: el saldo real debe alcanzar, para que nunca quede negativo.
        const { saldo } = await getSaldoBolsa(session.bolsaId, tx);
        if (Number(pago.monto) > saldo) throw new SaldoInsuficienteError(saldo);
      }
      await tx.aprobacion.create({
        data: {
          bolsaId: session.bolsaId,
          pagoId: pago.id,
          responsableId: responsable.id,
          responsableNombre: responsable.nombre,
          decision: "aprobo",
        },
      });

      if (totalAprobaciones >= 3) {
        const registro = await appendRegistro(tx, {
          bolsaId: session.bolsaId,
          tipo: "pago_pagado",
          detalle: `Pago de S/ ${Number(pago.monto).toFixed(2)} a ${pago.proveedor} completó 3 de 3 aprobaciones y fue pagado`,
        });
        await tx.pago.update({
          where: { id: pago.id },
          data: { estado: "pagado", pagadoEn: new Date(), registroId: registro.id },
        });
        return registro.id;
      } else {
        const registro = await appendRegistro(tx, {
          bolsaId: session.bolsaId,
          tipo: "pago_aprobado",
          detalle: `${responsable.nombre} aprobó el pago a ${pago.proveedor} (${totalAprobaciones} de 3)`,
        });
        await tx.pago.update({ where: { id: pago.id }, data: { registroId: registro.id } });
        return registro.id;
      }
    });
  } catch (error) {
    if (error instanceof SaldoInsuficienteError) {
      return {
        ok: false,
        error: `El saldo actual es ${formatSoles(error.saldo)} y no alcanza para pagar ${formatSoles(Number(pago.monto))}. No se puede aprobar este pago.`,
      };
    }
    throw error;
  }

  after(() => anclarRegistro(registroDecisionId));
  after(() => sincronizarBolsa(session.bolsaId));

  revalidatePath("/comite");
  return { ok: true };
}

/** Marca como vencidos los pagos pendientes cuya fecha límite ya pasó. Se llama antes de listar pagos. */
export async function marcarVencidos(bolsaId: string) {
  const vencidos = await prisma.pago.findMany({
    where: { bolsaId, estado: "pendiente", venceEn: { lt: new Date() } },
  });

  for (const pago of vencidos) {
    const registroId = await prisma.$transaction(async (tx) => {
      const registro = await appendRegistro(tx, {
        bolsaId,
        tipo: "pago_vencido",
        detalle: `El pago de S/ ${Number(pago.monto).toFixed(2)} a ${pago.proveedor} venció sin completar las aprobaciones`,
      });
      await tx.pago.update({ where: { id: pago.id }, data: { estado: "vencido", registroId: registro.id } });
      return registro.id;
    });
    after(() => anclarRegistro(registroId));
  }
  if (vencidos.length > 0) after(() => sincronizarBolsa(bolsaId));
}
