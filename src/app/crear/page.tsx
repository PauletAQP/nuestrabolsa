import { CrearBolsaWizard } from "@/components/nb/crear-bolsa-wizard";
import { PanelShell } from "@/components/nb/panel-shell";
import { requireUsuario } from "@/lib/queries";

export default async function CrearPage() {
  await requireUsuario(["admin"]);
  return (
    <PanelShell
      rol="Administrador"
      links={[
        { href: "/admin", label: "Mis bolsas", icono: "panel" },
        { href: "/crear", label: "Crear bolsa", icono: "crear" },
        { href: "/elegir", label: "Cambiar de panel", icono: "bolsas" },
      ]}
    >
      <main className="flex flex-1 items-center justify-center px-4 py-12">
        <CrearBolsaWizard />
      </main>
    </PanelShell>
  );
}
