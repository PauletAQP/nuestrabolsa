import { Badge } from "@/components/ui/badge";
import { DescargarContratoPago, type ContratoPago } from "@/components/nb/descargar-contrato-pago";
import { formatFechaLima, TIPO_MOVIMIENTO_LABEL } from "@/lib/format";
import { Anchor, CheckCircle2, ExternalLink, WifiOff, XCircle } from "lucide-react";

type RegistroItem = {
  id: string;
  secuencia: number;
  tipo: string;
  detalle: string;
  codigo: string;
  anterior: string | null;
  createdDate: Date;
  fuente: string;
  enlaceVerificable: string | null;
};

/** Resultado de comprobar el anclaje en Stellar: ok, no coincide o Horizon no respondió. */
export type EstadoStellar = "ok" | "no_coincide" | "no_disponible";

export function RegistroList({
  registros,
  validez,
  stellar,
  contratos,
  bolsa,
  contratoId = null,
}: {
  registros: RegistroItem[];
  validez?: { secuencia: number; valido: boolean }[];
  stellar?: Record<string, EstadoStellar>;
  /** Pagos aprobados por los 3 firmantes, por id de registro: habilitan el PDF del contrato. */
  contratos?: Record<string, ContratoPago>;
  bolsa?: { nombre: string; colegio: string };
  contratoId?: string | null;
}) {
  const mapaValidez = new Map(validez?.map((v) => [v.secuencia, v.valido]));

  if (registros.length === 0) {
    return <p className="text-sm text-muted-foreground">Todavía no hay movimientos en esta bolsa.</p>;
  }

  return (
    <ol className="space-y-3">
      {[...registros].reverse().map((r) => {
        const valido = mapaValidez.has(r.secuencia) ? mapaValidez.get(r.secuencia) : undefined;
        return (
          <li key={r.id} className="rounded-lg border p-3">
            <div className="flex items-start justify-between gap-2">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <Badge variant="secondary">#{r.secuencia}</Badge>
                  <Badge>{TIPO_MOVIMIENTO_LABEL[r.tipo] ?? r.tipo}</Badge>
                  {valido !== undefined &&
                    (valido ? (
                      <span className="flex items-center gap-1 text-xs text-emerald-600">
                        <CheckCircle2 className="size-3.5" /> verificado
                      </span>
                    ) : (
                      <span className="flex items-center gap-1 text-xs text-destructive">
                        <XCircle className="size-3.5" /> no coincide
                      </span>
                    ))}
                </div>
                <p className="text-sm">{r.detalle}</p>
                <p className="font-mono text-xs text-muted-foreground break-all">
                  código: {r.codigo.slice(0, 16)}… {r.anterior ? `· anterior: ${r.anterior.slice(0, 16)}…` : "· origen de la cadena"}
                </p>
                {r.tipo === "pago_pagado" && bolsa && contratos?.[r.id] && (
                  <DescargarContratoPago bolsa={bolsa} contrato={contratos[r.id]} registro={r} contratoId={contratoId} />
                )}
                {r.fuente === "stellar" && r.enlaceVerificable && (
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-base">
                    <span className="flex items-center gap-1">
                      <Anchor className="size-4" aria-hidden /> Anclado en Stellar testnet
                    </span>
                    <a
                      href={r.enlaceVerificable}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-1 underline underline-offset-4"
                    >
                      Ver en el explorador <ExternalLink className="size-4" aria-hidden />
                    </a>
                    {stellar?.[r.id] === "ok" && (
                      <span className="flex items-center gap-1 text-emerald-700">
                        <CheckCircle2 className="size-4" aria-hidden /> verificado en Stellar
                      </span>
                    )}
                    {stellar?.[r.id] === "no_coincide" && (
                      <span className="flex items-center gap-1 text-destructive">
                        <XCircle className="size-4" aria-hidden /> no coincide en Stellar
                      </span>
                    )}
                    {stellar?.[r.id] === "no_disponible" && (
                      <span className="flex items-center gap-1 text-muted-foreground">
                        <WifiOff className="size-4" aria-hidden /> no se pudo consultar Stellar ahora
                      </span>
                    )}
                  </div>
                )}
              </div>
              <span className="shrink-0 text-xs text-muted-foreground">{formatFechaLima(r.createdDate)}</span>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
