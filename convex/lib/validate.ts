import { ConvexError } from "convex/values";

export function cleanText(value: string, field: string, min: number, max: number): string {
  const trimmed = value.replace(/\s+/g, " ").trim();
  if (trimmed.length < min) throw new ConvexError(`${field} needs at least ${min} characters.`);
  if (trimmed.length > max) throw new ConvexError(`${field} can be at most ${max} characters.`);
  return trimmed;
}

export function cleanOptionalText(value: string | undefined, field: string, max: number): string | undefined {
  if (value === undefined) return undefined;
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  if (trimmed.length > max) throw new ConvexError(`${field} can be at most ${max} characters.`);
  return trimmed;
}
