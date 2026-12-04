import { NextRequest, NextResponse } from "next/server";
import { ArchivoInvalido, saveUploadedFile, signedFileUrl } from "@/lib/files";
import { getSession } from "@/lib/session";

export async function POST(req: NextRequest) {
  // Solo suben archivos el admin (acta y DNI al crear la bolsa) y el comité (cotización del retiro).
  const session = await getSession();
  const puedeSubir =
    session?.tipo === "responsable" || (session?.tipo === "usuario" && session.rol === "admin");
  if (!session || !puedeSubir) {
    return NextResponse.json({ error: "Debes iniciar sesión para subir archivos" }, { status: 401 });
  }

  const formData = await req.formData();
  const file = formData.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "No se envió ningún archivo" }, { status: 400 });
  }

  try {
    const fileId = await saveUploadedFile(file, session.usuarioId);
    const url = await signedFileUrl(fileId);
    return NextResponse.json({ fileId, url });
  } catch (err) {
    if (err instanceof ArchivoInvalido) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    console.error("No se pudo guardar el archivo subido:", err);
    return NextResponse.json({ error: "No se pudo subir el archivo" }, { status: 500 });
  }
}
