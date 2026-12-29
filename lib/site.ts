export const siteUrl = new URL(process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000");
export const siteTitle = "LendLoop — Neighborhood Tool Library";
export const siteDescription =
  "Borrow tools from your neighbors and lend what you don't need. LendLoop is a neighborhood tool library where owners decide who borrows their tools.";

export function absoluteUrl(path: string) {
  return new URL(path, siteUrl).toString();
}
