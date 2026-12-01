# Nuestra Bolsa · Sistema de diseño

La bolsa común del salón: las familias aportan, el comité propone pagos y cada pago sale solo cuando lo aprueban los responsables. Todo queda a la vista de cualquier padre.

La identidad debe sentirse como una **libreta bien llevada**, no como un banco ni como una aplicación técnica. Los padres la usan desde el celular, a veces con prisa y a veces con poca vista, así que todo es grande, claro y dicho con palabras de la casa.

> Este documento no incluye los íconos: se usa `lucide-react`. Las reglas de uso de íconos que sí aplican están en la sección «Estados» y en «Tamaños».

---

## 1. Contenido y voz

**Voz.** Habla de «tú», cálida, directa y breve. Dice qué pasó y qué sigue.

| Bien | Mal |
| --- | --- |
| «Aportaste S/ 50. Gracias, Rosa.» | «Transacción confirmada.» |
| «Falta 1 aprobación para pagar el local.» | «Firma requerida.» |
| «Mira en qué se gastó cada sol.» | «Fondos depositados.» |

**Palabras de la casa:** bolsa, aporte, cuota, comité, pago, aprobar, comprobante, registro.

**Palabras que no se usan** (salvo en la página «Cómo se protege»): wallet, cripto, token, hash, USDC, contrato, firma, llave, blockchain. El respaldo técnico vive en una sola línea del pie («Registro verificable, no se puede modificar») y detrás del enlace «Ver comprobante público».

**Montos y fechas.** Siempre `S/ 1,800`, sin decimales si son `.00`. Fechas como «Hoy, 9:14 a. m.» o «12 de diciembre».

**Errores.** Con calma y diciendo qué hacer: «Revisa tu número: faltan 2 dígitos». Nunca «Dato inválido».

---

## 2. Marca

**Logo (opción B, la bolsa de monedas).** Una bolsa turquesa con una moneda amarilla que lleva una marca de verificación.

```svg
<svg viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Nuestra Bolsa">
  <path d="M32 22C16 26 8 38 10 48C12 58 22 61 32 61C42 61 52 58 54 48C56 38 48 26 32 22Z" fill="#0B7A73"/>
  <path d="M22 9Q32 3 42 9L40 17H24Z" fill="#0B7A73"/>
  <rect x="21" y="15" width="22" height="8" rx="4" fill="#07524D"/>
  <circle cx="32" cy="44" r="10" fill="#F5B83D"/>
  <path d="M27.5 44l3.3 3.3 6.2-6.8" fill="none" stroke="#5E3F00" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
</svg>
```

**Nombre.** No es un dibujo: se escribe como texto vivo en **Atkinson Hyperlegible Bold (700)**, en dos líneas, junto al símbolo.

- «Nuestra» en `ink` (`#0F2F2D`).
- «Bolsa» en `brand` (`#0B7A73`).

**Reglas.** Deja alrededor un margen igual a la mitad del ancho del símbolo. No uses el símbolo por debajo de 24 px. No cambies los colores ni agregues sombras.

---

## 3. Color

Solo tema claro. Un turquesa cálido (`brand`) lleva las acciones y la marca, `sun` es el acento amarillo para la moneda y los pendientes, y `clay` es el terracota de las alertas. El fondo es crema, nunca blanco puro ni gris frío.

