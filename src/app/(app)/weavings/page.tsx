import Link from "next/link";
import type { Metadata } from "next";
import { weavingsWithSummary } from "@/lib/queries";
import { formatMoney } from "@/lib/money";
import {
  Card,
  EmptyState,
  LinkButton,
  PageHeader,
} from "@/components/ui";
import { Balance, BalanceLegend, Meters } from "@/components/money-display";

export const metadata: Metadata = { title: "Weavings" };

/**
 * Card grid, as the client asked for: pick a weaving, then work inside it.
 * Each card carries the two numbers that decide whether it needs attention —
 * meters on hand and the money balance.
 */
export default async function WeavingsPage() {
  const weavings = await weavingsWithSummary();

  return (
    <>
      <PageHeader
        title="Weavings"
        subtitle="Select a weaving to record lots and dispatches"
        actions={
          <LinkButton href="/weavings/new" variant="primary">
            Add weaving
          </LinkButton>
        }
      />

      {weavings.length === 0 ? (
        <Card>
          <EmptyState
            title="No weavings yet"
            message="Add your first weaving unit to start recording production lots."
            action={
              <LinkButton href="/weavings/new" variant="primary">
                Add weaving
              </LinkButton>
            }
          />
        </Card>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
            {weavings.map((weaving) => (
              <Link
                key={weaving.id}
                href={`/weavings/${weaving.id}`}
                className="rounded-lg border border-edge bg-panel p-4 shadow-sm
                           transition-colors hover:border-accent hover:bg-panel-raised"
              >
                <div className="flex items-start justify-between gap-2">
                  <h2 className="truncate font-semibold text-ink">
                    {weaving.name}
                  </h2>
                  {weaving.openDealCount > 0 ? (
                    <span className="shrink-0 rounded bg-accent-soft px-1.5 py-0.5 text-[11px] font-medium text-accent">
                      {weaving.openDealCount} open
                    </span>
                  ) : null}
                </div>

                {weaving.contact ? (
                  <p className="mt-0.5 truncate text-xs text-ink-muted">
                    {weaving.contact}
                  </p>
                ) : null}

                <dl className="mt-3 space-y-1.5 text-sm">
                  <div className="flex items-baseline justify-between gap-2">
                    <dt className="text-xs text-ink-muted">Meters on hand</dt>
                    <dd>
                      <Meters meters={weaving.meterStock} />
                    </dd>
                  </div>
                  <div className="flex items-baseline justify-between gap-2">
                    <dt className="text-xs text-ink-muted">Balance</dt>
                    <dd>
                      <Balance paisa={weaving.balancePaisa} />
                    </dd>
                  </div>
                  <div className="flex items-baseline justify-between gap-2">
                    <dt className="text-xs text-ink-muted">Rate / meter</dt>
                    <dd className="tnum font-mono text-ink-muted">
                      {formatMoney(weaving.ratePerMeterPaisa)}
                    </dd>
                  </div>
                </dl>

                <p className="mt-3 border-t border-edge pt-2 text-xs text-ink-faint">
                  {weaving.lotCount} lot{weaving.lotCount === 1 ? "" : "s"}
                </p>
              </Link>
            ))}
          </div>

          <BalanceLegend className="mt-4" />
        </>
      )}
    </>
  );
}
