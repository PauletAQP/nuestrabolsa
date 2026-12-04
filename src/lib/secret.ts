import "server-only";

const SECRETO_DESARROLLO = "dev-secret-change-in-production-please-use-a-long-random-string-32chars";

let cache: Uint8Array | null = null;

/**
 * Clave para firmar la sesión y los enlaces de archivos.
 * En producción SESSION_SECRET es obligatorio: sin él cualquiera podría firmar sesiones con el valor de desarrollo.
 * Se lee al usarla (no al importar el módulo) para no romper `next build`.
 */
export function sessionSecret(): Uint8Array {
  if (cache) return cache;
  const valor = process.env.SESSION_SECRET?.trim();
  if (!valor) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("Falta SESSION_SECRET: defínelo en las variables de entorno de producción");
    }
    cache = new TextEncoder().encode(SECRETO_DESARROLLO);
    return cache;
  }
  cache = new TextEncoder().encode(valor);
  return cache;
}
