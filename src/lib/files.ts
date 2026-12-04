import "server-only";
import { randomUUID } from "crypto";
import { SignJWT, jwtVerify } from "jose";
import { prisma } from "@/lib/prisma";

const secret = new TextEncoder().encode(
  process.env.SESSION_SECRET ?? "dev-secret-change-in-production-please-use-a-long-random-string-32chars"
);

const ALLOWED_TYPES: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "application/pdf": "pdf",
};

/** Vercel rechaza cuerpos de más de 4,5 MB; el navegador comprime las fotos antes de subirlas. */
export const MAX_BYTES = 4 * 1024 * 1024;

/**
 * Guarda el archivo en la tabla `archivos` (el disco de Vercel es de solo lectura).
 * Devuelve el id con extensión, que es lo que se guarda en actaUri, dniFotoUri o comprobanteUri.
 */
export class ArchivoInvalido extends Error {}

export async function saveUploadedFile(file: File, subidoPorId: string | null): Promise<string> {
  const ext = ALLOWED_TYPES[file.type];
  if (!ext) throw new ArchivoInvalido("Tipo de archivo no permitido");
  if (file.size > MAX_BYTES) throw new ArchivoInvalido("El archivo supera los 4 MB");

  const fileId = `${randomUUID()}.${ext}`;
  const datos = new Uint8Array(await file.arrayBuffer());
  await prisma.archivo.create({ data: { id: fileId, tipo: file.type, datos, subidoPorId } });
  return fileId;
}

export async function readUploadedFile(fileId: string): Promise<{ tipo: string; datos: Uint8Array } | null> {
  return prisma.archivo.findUnique({ where: { id: fileId }, select: { tipo: true, datos: true } });
}

export async function signFileToken(fileId: string, ttlSeconds = 300): Promise<string> {
  return new SignJWT({ fileId })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(Math.floor(Date.now() / 1000) + ttlSeconds)
    .sign(secret);
}

export async function verifyFileToken(token: string): Promise<string | null> {
  try {
    const { payload } = await jwtVerify(token, secret);
    return (payload.fileId as string) ?? null;
  } catch {
    return null;
  }
}

export async function signedFileUrl(fileId: string | null | undefined): Promise<string | null> {
  if (!fileId) return null;
  const token = await signFileToken(fileId);
  return `/api/files/${fileId}?token=${token}`;
}
