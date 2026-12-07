// Shared WCAG contrast and color utilities for category tags, filter chips,
// and section headers across public & admin pages.

function expandHex(raw: string): string | null {
  const cleaned = raw.trim().replace(/^#/, "");
  if (/^[0-9a-fA-F]{3}$/.test(cleaned)) {
    return cleaned
      .split("")
      .map((c) => c + c)
      .join("");
  }
  if (/^[0-9a-fA-F]{6}$/.test(cleaned)) {
    return cleaned;
  }
  return null;
}

export function hexLuminance(hex: string): number {
  const full = expandHex(hex);
  if (!full) return 1;
  const r = parseInt(full.slice(0, 2), 16) / 255;
  const g = parseInt(full.slice(2, 4), 16) / 255;
  const b = parseInt(full.slice(4, 6), 16) / 255;
  const toLinear = (c: number) =>
    c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

export function contrastRatio(hexA: string, hexB: string): number {
  const l1 = hexLuminance(hexA);
  const l2 = hexLuminance(hexB);
  const hi = Math.max(l1, l2);
  const lo = Math.min(l1, l2);
  return (hi + 0.05) / (lo + 0.05);
}

/**
 * Pick a guaranteed WCAG AA readable foreground color (>= 4.5:1) over `bgHex`.
 * Prefers `preferredText` when it already passes AA; otherwise picks whichever
 * of white (#FFFFFF) or deep slate (#111827) yields higher contrast.
 */
export function pickReadableText(bgHex: string, preferredText?: string | null): string {
  if (preferredText && expandHex(preferredText) && contrastRatio(bgHex, preferredText) >= 4.5) {
    return preferredText;
  }
  const onWhite = contrastRatio(bgHex, "#FFFFFF");
  const onDark = contrastRatio(bgHex, "#111827");
  return onWhite >= onDark ? "#FFFFFF" : "#111827";
}

/**
 * Compute safe active chip colors from a category's palette. If the category's
 * background is too light to distinguish from an inactive white chip (e.g.
 * white #FFFFFF for Remaja), falls back to the primary Merdeka red chip.
 */
export function activeChipStyle(kat?: {
  colorBg?: string | null;
  colorText?: string | null;
  colorBorder?: string | null;
} | null): Record<string, string> {
  const rawBg = kat?.colorBg || "#E11D1D";
  const lum = hexLuminance(rawBg);
  // Very pale/white backgrounds would look identical to inactive white chips.
  if (lum > 0.88) {
    const fallbackBg =
      kat?.colorText && hexLuminance(kat.colorText) < 0.45 ? kat.colorText : "#E11D1D";
    return {
      background: fallbackBg,
      color: pickReadableText(fallbackBg),
      borderColor: fallbackBg,
    };
  }
  const text = pickReadableText(rawBg, kat?.colorText);
  const border =
    kat?.colorBorder && hexLuminance(kat.colorBorder) < 0.85 ? kat.colorBorder : rawBg;
  return {
    background: rawBg,
    color: text,
    borderColor: border,
  };
}

export function hexToRgba(hex: string, alpha: number): string {
  const full = expandHex(hex);
  if (!full) return `rgba(225, 29, 29, ${alpha})`;
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}
