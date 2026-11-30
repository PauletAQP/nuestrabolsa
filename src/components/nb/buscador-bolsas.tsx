"use client";

import { useEffect, useRef, useTransition } from "react";
import { usePathname, useRouter } from "next/navigation";
import { LoaderCircleIcon, SearchIcon } from "lucide-react";
import { Input } from "@/components/ui/input";

const ESPERA_MS = 400;

/** Barra de búsqueda que actualiza `?q=` en la URL al dejar de escribir. */
export function BuscadorBolsas({ valorInicial }: { valorInicial: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const [buscando, startTransition] = useTransition();
  const temporizador = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => () => clearTimeout(temporizador.current), []);

  function buscar(texto: string) {
    const q = texto.trim();
    const url = q ? `${pathname}?q=${encodeURIComponent(q)}` : pathname;
    // replace: no llena el historial con cada búsqueda intermedia.
    startTransition(() => router.replace(url, { scroll: false }));
  }

  function alEscribir(texto: string) {
    clearTimeout(temporizador.current);
    temporizador.current = setTimeout(() => buscar(texto), ESPERA_MS);
  }

  return (
    <form
      role="search"
      className="relative"
      onSubmit={(e) => {
        // Enter busca de inmediato, sin esperar.
        e.preventDefault();
        clearTimeout(temporizador.current);
        buscar(new FormData(e.currentTarget).get("q")?.toString() ?? "");
      }}
    >
      <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
      <Input
        name="q"
        type="search"
        defaultValue={valorInicial}
        onChange={(e) => alEscribir(e.target.value)}
        placeholder="Buscar por DNI de un responsable o nombre de bolsa"
        aria-label="Buscar por DNI de un responsable o nombre de bolsa"
        className="pr-8 pl-8"
      />
      {buscando && (
        <LoaderCircleIcon
          aria-label="Buscando"
          className="absolute top-1/2 right-2.5 size-4 -translate-y-1/2 animate-spin text-muted-foreground"
        />
      )}
    </form>
  );
}
