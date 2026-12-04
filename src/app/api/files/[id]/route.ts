import { NextRequest, NextResponse } from "next/server";
import { verifyFileToken, readUploadedFile } from "@/lib/files";

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const token = req.nextUrl.searchParams.get("token");
  if (!token) return NextResponse.json({ error: "Falta el token" }, { status: 401 });

  const fileId = await verifyFileToken(token);
  if (!fileId || fileId !== id) {
    return NextResponse.json({ error: "Enlace inválido o vencido" }, { status: 403 });
  }

  const archivo = await readUploadedFile(fileId);
  if (!archivo) {
    return NextResponse.json({ error: "Archivo no encontrado" }, { status: 404 });
  }

  return new NextResponse(new Uint8Array(archivo.datos), {
    headers: {
      "Content-Type": archivo.tipo,
      "Cache-Control": "private, max-age=60",
    },
  });
}
