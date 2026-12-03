import type { LinkPanel } from "@/components/nb/panel-shell";

// Enlaces del menú lateral de cada panel. Se usan tanto en los layouts como en la
// vista pública del registro, para que el menú sea el mismo en todas partes.

export function linksComite(codigoPublico: string): LinkPanel[] {
  return [
    { href: "/comite", label: "Panel", icono: "panel" },
    { href: "/comite/proponer", label: "Proponer retiro", icono: "proponer" },
    { href: "/comite/aportes", label: "Pagos de padres", icono: "aportar" },
    { href: "/comite/familias", label: "Familias", icono: "familias" },
    { href: "/comite/efectivo", label: "Efectivo", icono: "efectivo" },
    { href: "/comite/crm", label: "CRM", icono: "crm" },
    { href: `/b/${codigoPublico}/registro`, label: "Registro encadenado", icono: "registro" },
    { href: "/elegir", label: "Mis bolsas", icono: "bolsas" },
  ];
}

export function linksFamilia(codigoPublico: string): LinkPanel[] {
  return [
    { href: "/inicio", label: "Inicio", icono: "inicio" },
    { href: "/inicio/aportar", label: "Aportar", icono: "aportar" },
    { href: "/inicio/pagos", label: "Pagos y movimientos", icono: "movimientos" },
    { href: `/b/${codigoPublico}/registro`, label: "Registro encadenado", icono: "registro" },
    { href: "/elegir", label: "Mis bolsas", icono: "bolsas" },
  ];
}

/** Para quien mira la bolsa sin haber iniciado sesión. */
export function linksPublico(codigoPublico: string): LinkPanel[] {
  return [
    { href: `/b/${codigoPublico}`, label: "La bolsa", icono: "panel" },
    { href: `/b/${codigoPublico}/registro`, label: "Registro encadenado", icono: "registro" },
    { href: "/", label: "Ingresar", icono: "inicio" },
  ];
}
