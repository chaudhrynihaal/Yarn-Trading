import Link from "next/link";
import clsx from "clsx";
import { RANGE_PRESETS, type DateRange } from "@/lib/range";
import { Button, Input } from "./ui";

/**
 * Period selector for the books and reports.
 *
 * A plain GET form rather than client state, so a filtered report is just a URL
 * — which means it can be bookmarked, shared, and printed straight from the
 * address bar.
 */
export function DateRangeFilter({
  basePath,
  range,
  extra,
}: {
  basePath: string;
  range: DateRange;
  /** Query params to preserve across filter changes, e.g. the selected account. */
  extra?: Record<string, string | undefined>;
}) {
  const keep = Object.entries(extra ?? {}).filter(([, v]) => v) as [string, string][];

  const presetHref = (preset: string) => {
    const search = new URLSearchParams(keep);
    if (preset !== "all") search.set("preset", preset);
    const query = search.toString();
    return query ? `${basePath}?${query}` : basePath;
  };

  return (
    <div className="no-print mb-3 flex flex-wrap items-end gap-3">
      <div className="flex flex-wrap gap-1.5">
        {RANGE_PRESETS.map((preset) => (
          <Link
            key={preset.value}
            href={presetHref(preset.value)}
            className={clsx(
              "rounded-md px-2.5 py-1 text-xs font-medium transition-colors",
              range.preset === preset.value
                ? "bg-accent text-accent-ink"
                : "border border-edge-strong text-ink-muted hover:bg-panel-raised hover:text-ink",
            )}
          >
            {preset.label}
          </Link>
        ))}
      </div>

      <form action={basePath} method="get" className="flex items-end gap-2">
        {keep.map(([key, value]) => (
          <input key={key} type="hidden" name={key} value={value} />
        ))}
        <label className="text-xs text-ink-muted">
          From
          <Input type="date" name="from" className="mt-0.5 w-36" />
        </label>
        <label className="text-xs text-ink-muted">
          To
          <Input type="date" name="to" className="mt-0.5 w-36" />
        </label>
        <Button type="submit">Apply</Button>
      </form>
    </div>
  );
}
