/** Wikimedia rejects direct thumbnail requests outside its standard width steps. */
export const WIKIMEDIA_WIDTHS = [20, 40, 60, 120, 250, 330, 500, 960, 1280, 1920, 3840] as const;

const HOST = "https://upload.wikimedia.org";
const RASTER = /\.(jpe?g|png|webp)$/i;

// Known starter-catalog dimensions prevent requesting upscaled, heavier renditions.
const KNOWN_ORIGINAL_WIDTHS: Record<string, number> = {
  "3/31/Construction_laser.jpg": 600,
  "7/76/Karcher_pressure_washer_K_MINI.webp": 1000,
  "3/33/Kreuzlinienlaser_mit_Selbstnivellierung.jpg": 1080,
  "5/56/Cordless_electric_hedge_trimmer_2.jpg": 1280,
  "3/3e/Folding_ladder_1.webp": 1292,
  "d/df/Accuboorschroefmachine.jpg": 1516,
  "5/59/Tile_saw.jpg": 1721,
};

export function standardWikimediaWidth(width: number): number {
  const requested = Number.isFinite(width) && width > 0 ? width : 960;
  return WIKIMEDIA_WIDTHS.find((w) => w >= requested) ?? 3840;
}

function commonsParts(raw: string): string[] | null {
  if (!raw || !raw.startsWith(HOST + "/")) return null;
  try {
    const u = new URL(raw);
    if (u.protocol !== "https:" || u.hostname !== "upload.wikimedia.org" || u.username || u.password || u.port) return null;
    if (u.search || u.hash) return null;
    const p = u.pathname.split("/");
    if (p[0] !== "" || p[1] !== "wikipedia" || p[2] !== "commons") return null;
    return p.slice(3);
  } catch {
    return null;
  }
}

function parseImage(raw: string): { base: string; file: string } | null {
  const p = commonsParts(raw);
  if (!p) return null;
  const base = p[0] === "thumb" && p.length === 5 ? p.slice(1, 4) : p.length === 3 ? p : null;
  if (!base) return null;
  if (!/^[0-9a-f]$/.test(base[0]) || !/^[0-9a-f]{2}$/.test(base[1]) || base[1][0] !== base[0]) return null;
  const file = base[2];
  if (!RASTER.test(file)) return null;
  if (p[0] === "thumb") {
    const m = /^(\d+)px-(.+)$/.exec(p[4]);
    if (!m || m[2] !== file) return null;
  }
  return { base: base.join("/"), file };
}

export function wikimediaThumbnail(raw: string, width: number): string {
  const parsed = parseImage(raw);
  if (!parsed) return raw;
  const w = standardWikimediaWidth(width);
  const originalWidth = KNOWN_ORIGINAL_WIDTHS[parsed.base];
  let actual = w;
  if (originalWidth && w >= originalWidth) {
    // Use the largest standard rendition smaller than the original file.
    actual = [...WIKIMEDIA_WIDTHS].reverse().find((step) => step < originalWidth) ?? 250;
  }
  return `${HOST}/wikipedia/commons/thumb/${parsed.base}/${actual}px-${parsed.file}`;
}

export type ResponsiveImage = { src: string; srcSet?: string; sizes?: string };

export const CARD_IMAGE_SIZES = "(max-width: 639px) calc(100vw - 2rem), (max-width: 1023px) 50vw, (max-width: 1440px) 33vw, 440px";
export const DETAIL_IMAGE_SIZES = "(max-width: 767px) calc(100vw - 2.5rem), 480px";
export const FULLSCREEN_IMAGE_SIZES = "(max-width: 767px) 100vw, 1440px";
export const THUMB_IMAGE_SIZES = "80px";

export function responsiveImage(
  raw: string,
  options: { width?: number; widths?: readonly number[]; sizes?: string } = {},
): ResponsiveImage {
  const parsed = parseImage(raw);
  if (!parsed) return { src: raw };
  const widths = options.widths ?? [480, 900, 1600];
  const seen = new Set<string>();
  const candidates: string[] = [];
  for (const width of widths) {
    const src = wikimediaThumbnail(raw, width);
    if (seen.has(src)) continue;
    seen.add(src);
    const match = /\/(\d+)px-[^/]+$/.exec(src);
    if (match) candidates.push(`${src} ${match[1]}w`);
  }
  return {
    src: wikimediaThumbnail(raw, options.width ?? 900),
    ...(candidates.length ? { srcSet: candidates.join(", "), sizes: options.sizes ?? DETAIL_IMAGE_SIZES } : {}),
  };
}

function parseVideo(raw: string): { base: string; file: string } | null {
  const p = commonsParts(raw);
  if (!p) return null;
  let base: string[] | null = null;
  if (p.length === 3) base = p;
  else if (p[0] === "transcoded" && p.length === 5) {
    base = p.slice(1, 4);
    if (!p[4].startsWith(base[2] + ".")) return null;
  }
  if (!base || !/^[0-9a-f]$/.test(base[0]) || !/^[0-9a-f]{2}$/.test(base[1])) return null;
  if (!/\.(webm|mp4)$/i.test(base[2])) return null;
  return { base: base.join("/"), file: base[2] };
}

export function videoPoster(raw: string, width = 500): string | undefined {
  const p = parseVideo(raw);
  if (!p) return undefined;
  return `${HOST}/wikipedia/commons/thumb/${p.base}/${standardWikimediaWidth(width)}px-${p.file}.jpg`;
}

/** Wikimedia's existing transcodes are much smaller than the original clips. */
const TRANSCODED_VIDEOS = new Set([
  "4/47/K%C3%A4rcher_K3.550_pressure_washing_using_a_Dirtblaster_wand_attachment.webm",
  "b/b0/Elektrische_Plattenschneidemaschine_mit_Steingut.webm",
]);

export function optimizedVideo(raw: string): string {
  const p = parseVideo(raw);
  if (!p || !TRANSCODED_VIDEOS.has(p.base)) return raw;
  return `${HOST}/wikipedia/commons/transcoded/${p.base}/${p.file}.480p.vp9.webm`;
}
