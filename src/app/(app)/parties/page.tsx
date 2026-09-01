import Link from "next/link";
import type { Metadata } from "next";
import { activePartyIds, partiesWithBalances } from "@/lib/queries";
import { db } from "@/lib/db";
import {
  Card,
  EmptyState,
  LinkButton,
  PageHeader,
} from "@/components/ui";
import { Balance, BalanceLegend } from "@/components/money-display";
import { PartyForm } from "@/components/forms/party-form";

export const metadata: Metadata = { title: "Parties" };

/**
 * Defaults to ACTIVE only — the client asked for a page that shows just the
 * parties currently being dealt with. "All" is one click away.
 */
export default async function PartiesPage({
  searchParams,
}: PageProps<"/parties">) {
  const params = await searchParams;
  const showAll = params.show === "all";

  const [parties, active, openDeals] = await Promise.all([
    partiesWithBalances(),
    activePartyIds(),
    db.deal.groupBy({
      by: ["partyId"],
      where: { deletedAt: null, status: { not: "CLOSED" } },
      _count: { _all: true },
    }),
  ]);

  const openCount = new Map(openDeals.map((d) => [d.partyId, d._count._all]));
  const visible = showAll ? parties : parties.filter((p) => active.has(p.id));

  return (
    <>
      <PageHeader
        title={showAll ? "All parties" : "Active parties"}
        subtitle={
          showAll
            ? `${parties.length} parties on record`
            : `${visible.length} of ${parties.length} parties currently active`
        }
        actions={
          <LinkButton href={showAll ? "/parties" : "/parties?show=all"}>
            {showAll ? "Show active only" : "Show all"}
          </LinkButton>
        }
      />

      {/*
        Inline rather than a separate page. Parties are usually created in the
        middle of recording a dispatch — the dispatch form can create one
        itself — so this is only for adding one ahead of time.
        <details> keeps it collapsed without needing client state.
      */}
      <details className="no-print mb-4 rounded-lg border border-edge bg-panel">
        <summary className="cursor-pointer px-4 py-2.5 text-sm font-medium text-accent">
          + Add a party
        </summary>
        <div className="border-t border-edge p-4">
          <PartyForm />
        </div>
      </details>

      {visible.length === 0 ? (
        <Card>
          <EmptyState
            title={showAll ? "No parties yet" : "No active parties"}
            message={
              showAll
                ? "Add one above, or create it as you record a dispatch."
                : "A party counts as active when it has an open deal or a non-zero balance."
            }
            action={
              showAll ? (
                <LinkButton href="/deals/new" variant="primary">
                  New dispatch
                </LinkButton>
              ) : (
                <LinkButton href="/parties?show=all" variant="primary">
                  Show all parties
                </LinkButton>
              )
            }
          />
        </Card>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
            {visible.map((party) => (
              <Link
                key={party.id}
                href={`/parties/${party.id}`}
                className="rounded-lg border border-edge bg-panel p-4 shadow-sm
                           transition-colors hover:border-accent hover:bg-panel-raised"
              >
                <div className="flex items-start justify-between gap-2">
                  <h2 className="truncate font-semibold text-ink">{party.name}</h2>
                  {openCount.get(party.id) ? (
                    <span className="shrink-0 rounded bg-accent-soft px-1.5 py-0.5 text-[11px] font-medium text-accent">
                      {openCount.get(party.id)} open
                    </span>
                  ) : null}
                </div>

                {party.phone ? (
                  <p className="mt-0.5 truncate text-xs text-ink-muted">
                    {party.phone}
                  </p>
                ) : null}
                {party.address ? (
                  <p className="mt-0.5 line-clamp-2 text-xs text-ink-faint">
                    {party.address}
                  </p>
                ) : null}

                <div className="mt-3 flex items-baseline justify-between gap-2 border-t border-edge pt-2">
                  <span className="text-xs text-ink-muted">Balance</span>
                  <Balance paisa={party.balancePaisa} />
                </div>
              </Link>
            ))}
          </div>

          <BalanceLegend className="mt-4" />
        </>
      )}
    </>
  );
}
