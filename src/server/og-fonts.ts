import "server-only";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

/**
 * Brand fonts for share images (next/og can't use next/font): Manrope for headings, DM Sans for
 * text, as static WOFF files in assets/fonts (SIL Open Font License; licenses alongside).
 * Loaded once per server and traced into the deploy by next.config.ts.
 */
type OgFont = { name: string; data: Buffer; weight: 400 | 700 | 800; style: "normal" };

let fonts: Promise<OgFont[]> | undefined;

export function ogFonts(): Promise<OgFont[]> {
  const file = (name: string) => readFile(join(process.cwd(), "assets", "fonts", name));
  fonts ??= Promise.all([
    file("manrope-latin-800-normal.woff"),
    file("dm-sans-latin-400-normal.woff"),
    file("dm-sans-latin-700-normal.woff"),
  ]).then(([manrope, dmSans, dmSansBold]) => [
    { name: "Manrope", data: manrope!, weight: 800, style: "normal" },
    { name: "DM Sans", data: dmSans!, weight: 400, style: "normal" },
    { name: "DM Sans", data: dmSansBold!, weight: 700, style: "normal" },
  ]);
  return fonts;
}
