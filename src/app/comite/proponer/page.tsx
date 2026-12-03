import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ProponerPagoForm } from "@/components/nb/proponer-pago-form";
import { getSaldoBolsa, requireResponsable } from "@/lib/queries";

export default async function ProponerPagoPage() {
  const session = await requireResponsable();
  const { disponible, reservado } = await getSaldoBolsa(session.bolsaId);

  return (
    <main className="mx-auto max-w-md px-4 py-8">
      <Card>
        <CardHeader>
          <CardTitle>Proponer un pago</CardTitle>
          <CardDescription>Quedarás como la primera de las 3 aprobaciones</CardDescription>
        </CardHeader>
        <CardContent>
          <ProponerPagoForm disponible={disponible} reservado={reservado} />
        </CardContent>
      </Card>
    </main>
  );
}
