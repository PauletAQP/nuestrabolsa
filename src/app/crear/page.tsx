import { CrearBolsaWizard } from "@/components/nb/crear-bolsa-wizard";
import { TopNav } from "@/components/nb/top-nav";
import { requireUsuario } from "@/lib/queries";

export default async function CrearPage() {
  await requireUsuario(["admin"]);
  return (
    <div className="flex min-h-full flex-1 flex-col">
      <TopNav
        titulo="Nuestra Bolsa · Administrador"
        links={[
          { href: "/admin", label: "Panel" },
          { href: "/elegir", label: "Mis bolsas" },
        ]}
      />
      <main className="flex-1 flex items-center justify-center px-4 py-12">
        <CrearBolsaWizard />
      </main>
    </div>
  );
}