| Token | Valor | Uso |
| --- | --- | --- |
| `surface` | `#FBF7F0` | Fondo de toda pantalla. Texto `ink` e `ink-muted` encima. |
| `surface-raised` | `#FFFFFF` | Tarjetas, campos y listas que se apoyan sobre `surface`. |
| `surface-tint` | `#E3F4F0` | Zonas que destacan suavemente: resumen del saldo, aviso de transparencia. |
| `surface-deep` | `#0F3B38` | Bloque oscuro de énfasis (portada, pie). Texto `surface` encima. |
| `ink` | `#0F2F2D` | Texto principal y títulos. También el color base de los íconos de línea. |
| `ink-muted` | `#46625F` | Texto secundario: fechas, ayudas, pies de monto. |
| `brand` | `#0B7A73` | Botón principal, enlaces, barra de progreso, estado correcto. Texto `on-brand` encima. |
| `brand-hover` | `#086660` | Botón principal al presionar. |
| `brand-deep` | `#07524D` | Texto de énfasis turquesa sobre `brand-soft` y `surface-tint`. |
| `brand-soft` | `#CDEEE8` | Fondo de etiquetas de estado correcto y parte llena de la barra de progreso. |
| `brand-bright` | `#2CC5B4` | Solo bloques decorativos (portada, ilustración). Nunca como texto. |
| `on-brand` | `#FFFFFF` | Texto e íconos sobre `brand` y `brand-hover`. |
| `sun` | `#F5B83D` | Acento cálido: la moneda de la marca y detalles de celebración. Texto `ink` encima. |
| `sun-soft` | `#FFF0C9` | Fondo de etiquetas de estado pendiente. |
| `sun-ink` | `#5E3F00` | Texto de estados pendientes sobre `sun-soft`, `surface` y `surface-raised`. |
| `clay` | `#C8472B` | Alertas: borde e ícono de un error o un atraso. Texto solo de 18 px o más. |
| `clay-soft` | `#FCE3DA` | Fondo de etiquetas y avisos de alerta. |
| `clay-ink` | `#7E2410` | Texto de alerta sobre `clay-soft`, `surface` y `surface-raised`. |
| `line` | `#E1E9E4` | Separadores y bordes decorativos de tarjetas. No usar para delimitar campos. |
| `border-strong` | `#6B8A86` | Borde de campos y botones secundarios. Cumple 3:1 sobre `surface` y `surface-raised`. |
| `focus` | `#0B7A73` | Anillo de foco de teclado. |

**Reglas de combinación**
- Sobre `brand-soft` usa `brand-deep` o `ink`, **nunca `brand`**: no alcanza el contraste (4,2:1).
- `brand-bright` y `sun` no se usan como color de texto.
- `clay` como texto solo a 18 px o más sobre `surface-raised`; para avisos pequeños usa `clay-ink`.

### Estados

Nunca solo por color: **siempre ícono y palabra**; el color solo refuerza.

| Estado | Color | Fondo | Texto | Ejemplo |
| --- | --- | --- | --- | --- |
| Correcto | `brand` | `brand-soft` | `brand-deep` | «Aportó», «Aprobado», «Pagado» |
| Pendiente | `sun` | `sun-soft` | `sun-ink` | «Falta 1 aprobación» |
| Alerta | `clay` | `clay-soft` | `clay-ink` | «Atrasado 7 días», «Rechazado» |
| Neutral | `ink-muted` | `surface` | `ink-muted` | «Sin movimientos» |

El correcto es turquesa y el error es terracota, para no depender de verde contra rojo. Una etiqueta por elemento.

---

## 4. Tipografía

Una sola familia: **Atkinson Hyperlegible**.

- **Títulos y montos:** Atkinson Hyperlegible Bold, 700 (`display`).
- **Todo lo demás:** Atkinson Hyperlegible Regular, 400, y Bold, 700 (`body`).

> **Nota:** el cero de Atkinson Hyperlegible lleva una raya (0 con barra). Es intencional, porque lo distingue de la letra O, y se mantiene en los montos.

| Estilo | Tamaño / interlínea | Peso | Uso |
| --- | --- | --- | --- |
| `display` | 44 / 48 px, tracking −0,5 px | 700 | Título de bienvenida y portada. Una vez por pantalla. |
| `title-1` | 32 / 38 px | 700 | Título de pantalla. |
| `title-2` | 24 / 30 px | 700 | Título de sección. |
| `amount` | 56 / 60 px | 700 | Saldo de la bolsa y monto de un pago. Siempre con `S/`. |
| `body-lg` | 20 / 30 px | 400 | Texto de lectura y tarjetas importantes. |
| `body` | 18 / 28 px | 400 | Texto base. No bajar de 18 px en lectura. |
| `label` | 16 / 24 px | 700 | Etiquetas de campos y de estados. |
| `button` | 20 / 24 px | 700 | Texto de botones. Verbo primero. |
| `caption` | 14 / 20 px | 400 | Fechas y notas de pie. Mínimo de la app; no para información clave. |

Color de texto por defecto: `ink`; secundario: `ink-muted`.

---

## 5. Forma, espacio y tamaños

**Espaciado**

