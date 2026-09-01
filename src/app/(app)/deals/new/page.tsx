import type { Metadata } from "next";
import { db } from "@/lib/db";
import { lotAvailableMeters } from "@/lib/production";
import { Card, EmptyState, LinkButton, PageHeader } from "@/components/ui";
import { DispatchForm, type LotOption } from "@/components/forms/dispatch-form";

export const metadata: Metadata = { title: "New dispatch" };

export default async function NewDealPage({ searchParams }: PageProps<"/deals/new">) {
  const params = await searchParams;
  const weavingParam = typeof params.weaving === "string" ? params.weaving : undefined;
  const partyParam = typeof params.party === "string" ? params.party : undefined;

  const [lots, parties] = await Promise.all([
    db.lot.findMany({
      where: { deletedAt: null, weaving: { deletedAt: null } },
      include: {
        weaving: { select: { id: true, name: true } },
        deals: { where: { deletedAt: null } },
      },
      orderBy: [{ weaving: { name: "asc" } }, { lotNo: "asc" }],
    }),
    db.party.findMany({
      where: { deletedAt: null },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
  ]);

  // Only lots with meters left are worth offering.
  const options: LotOption[] = lots
    .map((lot) => ({
      id: lot.id,
      lotNo: lot.lotNo,
      weavingId: lot.weaving.id,
      weavingName: lot.weaving.name,
      availableMeters: lotAvailableMeters({
        readyMeters: lot.readyMeters,
        dispatchedMeters: lot.deals.reduce((s, d) => s + d.dispatchMeters, 0),
        rejectedMeters: lot.deals.reduce((s, d) => s + d.rejectionMeters, 0),
      }),
    }))
    .filter((lot) => lot.availableMeters > 0);

  // Only missing stock blocks a dispatch — a party can be created inline on
  // the form itself, so an empty party list is not a reason to stop.
  const blocked = options.length === 0;

  return (
    <div className="max-w-3xl">
      <PageHeader
        title="New dispatch"
        subtitle="Send meters from a weaving lot to a party"
      />

      <Card className={blocked ? undefined : "p-4"}>
        {blocked ? (
          <EmptyState
            title="No lots with meters available"
            message="Every lot is fully dispatched. Add production to a lot first."
            action={
              <LinkButton href="/weavings" variant="primary">
                Go to weavings
              </LinkButton>
            }
          />
        ) : (
          <DispatchForm
            lots={options}
            parties={parties}
            defaultWeavingId={weavingParam}
            defaultPartyId={partyParam}
          />
        )}
      </Card>
    </div>
  );
}
