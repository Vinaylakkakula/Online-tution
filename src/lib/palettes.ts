/** Colour themes a visitor can pick. The colours themselves are in components/site/palettes.css.
    "chocolate" is the original look: it has no data-color attribute and follows the admin's own button and highlight colours. */
export const PALETTES = [
  { id: "chocolate", label: "Chocolate", swatch: "#5b3418" },
  { id: "blue", label: "Blue", swatch: "#1d5fb4" },
  { id: "navy", label: "Navy", swatch: "#1f3a6b" },
  { id: "sky", label: "Sky", swatch: "#0b7093" },
  { id: "teal", label: "Teal", swatch: "#0f6f69" },
  { id: "green", label: "Green", swatch: "#26703c" },
  { id: "indigo", label: "Indigo", swatch: "#4a4cb8" },
  { id: "purple", label: "Purple", swatch: "#77409f" },
  { id: "pink", label: "Pink", swatch: "#a93271" },
  { id: "red", label: "Red", swatch: "#ab2f33" },
  { id: "orange", label: "Orange", swatch: "#b04a12" },
  { id: "graphite", label: "Graphite", swatch: "#3d4654" },
] as const;

export type PaletteId = (typeof PALETTES)[number]["id"];
export type ThemeMode = "system" | "light" | "dark";

export const isPalette = (v: unknown): v is PaletteId => PALETTES.some((p) => p.id === v);
export const isMode = (v: unknown): v is ThemeMode => v === "system" || v === "light" || v === "dark";

/** Runs in <head> before the first paint, so the page never flashes the wrong theme. */
export function themeScript(mode: ThemeMode, palette: PaletteId) {
  const ids = JSON.stringify(PALETTES.map((p) => p.id));
  return `(function(){var d=document.documentElement,t,c;try{t=localStorage.getItem("theme");c=localStorage.getItem("theme-color")}catch(e){}
if(["system","light","dark"].indexOf(t)<0)t="${mode}";if(${ids}.indexOf(c)<0)c="${palette}";
d.dataset.mode=t;d.dataset.theme=t==="system"?(matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light"):t;
if(c!=="chocolate")d.dataset.color=c})()`;
}
