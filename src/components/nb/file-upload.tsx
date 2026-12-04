"use client";

import { useState } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Loader2, CheckCircle2 } from "lucide-react";

export function FileUpload({
  id,
  label,
  onUploaded,
}: {
  id: string;
  label: string;
  onUploaded: (fileId: string) => void;
}) {
  const [status, setStatus] = useState<"idle" | "uploading" | "done" | "error">("idle");
  const [fileName, setFileName] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleChange(e: React.ChangeEvent<HTMLInputElement>) {
    const original = e.target.files?.[0];
    if (!original) return;
    setStatus("uploading");
    setFileName(original.name);
    setError(null);
    try {
      const file = await comprimirSiEsFoto(original);
      if (file.size > MAX_BYTES) throw new Error("El archivo supera los 4 MB");
      const formData = new FormData();
      formData.append("file", file);
      const res = await fetch("/api/upload", { method: "POST", body: formData });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? "No se pudo subir el archivo");
      onUploaded(data.fileId);
      setStatus("done");
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo subir el archivo");
      setStatus("error");
    }
  }

  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} type="file" accept="image/png,image/jpeg,image/webp,application/pdf" onChange={handleChange} />
      {status === "uploading" && (
        <p className="flex items-center gap-1 text-xs text-muted-foreground">
          <Loader2 className="size-3 animate-spin" /> Subiendo {fileName}…
        </p>
      )}
      {status === "done" && (
        <p className="flex items-center gap-1 text-xs text-emerald-600">
          <CheckCircle2 className="size-3" /> {fileName} guardado de forma privada
        </p>
      )}
      {status === "error" && <p className="text-xs text-destructive">{error ?? "No se pudo subir el archivo"}</p>}
    </div>
  );
}

/** Debe coincidir con MAX_BYTES de src/lib/files.ts (Vercel rechaza cuerpos de más de 4,5 MB). */
const MAX_BYTES = 4 * 1024 * 1024;
const LADO_MAXIMO = 2000;
const UMBRAL_COMPRESION = 1.5 * 1024 * 1024;

/** Las fotos del celular suelen pesar más de 4 MB: se reducen a JPEG de 2000 px como máximo. */
async function comprimirSiEsFoto(file: File): Promise<File> {
  if (!file.type.startsWith("image/") || file.size <= UMBRAL_COMPRESION) return file;
  const bitmap = await createImageBitmap(file);
  const escala = Math.min(1, LADO_MAXIMO / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * escala);
  canvas.height = Math.round(bitmap.height * escala);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
  if (!blob) return file;
  return new File([blob], file.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" });
}
