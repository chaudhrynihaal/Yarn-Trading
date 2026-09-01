import { notFound, redirect } from "next/navigation";
import type { Metadata } from "next";
import { db } from "@/lib/db";
import { lotAvailableMeters } from "@/lib/production";
import { Card, PageHeader } from "@/components/ui";
import { DispatchForm, type LotOption } from "@/components/forms/dispatch-form";

export const metadata: Metadata = { title: "Edit dispatch" };

export default async function EditDealPage({ params }: PageProps<"/deals/[id]/edit">) {
  const { id } = await params;

  const deal = await db.deal.findFirst({ where: { id, deletedAt: null } });
  if (!deal) notFound();

  // Once settled, the dispatch figures feed postings that have already been
  // made. Corrections go through the settlement form instead.
  if (deal.status !== "DISPATCHED") redirect(`/deals/${id}`);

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

  const options: LotOption[] = lots
    .map((lot) => {
      // This deal's own meters are added back, so its current lot stays
      // selectable and shows the space it is already occupying.
      const others = lot.deals.filter((d) => d.id !== id);
      return {
        id: lot.id,
        lotNo: lot.lotNo,
        weavingId: lot.weaving.id,
        weavingName: lot.weaving.name,
        availableMeters: lotAvailableMeters({
          readyMeters: lot.readyMeters,
          dispatchedMeters: others.reduce((s, d) => s + d.dispatchMeters, 0),
          rejectedMeters: others.reduce((s, d) => s + d.rejectionMeters, 0),
        }),
      };
    })
    .filter((lot) => lot.availableMeters > 0 || lot.id === deal.lotId);

  return (
    <div className="max-w-3xl">
      <PageHeader
        title={`Edit ${deal.dealNo}`}
        subtitle="Changing these figures re-posts the dispatch from scratch"
      />
      <Card className="p-4">
        <DispatchForm lots={options} parties={parties} value={deal} />
      </Card>
    </div>
  );
}
