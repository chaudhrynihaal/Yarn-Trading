"use client";

import { Button } from "./ui";

/**
 * PDFs are produced through the browser's own print dialogue ("Save as PDF")
 * rather than a PDF library. The print stylesheet in globals.css already
 * renders every page as plain black-on-white with the navigation stripped, so
 * this needs no server round-trip and always matches what is on screen.
 */
export function PrintButton({
  label = "Print / PDF",
}: {
  label?: string;
}) {
  return (
    <Button type="button" onClick={() => window.print()}>
      {label}
    </Button>
  );
}
