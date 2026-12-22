import clsx from "clsx";
import { BUTTON_BASE, BUTTON_VARIANTS } from "@/components/ui";

/**
 * Downloads exactly what's on screen: `href` is the same page's own filter
 * query string, pointed at its `/api/export/...` route, so the file only ever
 * contains the currently filtered records — never the whole table.
 *
 * A plain <a>, not next/link's <Link> — a download needs a real browser
 * navigation to get the `Content-Disposition: attachment` response, not a
 * client-side route transition.
 */
export function ExportCsvButton({ href }: { href: string }) {
  return (
    <a href={href} className={clsx(BUTTON_BASE, BUTTON_VARIANTS.secondary, "no-print")}>
      Download CSV
    </a>
  );
}