| Token | Valor | Uso |
| --- | --- | --- |
| `space-1` | 4 px | Separación mínima entre ícono y texto pegado. |
| `space-2` | 8 px | Entre elementos de una misma fila. |
| `space-3` | 12 px | Relleno de etiquetas y filas compactas. |
| `space-4` | 16 px | Margen lateral de pantalla y relleno de tarjeta pequeña. |
| `space-5` | 20 px | Relleno de tarjeta estándar. |
| `space-6` | 24 px | Separación entre tarjetas y entre grupos. |
| `space-8` | 32 px | Separación entre secciones. |
| `space-12` | 48 px | Aire arriba de un titular de bienvenida. |

**Radios**

| Token | Valor | Uso |
| --- | --- | --- |
| `radius-sm` | 8 px | Etiquetas pequeñas y avatares cuadrados. |
| `radius-md` | 16 px | Botones, campos y filas. |
| `radius-lg` | 24 px | Tarjetas y hojas inferiores. |
| `radius-pill` | 999 px | Etiquetas de estado, barras de progreso, avatares redondos. |

**Sombra.** Una sola elevación: `shadow-card` = `0 1px 2px rgba(15,47,45,.08), 0 6px 20px rgba(15,47,45,.07)`. No apilar sombras.

**Tamaños**

| Token | Valor | Uso |
| --- | --- | --- |
| `tap-min` | 56 px | Alto mínimo de todo lo que se toca: botones, campos, filas con acción. |
| `icon-md` | 28 px | Ícono dentro de botones y filas (`lucide-react`, `strokeWidth={2}`). |
| `icon-lg` | 40 px | Ícono ilustrativo en tarjetas de aviso. |
| `screen-max` | 480 px | Ancho máximo del contenido; en escritorio se centra. |

**Íconos (`lucide-react`).** Trazo de 2 px, color `ink` por defecto. Acompañan una palabra, no la reemplazan. Un ícono solo, sin texto, necesita `aria-label`.

**Foco.** Contorno de 3 px sólido en `focus`, separado 2 px del elemento por un hueco del color de la página. Visible siempre.

---

## 6. Componentes

Una pantalla tiene **un solo botón principal** y, arriba, el `BalanceCard`.

### Button
Principal (turquesa lleno, una vez por pantalla), secundario (borde `border-strong` y fondo blanco) y discreto (solo texto subrayado, para «ver más»).
- Texto con verbo primero y en lenguaje de comité: «Aportar mi cuota», «Aprobar pago», «Compartir enlace». Nunca «Confirmar transacción» ni «Firmar».
- En móvil ocupa todo el ancho y mide al menos `tap-min` de alto.
- Si una acción todavía no se puede hacer, déjala deshabilitada y di al lado por qué; no la ocultes.
- Nunca dos botones principales juntos.

### StatusBadge
Etiqueta corta que dice en qué punto está algo: correcto, pendiente, alerta o neutral. Lleva una o dos palabras («Aportó», «Falta 1 aprobación», «Atrasado 7 días») y su ícono. Una etiqueta por elemento.

### Field
Campo de texto grande con la etiqueta siempre visible arriba, borde `border-strong` y ayuda o error debajo.
- El `placeholder` es solo un ejemplo y nunca reemplaza a la etiqueta.
- Un dato por campo. Usa `inputMode`: `decimal` para montos, `tel` para celulares.
- Prefijo opcional como `S/`.
- El error dice qué corregir, sin culpar: «Revisa tu número: faltan 2 dígitos».

### BalanceCard
Responde lo primero que pregunta cualquier padre: ¿cuánta plata hay y cuánto falta? Saldo en `amount`, barra de avance, meta («Meta: S/ 6,000») y una nota («28 de 32 familias aportaron»).
- Va siempre arriba de la pantalla principal y se ve igual para todos y en el enlace público.
- Es la única tarjeta con fondo `surface-tint`.
- Monto siempre con `S/` y coma de miles.

### ContributionRow
Fila de la lista de aportes: iniciales en círculo `brand-soft`, nombre, cuándo, monto y estado (correcto o pendiente).
- Sin fotos de personas, y menos de menores de edad.
- Lo pendiente va primero, para saber a quién avisar.
- En el enlace público solo nombre y estado; el monto individual queda a elección del comité.

