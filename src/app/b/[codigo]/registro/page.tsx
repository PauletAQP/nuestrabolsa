import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/session";
import { PanelShell } from "@/components/nb/panel-shell";
import { linksComite, linksFamilia, linksPublico } from "@/lib/menu";
import { getRegistroBolsa } from "@/lib/queries";
import { verificarCadena } from "@/lib/registro";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { RegistroList, type EstadoStellar } from "@/components/nb/registro-list";
import type { ContratoPago } from "@/components/nb/descargar-contrato-pago";
import { direccionTestnet, verificarEnStellar } from "@/lib/stellar";
import { ShieldCheck, ShieldAlert, ExternalLink, Landmark } from "lucide-react";
import { configContrato, enlaceContrato, leerFondo } from "@/lib/contrato";
import { getSaldoBolsa } from "@/lib/saldo";
import { formatSoles } from "@/lib/format";

const MAX_VERIFICACIONES_STELLAR = 20;

export default async function RegistroEncadenadoPage({ params }: { params: Promise<{ codigo: string }> }) {
  const { codigo } = await params;
  const bolsa = await prisma.bolsa.findUnique({ where: { codigoPublico: codigo.toUpperCase() } });
  if (!bolsa) notFound();

  const registros = await getRegistroBolsa(bolsa.id);
  const { valido, detalle } = verificarCadena(registros);

  // Comprueba en Stellar los anclajes más recientes (tope por carga; el resultado se guarda 60 s).
  const anclados = registros
    .filter((r) => r.fuente === "stellar" && r.enlaceVerificable)
    .slice(-MAX_VERIFICACIONES_STELLAR);
  const stellar: Record<string, EstadoStellar> = {};
  await Promise.all(
    anclados.map(async (r) => {
      const txHash = r.enlaceVerificable!.split("/").pop()!;
      try {
        stellar[r.id] = (await verificarEnStellar(txHash, r.codigo)) ? "ok" : "no_coincide";
      } catch {
        stellar[r.id] = "no_disponible";
      }
    })
  );
  const cuentaApp = direccionTestnet();

  // Fondo según el contrato Soroban: se compara con el saldo que calcula la app.
  const contrato = configContrato();
  const [fondo, saldoApp] = await Promise.all([
    contrato ? leerFondo(bolsa.id).catch(() => undefined) : Promise.resolve(null),
    getSaldoBolsa(bolsa.id),
  ]);
  const fondoCoincide = fondo ? Math.abs(fondo.saldo - saldoApp.saldo) < 0.005 : false;

  // El menú lateral depende de quién mira: comité o familia de esta bolsa, o visitante.
  const session = await getSession();
  const esDeEstaBolsa = session && (session.tipo === "responsable" || session.tipo === "familia") && session.bolsaId === bolsa.id;
  const menu = esDeEstaBolsa
    ? {
        rol: session.tipo === "responsable" ? "Comité" : "Familia",
        links: session.tipo === "responsable" ? linksComite(bolsa.codigoPublico) : linksFamilia(bolsa.codigoPublico),
        conSalir: true,
      }
    : { rol: "Vista pública", links: linksPublico(bolsa.codigoPublico), conSalir: false };

  // Pagos que ya reunieron las 3 aprobaciones: de cada uno se puede bajar el contrato en PDF.
  const pagosPagados = await prisma.pago.findMany({
    where: { bolsaId: bolsa.id, estado: "pagado", registroId: { not: null } },
    include: { aprobaciones: { where: { decision: "aprobo" }, orderBy: { fecha: "asc" } } },
  });
  const contratos: Record<string, ContratoPago> = {};
  for (const p of pagosPagados) {
    contratos[p.registroId!] = {
      proveedor: p.proveedor,
      motivo: p.motivo,
      monto: Number(p.monto),
      proponenteNombre: p.proponenteNombre,
      pagadoEn: p.pagadoEn?.toISOString() ?? null,
      aprobaciones: p.aprobaciones.map((a) => ({ nombre: a.responsableNombre ?? "Responsable", fecha: a.fecha.toISOString() })),
    };
  }

  return (
    <PanelShell rol={menu.rol} contexto={bolsa.nombre} links={menu.links} conSalir={menu.conSalir}>
      <main className="flex-1 px-4 py-10">
        <div className="mx-auto max-w-2xl space-y-6">
          <div className="text-center space-y-1">
            <h1 className="text-title-1">Registro encadenado</h1>
            <p className="text-muted-foreground">{bolsa.nombre}</p>
          </div>

          <Card>
            <CardHeader className="flex-row items-center gap-3">
              {valido ? (
                <ShieldCheck className="size-8 text-emerald-600" />
              ) : (
                <ShieldAlert className="size-8 text-destructive" />
              )}
              <div>
                <CardTitle>{valido ? "Cadena verificada" : "La cadena no coincide"}</CardTitle>
                <CardDescription>
                  {valido
                    ? "Cada movimiento fue recalculado a partir del anterior y coincide con lo guardado."
                    : "Alguno de los códigos no coincide con lo que se recalculó. Repórtalo al comité."}
                </CardDescription>
              </div>
            </CardHeader>
          </Card>

          {contrato && (
            <Card>
              <CardHeader className="flex-row items-center gap-3">
                <Landmark className="size-8 shrink-0 text-muted-foreground" aria-hidden />
                <div>
                  <CardTitle>Fondo en el contrato Soroban</CardTitle>
                  <CardDescription>
                    El dinero de la bolsa está reflejado en un contrato de Stellar testnet que solo lo libera con la
                    firma de los 3 responsables.
                  </CardDescription>
                </div>
              </CardHeader>
              <CardContent className="space-y-2 text-base">
                {fondo === undefined ? (
                  <p className="text-muted-foreground">No se pudo consultar el contrato en este momento.</p>
                ) : fondo === null ? (
                  <p className="text-muted-foreground">Esta bolsa se está registrando en el contrato.</p>
                ) : (
                  <>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Saldo en el contrato</span>
                      <span className="font-medium">{formatSoles(fondo.saldo)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Reservado para pagos pendientes</span>
                      <span>{formatSoles(fondo.reservado)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Saldo según la app</span>
                      <span>{formatSoles(saldoApp.saldo)}</span>
                    </div>
                    {fondoCoincide ? (
                      <p className="flex items-center gap-1 text-emerald-700">
                        <ShieldCheck className="size-4" aria-hidden /> El contrato y la app coinciden
                      </p>
                    ) : (
                      <p className="text-muted-foreground">
                        Hay movimientos recientes que aún se están registrando en el contrato.
                      </p>
                    )}
                  </>
                )}
                <a
                  href={enlaceContrato(contrato.contratoId)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 underline underline-offset-4"
                >
                  Ver el contrato en el explorador <ExternalLink className="size-4" aria-hidden />
                </a>
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader>
              <CardTitle>Movimientos</CardTitle>
              <CardDescription>
                <Badge variant="secondary">{registros.length} movimientos</Badge>
              </CardDescription>
            </CardHeader>
            <CardContent>
              <RegistroList
                registros={registros}
                validez={detalle}
                stellar={stellar}
                contratos={contratos}
                bolsa={{ nombre: bolsa.nombre, colegio: bolsa.colegio }}
                contratoId={process.env.BOLSA_FONDO_CONTRACT_ID?.trim() || null}
              />
            </CardContent>
          </Card>

          <div className="space-y-2 text-base text-muted-foreground">
            <p>
              Cada código anclado prueba que el movimiento existía en la fecha de la transacción. Los aportes y pagos
              en soles ocurren fuera de Stellar; el contrato refleja el fondo con un token de prueba (SOLES).
            </p>
            {cuentaApp && (
              <p className="break-all">
                Cuenta de la app en Stellar testnet:{" "}
                <a
                  href={cuentaApp.enlace}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-mono underline underline-offset-4"
                >
                  {cuentaApp.publica} <ExternalLink className="size-4 shrink-0" aria-hidden />
                </a>
              </p>
            )}
          </div>

          <p className="text-center text-sm">
            <Link href={`/b/${bolsa.codigoPublico}`} className="underline underline-offset-4">
              Volver a la bolsa
            </Link>
          </p>
        </div>
      </main>
    </PanelShell>
  );
}
