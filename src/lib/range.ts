import { endOfDay, startOfDay, startOfMonth, startOfYear, subMonths } from "date-fns";

/**
 * Date-range handling for the reports and books.
 *
 * Ranges come in through the query string so a filtered view is a plain URL —
 * shareable, bookmarkable, and printable without any client state.
 */

export type DateRange = {
  from?: Date;
  to?: Date;
  label: string;
  preset?: string;
};

export type RangeParams = { from?: string; to?: string; preset?: string };

/** A financial year running April to March, the common convention locally. */
function financialYearStart(now: Date): Date {
  const year = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
  return new Date(year, 3, 1);
}

export const RANGE_PRESETS = [
  { value: "all", label: "All time" },
  { value: "this-month", label: "This month" },
  { value: "last-3", label: "Last 3 months" },
  { value: "fy", label: "This financial year" },
  { value: "this-year", label: "This calendar year" },
] as const;

export function resolveRange(params: RangeParams, now = new Date()): DateRange {
  // Explicit dates always win over a preset.
  if (params.from || params.to) {
    const from = params.from ? startOfDay(new Date(`${params.from}T12:00:00`)) : undefined;
    const to = params.to ? endOfDay(new Date(`${params.to}T12:00:00`)) : undefined;

    if ((from && Number.isNaN(from.getTime())) || (to && Number.isNaN(to.getTime()))) {
      return { label: "All time", preset: "all" };
    }

    return {
      from,
      to,
      label: [
        from ? from.toLocaleDateString("en-GB") : "Start",
        to ? to.toLocaleDateString("en-GB") : "Today",
      ].join(" – "),
      preset: "custom",
    };
  }

  switch (params.preset) {
    case "this-month":
      return { from: startOfMonth(now), to: endOfDay(now), label: "This month", preset: "this-month" };
    case "last-3":
      return {
        from: startOfMonth(subMonths(now, 2)),
        to: endOfDay(now),
        label: "Last 3 months",
        preset: "last-3",
      };
    case "fy":
      return {
        from: financialYearStart(now),
        to: endOfDay(now),
        label: "This financial year",
        preset: "fy",
      };
    case "this-year":
      return { from: startOfYear(now), to: endOfDay(now), label: "This calendar year", preset: "this-year" };
    default:
      return { label: "All time", preset: "all" };
  }
}

/** Reads the range out of a Next.js searchParams object. */
export function rangeParamsFrom(
  params: Record<string, string | string[] | undefined>,
): RangeParams {
  const pick = (key: string) =>
    typeof params[key] === "string" ? (params[key] as string) : undefined;
  return { from: pick("from"), to: pick("to"), preset: pick("preset") };
}
