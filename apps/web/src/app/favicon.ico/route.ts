import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

const FAVICON_CANDIDATES = [
  path.join(process.cwd(), "public", "branding", "nsr-favicon.ico"),
  path.join(process.cwd(), "apps", "web", "public", "branding", "nsr-favicon.ico"),
];

let cachedFaviconBytes: Uint8Array | null = null;

function loadFaviconBytes(): Uint8Array | null {
  if (cachedFaviconBytes) return cachedFaviconBytes;
  for (const candidate of FAVICON_CANDIDATES) {
    if (existsSync(/*turbopackIgnore: true*/ candidate)) {
      cachedFaviconBytes = new Uint8Array(readFileSync(/*turbopackIgnore: true*/ candidate));
      return cachedFaviconBytes;
    }
  }
  return null;
}

/**
 * Serves the official multi-resolution NSR emblem favicon (16x16, 32x32, 48x48)
 * derived non-destructively from the approved transparent standalone emblem.
 */
export function GET() {
  const bytes = loadFaviconBytes();
  if (!bytes) {
    return new Response(null, { status: 404 });
  }

  return new Response(Buffer.from(bytes), {
    status: 200,
    headers: {
      "Content-Type": "image/x-icon",
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });
}
