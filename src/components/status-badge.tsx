import { Badge } from "./ui";
import { DEAL_STATUS_LABELS, type DealStatus } from "@/lib/enums";
import {
  DEAL_FLAG_LABELS,
  DEAL_FLAG_STYLES,
  type DealFlag,
} from "@/lib/deal-flags";

/**
 * Deal status vs. deal flag are different things and are shown side by side:
 * status is where the deal is in its lifecycle, the flag is how late it is.
 */

const STATUS_STYLES: Record<DealStatus, string> = {
  DISPATCHED: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300",
  SETTLED: "bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300",
  CLOSED: "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300",
};

export function StatusBadge({ status }: { status: DealStatus }) {
  return (
    <Badge className={STATUS_STYLES[status]}>{DEAL_STATUS_LABELS[status]}</Badge>
  );
}

export function FlagBadge({ flag }: { flag: DealFlag }) {
  if (flag === "NONE") return null;
  return <Badge className={DEAL_FLAG_STYLES[flag]}>{DEAL_FLAG_LABELS[flag]}</Badge>;
}
