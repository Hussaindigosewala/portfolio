import fs from "node:fs";
import path from "node:path";
import {
  SOCIAL_SUBCATEGORIES,
  type MediaType,
  type PortfolioCategory,
  type PortfolioItem,
  type SocialSubcategory,
} from "@/lib/portfolio-shared";

const PORTFOLIO_ROOT = path.join(process.cwd(), "public", "assets", "portfolio");

const IMAGE_EXT = new Set([".jpg", ".jpeg", ".png", ".gif", ".webp"]);
const VIDEO_EXT = new Set([".mp4", ".webm"]);

const CATEGORY_META: Record<
  string,
  { title: string; blurb: string; hasTop: boolean; hasSubcategories: boolean }
> = {
  "social-media": {
    title: "Social Media Creatives",
    blurb: "Scroll-stopping posts, tailored per niche.",
    hasTop: true,
    hasSubcategories: false,
  },
  "landing-creatives": {
    title: "Website Sale and BAU Days Creatives",
    blurb: "Hero banners, sale campaigns, and print collateral.",
    hasTop: false,
    hasSubcategories: false,
  },
  "motion-design": {
    title: "Motion Design",
    blurb: "Looping animations, promos, and campaign GIFs.",
    hasTop: false,
    hasSubcategories: false,
  },
  "nft-artworks": {
    title: "2D NFT Artworks",
    blurb: "Surreal 2D manipulations and collectible art.",
    hasTop: true,
    hasSubcategories: false,
  },
};

const CATEGORY_ORDER = ["social-media", "landing-creatives", "motion-design", "nft-artworks"];

function isHashy(slug: string): boolean {
  const core = slug.replace(/-/g, "");
  if (core.length >= 20 && /^[0-9a-f]+$/.test(core)) return true;
  if (/^\d+$/.test(core)) return true;
  return false;
}

function titleFromFilename(filename: string, fallback: string): string {
  const slug = filename.replace(/\.[^.]+$/, "").replace(HOME_PREFIX, "");
  if (isHashy(slug)) return fallback;
  const words = slug.split("-").filter((w) => w && !/^[0-9a-f]{6,}$/.test(w));
  if (words.length === 0) return fallback;
  return words
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ")
    .slice(0, 60);
}


/**
 * Reads an image's natural width/height straight from the file header
 * (PNG, GIF, JPEG, WebP) — no extra dependency needed. Returns null when the
 * format isn't recognised; the UI then falls back to a default ratio.
 */
function readImageSize(file: string): { width: number; height: number } | null {
  try {
    const fd = fs.openSync(file, "r");
    const head = Buffer.alloc(64 * 1024);
    const bytes = fs.readSync(fd, head, 0, head.length, 0);
    fs.closeSync(fd);
    const b = head.subarray(0, bytes);

    // PNG
    if (b.length > 24 && b.readUInt32BE(0) === 0x89504e47) {
      return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) };
    }
    // GIF
    if (b.length > 10 && b.toString("ascii", 0, 3) === "GIF") {
      return { width: b.readUInt16LE(6), height: b.readUInt16LE(8) };
    }
    // WebP
    if (b.length > 30 && b.toString("ascii", 0, 4) === "RIFF" && b.toString("ascii", 8, 12) === "WEBP") {
      const kind = b.toString("ascii", 12, 16);
      if (kind === "VP8X") {
        return { width: 1 + b.readUIntLE(24, 3), height: 1 + b.readUIntLE(27, 3) };
      }
      if (kind === "VP8 ") {
        return { width: b.readUInt16LE(26) & 0x3fff, height: b.readUInt16LE(28) & 0x3fff };
      }
      if (kind === "VP8L") {
        const bits = b.readUInt32LE(21);
        return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 };
      }
    }
    // JPEG — walk the segments until a Start-Of-Frame marker
    if (b.length > 4 && b[0] === 0xff && b[1] === 0xd8) {
      let i = 2;
      while (i + 9 < b.length) {
        if (b[i] !== 0xff) {
          i += 1;
          continue;
        }
        const marker = b[i + 1];
        if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
          return { height: b.readUInt16BE(i + 5), width: b.readUInt16BE(i + 7) };
        }
        i += 2 + b.readUInt16BE(i + 2);
      }
    }
  } catch {
    /* fall through */
  }
  return null;
}

