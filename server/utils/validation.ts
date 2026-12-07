// Shared input validation helpers for server API routes.
import { createError } from "h3";

// Parse a strict positive integer route param (rejects floats, negative numbers,
// scientific notation like "1e5", and unsafe integers).
export function parsePositiveInt(raw: string | undefined, label = "id"): number {
  if (!raw || !/^\d+$/.test(raw)) {
    throw createError({ statusCode: 400, statusMessage: `${label} tidak valid` });
  }
  const n = Number(raw);
  if (!Number.isSafeInteger(n) || n <= 0) {
    throw createError({ statusCode: 400, statusMessage: `${label} tidak valid` });
  }
  return n;
}
