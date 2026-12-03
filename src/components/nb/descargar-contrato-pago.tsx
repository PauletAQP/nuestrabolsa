"use client";

import { Button } from "@/components/ui/button";
import { FileText } from "lucide-react";
import { formatFechaLima } from "@/lib/format";

/** Datos de un pago aprobado por los 3 responsables (sin cuentas bancarias). */
export type ContratoPago = {
  proveedor: string;
  motivo: string;
  monto: number;
  proponenteNombre: string | null;
  pagadoEn: string | null; // ISO
  aprobaciones: { nombre: string; fecha: string }[]; // ISO
};

type RegistroDelPago = {
  secuencia: number;
  codigo: string;
  anterior: string | null;
  createdDate: Date;
  fuente: string;
  enlaceVerificable: string | null;
};

const MARGEN = 20;
const ANCHO = 170;

/**
 * Genera el PDF del pago aprobado por los 3 firmantes. Lleva el código de su eslabón en el
 * registro encadenado y, si existen, los enlaces verificables en Stellar testnet.
 */
export function DescargarContratoPago({
  bolsa,
  contrato,
  registro,
  contratoId,
}: {
  bolsa: { nombre: string; colegio: string };
  contrato: ContratoPago;
  registro: RegistroDelPago;
  /** ID del contrato Soroban en testnet; null mientras no esté desplegado. */
  contratoId: string | null;
}) {
  async function descargar() {
    const { jsPDF } = await import("jspdf");
    const doc = new jsPDF();
    let y = 22;

    const titulo = (texto: string) => {
      y += 4;
      doc.setFont("helvetica", "bold");
      doc.setFontSize(12);
      doc.setTextColor(7, 82, 77);
      doc.text(texto, MARGEN, y);
      y += 7;
      doc.setTextColor(20);
    };
    const fila = (etiqueta: string, valor: string) => {
      doc.setFont("helvetica", "bold");
      doc.setFontSize(11);
      doc.text(etiqueta, MARGEN, y);
      doc.setFont("helvetica", "normal");
      const lineas = doc.splitTextToSize(valor, ANCHO - 55) as string[];
      doc.text(lineas, MARGEN + 55, y);
      y += 7 * lineas.length;
    };
    const enlace = (etiqueta: string, url: string) => {
      doc.setFont("helvetica", "bold");
      doc.setFontSize(11);
      doc.text(etiqueta, MARGEN, y);
      doc.setFont("helvetica", "normal");
      doc.setTextColor(11, 122, 115);
      const lineas = doc.splitTextToSize(url, ANCHO - 55) as string[];
      doc.textWithLink(lineas[0], MARGEN + 55, y, { url });
      for (const resto of lineas.slice(1)) {
        y += 5;
        doc.textWithLink(resto, MARGEN + 55, y, { url });
      }
      doc.setTextColor(20);
      y += 7;
    };

    doc.setFont("helvetica", "bold");
    doc.setFontSize(18);
    doc.text("Nuestra Bolsa · Contrato de pago", MARGEN, y);
    y += 8;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(11);
    doc.setTextColor(100);
    doc.text(`${bolsa.nombre} · ${bolsa.colegio}`, MARGEN, y);
    doc.setDrawColor(220);
    y += 5;
    doc.line(MARGEN, y, MARGEN + ANCHO, y);
    doc.setTextColor(20);

    titulo("Pago aprobado");
    fila("Monto", `S/ ${contrato.monto.toFixed(2)}`);
    fila("Proveedor", contrato.proveedor);
    fila("Motivo", contrato.motivo);
    if (contrato.proponenteNombre) fila("Propuesto por", contrato.proponenteNombre);
    if (contrato.pagadoEn) fila("Pagado el", formatFechaLima(contrato.pagadoEn));

    titulo(`Aprobaciones del comité (${contrato.aprobaciones.length} de 3)`);
    contrato.aprobaciones.forEach((a, i) => fila(`${i + 1}. ${a.nombre}`, `aprobó el ${formatFechaLima(a.fecha)}`));

    titulo("Registro encadenado");
    fila("Movimiento", `#${registro.secuencia} · ${formatFechaLima(registro.createdDate)}`);
    fila("Código SHA-256", registro.codigo);
    fila("Código anterior", registro.anterior ?? "Origen de la cadena");

    if (registro.fuente === "stellar" && registro.enlaceVerificable) {
      titulo("Huella en Stellar testnet");
      enlace("Transacción", registro.enlaceVerificable);
    }
    if (contratoId) {
      titulo("Contrato Soroban (Stellar testnet)");
      enlace("Contrato", `https://stellar.expert/explorer/testnet/contract/${contratoId}`);
    }

    y += 8;
    doc.setFontSize(9);
    doc.setTextColor(120);
    doc.text(
      "Este documento resume un pago aprobado por los 3 responsables. Se puede comprobar en la página pública del registro encadenado de la bolsa. Los pagos y aportes digitales de esta demostración son simulados.",
      MARGEN,
      y,
      { maxWidth: ANCHO }
    );

    doc.save(`contrato-pago-${registro.secuencia}.pdf`);
  }

  return (
    <Button variant="outline" onClick={descargar} className="h-10 text-base">
      <FileText className="size-4" aria-hidden /> Descargar contrato (PDF)
    </Button>
  );
}
