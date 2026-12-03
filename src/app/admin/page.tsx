import Link from "next/link";
import { PanelShell } from "@/components/nb/panel-shell";
import { BuscadorBolsas } from "@/components/nb/buscador-bolsas";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { getBolsasAdminConComite, requireUsuario } from "@/lib/queries";
import { formatFechaLima } from "@/lib/format";
import { cn } from "@/lib/utils";

type Miembro = {
  id: string;
  nombre: string;
  apellidos: string;
  dni: string;
  celular: string;
  coincide: boolean;
};

function FilaMiembro({ miembro, cargo }: { miembro: Miembro; cargo?: string }) {
  return (
    <li
      className={cn(
        "flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3",
        miembro.coincide && "border-primary bg-primary/5",
      )}
    >
      <div className="min-w-0">
        <p className="font-medium">
          {miembro.nombre} {miembro.apellidos}
        </p>
        <p className="text-xs text-muted-foreground">
          DNI <span className="font-mono">{miembro.dni}</span> · {miembro.celular}
        </p>
      </div>
      {cargo && (
        <Badge variant="secondary" className="capitalize">
          {cargo}
        </Badge>
      )}
    </li>
  );
}

export default async function AdminPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const session = await requireUsuario(["admin"]);
  const { q = "" } = await searchParams;
  const busqueda = q.trim();
  const bolsas = await getBolsasAdminConComite(session.usuarioId, busqueda);

  // Al buscar, se abren las bolsas donde algún responsable coincide por DNI.
  const abiertas = bolsas.filter((b) => b.responsables.some((r) => r.coincide)).map((b) => b.id);

  return (
    <PanelShell
      rol="Administrador"
      links={[
        { href: "/admin", label: "Mis bolsas", icono: "panel" },
        { href: "/crear", label: "Crear bolsa", icono: "crear" },
        { href: "/elegir", label: "Cambiar de panel", icono: "bolsas" },
      ]}
    >
      <main className="mx-auto w-full max-w-3xl space-y-6 px-4 py-8">
        <div className="flex items-center justify-between">
          <h1 className="text-title-1">Mis bolsas</h1>
          <Link href="/crear" className={buttonVariants()}>
            Crear bolsa
          </Link>
        </div>

        <BuscadorBolsas valorInicial={busqueda} />

        {bolsas.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            {busqueda
              ? `No hay bolsas ni responsables que coincidan con “${busqueda}”.`
              : "Todavía no creaste ninguna bolsa."}
          </p>
        ) : (
          <Accordion key={busqueda} multiple defaultValue={abiertas} className="rounded-lg border px-4">
            {bolsas.map((b) => (
              <AccordionItem key={b.id} value={b.id}>
                <AccordionTrigger className="py-4">
                  <div className="min-w-0">
                    <p className="text-base font-semibold">{b.nombre}</p>
                    <p className="text-xs font-normal text-muted-foreground">
                      {b.colegio} · creada el {formatFechaLima(b.createdDate)} ·{" "}
                      {b.responsables.length} en el comité
                    </p>
                  </div>
                </AccordionTrigger>
                <AccordionContent className="space-y-5 pb-4">
                  <section className="space-y-2">
                    <h2 className="text-sm font-semibold">Comité</h2>
                    {b.responsables.length === 0 ? (
                      <p className="text-muted-foreground">Sin responsables asignados.</p>
                    ) : (
                      <ul className="space-y-2">
                        {b.responsables.map((r) => (
                          <FilaMiembro key={r.id} miembro={r} cargo={r.cargo} />
                        ))}
                      </ul>
                    )}
                  </section>

                  <section className="space-y-2">
                    <div className="flex justify-between rounded-lg border p-3">
                      <span>Código de invitación para familias</span>
                      <span className="font-mono font-semibold">{b.codigoInvitacion}</span>
                    </div>
                    <div className="flex justify-between rounded-lg border p-3">
                      <span>Enlace público</span>
                      <Link href={`/b/${b.codigoPublico}`} className="font-mono">
                        /b/{b.codigoPublico}
                      </Link>
                    </div>
                  </section>
                </AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        )}
      </main>
    </PanelShell>
  );
}