/**
 * Home-page "featured" creatives live in <category>/display/ and are shown in
 * the order of their `home-NN-` prefix (home-01-…, home-02-…). Any older,
 * un-prefixed files in that folder are ignored on the home page.
 */
const HOME_PREFIX = /^home-\d{2}-/i;

function listFiles(dir: string, naturalOrder = false): string[] {
  if (!fs.existsSync(dir)) return [];
  const files = fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => entry.name)
    .filter((name) => {
      const ext = path.extname(name).toLowerCase();
      return IMAGE_EXT.has(ext) || VIDEO_EXT.has(ext);
    });

  if (naturalOrder) {
    const stem = (name: string) => name.replace(/\.[^.]+$/, "");
    return files.sort((a, b) =>
      stem(a).localeCompare(stem(b), undefined, { numeric: true, sensitivity: "base" }),
    );
  }
  return files.sort();
}

function buildItem(
  categorySlug: string,
  folderRel: string,
  filename: string,
  index: number,
  subcategory: SocialSubcategory | null,
): PortfolioItem {
  const ext = path.extname(filename).toLowerCase();
  const mediaType: MediaType = VIDEO_EXT.has(ext) ? "video" : "image";
  const src = `/assets/portfolio/${categorySlug}/${folderRel ? `${folderRel}/` : ""}${filename}`;
  const fallbackTitle = `${CATEGORY_META[categorySlug]?.title ?? categorySlug} ${String(index + 1).padStart(2, "0")}`;
  const size =
    mediaType === "image"
      ? readImageSize(path.join(PORTFOLIO_ROOT, categorySlug, folderRel, filename))
      : null;
  return {
    id: `${categorySlug}-${folderRel || "main"}-${index}`,
    title: titleFromFilename(filename, fallbackTitle),
    category: categorySlug,
    subcategory,
    mediaType,
    mediaSrc: src,
    thumbnailSrc: mediaType === "video" ? null : src,
    isPlaceholder: false,
    width: size?.width ?? null,
    height: size?.height ?? null,
  };
}

function scanCategory(slug: string): PortfolioCategory {
  const meta = CATEGORY_META[slug];
  const baseDir = path.join(PORTFOLIO_ROOT, slug);

  const allDisplayFiles = listFiles(path.join(baseDir, "display"), true);
  // Prefer the ordered `home-NN-` files; fall back to everything if none exist.
  const prefixed = allDisplayFiles.filter((f) => HOME_PREFIX.test(f));
  const displayFiles = prefixed.length > 0 ? prefixed : allDisplayFiles;
  const topFiles = meta.hasTop
    ? listFiles(path.join(baseDir, "top"), slug === "social-media")
    : [];
  const looseFiles = listFiles(baseDir);

  const featured = displayFiles.map((f, i) => buildItem(slug, "display", f, i, null));

  const orderedGalleryFiles: { folderRel: string; filename: string }[] = [
    ...topFiles.map((f) => ({ folderRel: "top", filename: f })),
    ...looseFiles.map((f) => ({ folderRel: "", filename: f })),
  ];

  const items = orderedGalleryFiles.map((entry, i) => {
    const subcategory = meta.hasSubcategories
      ? SOCIAL_SUBCATEGORIES[i % SOCIAL_SUBCATEGORIES.length]
      : null;
    return buildItem(slug, entry.folderRel, entry.filename, i, subcategory);
  });

  return {
    slug,
    title: meta.title,
    blurb: meta.blurb,
    subcategories: meta.hasSubcategories ? SOCIAL_SUBCATEGORIES : null,
    items,
    featured,
    total: items.length,
  };
}

export function getCategories(): PortfolioCategory[] {
  return CATEGORY_ORDER.map(scanCategory);
}

export function getCategoryBySlug(slug: string): PortfolioCategory | undefined {
  if (!CATEGORY_META[slug]) return undefined;
  return scanCategory(slug);
}

export function getCategorySlugs(): string[] {
  return CATEGORY_ORDER;
}