import { PanelShell } from "@/components/nb/panel-shell";
import { getBolsa, requireFamilia } from "@/lib/queries";
import { linksFamilia } from "@/lib/menu";

export default async function InicioLayout({ children }: { children: React.ReactNode }) {
  const session = await requireFamilia();
  const bolsa = await getBolsa(session.bolsaId);

  return (
    <PanelShell
      rol="Familia"
      contexto={bolsa.nombre}
      links={linksFamilia(bolsa.codigoPublico)}
    >
      {children}
    </PanelShell>
  );
}
