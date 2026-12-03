"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ArrowLeftRight,
  Banknote,
  ChartColumn,
  FilePlus2,
  HandCoins,
  House,
  LayoutDashboard,
  LogOut,
  Menu,
  Plus,
  ReceiptText,
  ShieldCheck,
  UserCog,
  Users,
  type LucideIcon,
} from "lucide-react";
import { logoutAction } from "@/lib/actions/auth";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { cn } from "cn";

// Los layouts del servidor pasan el nombre del ícono (no se pueden pasar componentes a un componente de cliente).
const ICONOS = {
  panel: LayoutDashboard,
  inicio: House,
  aportar: HandCoins,
  movimientos: ReceiptText,
  proponer: FilePlus2,
  familias: Users,
  efectivo: Banknote,
  crm: ChartColumn,
  registro: ShieldCheck,
  bolsas: ArrowLeftRight,
  crear: Plus,
  admins: UserCog,
} satisfies Record<string, LucideIcon>;

export type IconoPanel = keyof typeof ICONOS;
export type LinkPanel = { href: string; label: string; icono: IconoPanel };

const ITEM = "flex min-h-12 w-full items-center gap-3 rounded-lg px-3 text-base font-bold transition-colors outline-none focus-visible:ring-3 focus-visible:ring-brand-bright";

function Navegacion({ links, conSalir, onNavigate }: { links: LinkPanel[]; conSalir: boolean; onNavigate?: () => void }) {
  const pathname = usePathname();
  // Un enlace de inicio ("/comite") solo se marca en su propia página; los demás también en sus subpáginas.
  const activo = (l: LinkPanel) =>
    pathname === l.href ||
    (!links.some((o) => o.href !== l.href && o.href.startsWith(`${l.href}/`)) && pathname.startsWith(`${l.href}/`));

  return (
    <nav aria-label="Menú del panel" className="flex flex-1 flex-col gap-1">
      {links.map((l) => {
        const Icono = ICONOS[l.icono];
        const esActivo = activo(l);
        return (
          <Link
            key={l.href}
            href={l.href}
            onClick={onNavigate}
            aria-current={esActivo ? "page" : undefined}
            className={cn(ITEM, esActivo ? "bg-white text-surface-deep" : "text-white/85 hover:bg-white/10 hover:text-white")}
          >
            <Icono className="size-5 shrink-0" aria-hidden />
            {l.label}
          </Link>
        );
      })}
      {conSalir && (
        <form action={logoutAction} className="mt-auto pt-4">
          <button type="submit" className={cn(ITEM, "text-white/85 hover:bg-white/10 hover:text-white")}>
            <LogOut className="size-5 shrink-0" aria-hidden />
            Salir
          </button>
        </form>
      )}
    </nav>
  );
}

function Marca({ rol, contexto }: { rol: string; contexto?: string }) {
  return (
    <div className="space-y-3">
      <Link href="/" className="block font-display text-2xl leading-7 font-bold text-white">
        Nuestra
        <br />
        Bolsa
      </Link>
      <div className="space-y-1">
        <span className="inline-block rounded-full bg-white/15 px-3 py-1 text-base font-bold text-white">{rol}</span>
        {contexto && <p className="text-base leading-snug text-white/80">{contexto}</p>}
      </div>
    </div>
  );
}

/**
 * Estructura de los paneles: menú fijo a la izquierda en pantallas grandes
 * y barra superior con menú desplegable en el celular.
 */
export function PanelShell({
  rol,
  contexto,
  links,
  conSalir = true,
  children,
}: {
  rol: string;
  contexto?: string;
  links: LinkPanel[];
  /** false en vistas públicas, donde no hay sesión que cerrar. */
  conSalir?: boolean;
  children: React.ReactNode;
}) {
  const [abierto, setAbierto] = useState(false);

  return (
    <div className="flex min-h-full flex-1 flex-col lg:flex-row">
      <aside className="sticky top-0 hidden h-screen w-72 shrink-0 flex-col gap-8 overflow-y-auto bg-surface-deep p-5 lg:flex">
        <Marca rol={rol} contexto={contexto} />
        <Navegacion links={links} conSalir={conSalir} />
      </aside>

      <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 bg-surface-deep px-4 lg:hidden">
        <Link href="/" className="font-display text-xl font-bold text-white">
          Nuestra Bolsa
        </Link>
        <span className="min-w-0 flex-1 truncate text-right text-base text-white/80">{rol}</span>
        <Button
          variant="ghost"
          size="icon-lg"
          className="text-white hover:bg-white/10 hover:text-white"
          onClick={() => setAbierto(true)}
          aria-label="Abrir menú"
        >
          <Menu className="size-6" aria-hidden />
        </Button>
      </header>

      <Sheet open={abierto} onOpenChange={setAbierto}>
        <SheetContent
          side="left"
          className="gap-8 border-none bg-surface-deep p-5 text-white data-[side=left]:w-80 [&_[data-slot=sheet-close]]:text-white [&_[data-slot=sheet-close]]:hover:bg-white/10"
        >
          <SheetTitle className="sr-only">Menú del panel</SheetTitle>
          <Marca rol={rol} contexto={contexto} />
          <Navegacion links={links} conSalir={conSalir} onNavigate={() => setAbierto(false)} />
        </SheetContent>
      </Sheet>

      <div className="min-w-0 flex-1 bg-surface">{children}</div>
    </div>
  );
}
