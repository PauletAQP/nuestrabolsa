import { PanelShell } from "@/components/nb/panel-shell";
import { getBolsa, requireResponsable } from "@/lib/queries";
import { linksComite } from "@/lib/menu";
import { marcarVencidos } from "@/lib/actions/pagos";

export default async function ComiteLayout({ children }: { children: React.ReactNode }) {
  const session = await requireResponsable();
  await marcarVencidos(session.bolsaId);
  const bolsa = await getBolsa(session.bolsaId);

  return (
    <PanelShell
      rol="Comité"
      contexto={bolsa.nombre}
      links={linksComite(bolsa.codigoPublico)}
    >
      {children}
    </PanelShell>
  );
}