### ApprovalCard
La pieza central: un pago propuesto que todavía no sale. Muestra monto, a quién se paga, por qué, quién ya aprobó, quién falta y el botón de aprobar.
- Datos: título, monto, proveedor, motivo, lista de responsables con su estado, cuántas aprobaciones hacen falta y cuántos responsables hay.
- El pago siempre va a un **proveedor con nombre**, nunca a una persona del comité.
- Quien ya aprobó lo dice con la palabra «aprobó»; quien falta, con «aún no responde». Nunca solo por color.
- Al alcanzar las aprobaciones necesarias, el botón desaparece y la etiqueta pasa a «Aprobado».
- Un único botón principal: «Aprobar pago».
- El pie con un candado se mantiene en cada pago: es la promesa de la marca (ningún pago sale sin que lo aprueben varios).

### ReceiptLink
Enlace al comprobante público de un movimiento. Es el único lugar que habla del registro que hay detrás, en una línea y con palabras simples: «comprobante» y «registro», nunca los nombres de la tecnología.
- Va debajo de cada pago aprobado y al final de la pantalla de transparencia.
- Su ícono significa «esto está respaldado», no «seguridad bancaria».

---

## 7. Accesibilidad

- Cuerpo de 18 px o más; solo fechas y notas usan 14 px.
- Todo lo que se toca mide al menos 56 px de alto.
- Contraste: texto sobre `surface`, `surface-raised` y `surface-tint` con `ink`, `ink-muted` o los colores `*-ink`.
- Estado siempre con ícono y palabra, nunca solo con color.
- Foco de teclado visible en todo.
- Una columna, ancho máximo de 480 px, con respiro de `space-4` a `space-6`.

---

## 8. Implementación

### Variables CSS

```css
:root {
  /* color */
  --surface: #fbf7f0;
  --surface-raised: #ffffff;
  --surface-tint: #e3f4f0;
  --surface-deep: #0f3b38;
  --ink: #0f2f2d;
  --ink-muted: #46625f;
  --brand: #0b7a73;
  --brand-hover: #086660;
  --brand-deep: #07524d;
  --brand-soft: #cdeee8;
  --brand-bright: #2cc5b4;
  --on-brand: #ffffff;
  --sun: #f5b83d;
  --sun-soft: #fff0c9;
  --sun-ink: #5e3f00;
  --clay: #c8472b;
  --clay-soft: #fce3da;
  --clay-ink: #7e2410;
  --line: #e1e9e4;
  --border-strong: #6b8a86;
  --focus: #0b7a73;

  /* tipografía */
  --font-display: "Atkinson Hyperlegible", "Segoe UI", system-ui, sans-serif;
  --font-body: "Atkinson Hyperlegible", "Segoe UI", system-ui, sans-serif;

  /* espaciado */
  --space-1: 4px;  --space-2: 8px;  --space-3: 12px; --space-4: 16px;
  --space-5: 20px; --space-6: 24px; --space-8: 32px; --space-12: 48px;

  /* radios */
  --radius-sm: 8px; --radius-md: 16px; --radius-lg: 24px; --radius-pill: 999px;

  /* sombra y tamaños */
  --shadow-card: 0 1px 2px rgba(15, 47, 45, 0.08), 0 6px 20px rgba(15, 47, 45, 0.07);
  --tap-min: 56px;
  --icon-md: 28px;
  --icon-lg: 40px;
  --screen-max: 480px;
}

:focus-visible {
  outline: 3px solid var(--focus);
  outline-offset: 2px;
}
```

### Fuentes en Next.js

```ts
// app/layout.tsx
import { Atkinson_Hyperlegible } from "next/font/google";

// Una sola familia: 400 para texto, 700 para títulos y montos.
const body = Atkinson_Hyperlegible({ subsets: ["latin"], weight: ["400", "700"], variable: "--font-body" });
```

Aplica `className={body.variable}` en `<html>` y usa `font-family: var(--font-body)` en `body`. Si usas Tailwind o shadcn, mapea estas variables en el tema (colores y radios) para que los componentes las tomen.

### Íconos

```tsx
import { Check } from "lucide-react";

<Check size={28} strokeWidth={2} aria-hidden="true" />
```
