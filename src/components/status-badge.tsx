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

/*
  Theme tokens rather than raw palette classes, so these follow the design
  system in both light and dark and flatten correctly when printed.
    DISPATCHED  in progress, money still out    -> warning
    SETTLED     figures agreed, partially paid  -> info (the palette's
                "partial" colour)
    CLOSED      fully paid and billed           -> positive
*/
const STATUS_STYLES: Record<DealStatus, string> = {
  DISPATCHED: "bg-warning-soft text-warning",
  SETTLED: "bg-info-soft text-info",
  CLOSED: "bg-positive-soft text-positive",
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
