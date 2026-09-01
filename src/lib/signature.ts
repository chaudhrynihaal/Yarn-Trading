import "server-only";

import { existsSync } from "node:fs";
import path from "node:path";

/**
 * Authorised signature for the Pakki Parchi.
 *
 * The image is a plain file in `public/`, not a database record — it changes
 * about never, and keeping it out of the database means backups and migrations
 * have nothing extra to carry.
 *
 * Presence is checked on the server rather than letting the browser request it,
 * so a missing file shows the plain signature line instead of a broken image.
 */

const BASENAME = "signature";
// Ordered by preference: SVG scales cleanly when printed, PNG keeps alpha.
const EXTENSIONS = ["svg", "png", "webp", "jpg", "jpeg"] as const;

export function signatureImageUrl(): string | null {
  for (const extension of EXTENSIONS) {
    const file = `${BASENAME}.${extension}`;
    if (existsSync(path.join(process.cwd(), "public", file))) {
      return `/${file}`;
    }
  }
  return null;
}
