import Link from "next/link";
import { notFound } from "next/navigation";
import { format } from "date-fns";
import type { Metadata } from "next";
import { db } from "@/lib/db";
import { weavingConversionDashboard } from "@/lib/weaving-dashboard";
import { YARN_TYPE_LABELS, type YarnType } from "@/lib/enums";
import {
  Card,
  CardHeader,
  EmptyState,
  LinkButton,
  PageHeader,
  Stat,
  Table,
  Td,
  Th,
  Tr,
} from "@/components/ui";
import { Meters, Money } from "@/components/money-display";
import {
  YarnPurchaseEntryFormProvider,
  YarnPurchaseRowForm,
} from "@/components/forms/yarn-purchase-row-form";
import { ConversionLotForm } from "@/components/forms/conversion-lot-form";
import { WeavingQualityForm } from "@/components/forms/weaving-quality-form";

export async function generateMetadata({
  params,
}: PageProps<"/weavings/[id]/conversion">): Promise<Metadata> {
  const { id } = await params;
  const weaving = await db.weaving.findFirst({ where: { id, deletedAt: null } });
  return { title: weaving ? `${weaving.name} · Conversion` : "Conversion" };
}

export default async function WeavingConversionPage({
  params,
  searchParams,
}: PageProps<"/weavings/[id]/conversion">) {
  const { id: weavingId } = await params;
  const search = await searchParams;

  const weaving = await db.weaving.findFirst({ where: { id: weavingId, deletedAt: null } });
  if (!weaving) notFound();

  const [qualities, suppliers, { rows: dashboardRows }] = await Promise.all([
    db.weavingQuality.findMany({
      where: { weavingId, deletedAt: null },
      orderBy: { name: "asc" },
    }),
    db.supplier.findMany({ where: { deletedAt: null }, orderBy: { name: "asc" } }),
    weavingConversionDashboard(),
  ]);

  if (qualities.length === 0) {
    return (
      <>
        <PageHeader
          title={`${weaving.name} · Conversion`}
          subtitle="Yarn purchases and job-work settlement"
          actions={<LinkButton href={`/weavings/${weavingId}`}>Back to weaving</LinkButton>}
        />
        <Card>
          <EmptyState
            title="No qualities set up yet"
            message="Add a fabric width/quality (e.g. “63 inch”) to start logging yarn purchases and conversion lots."
          />
        </Card>
        <Card className="mt-4 p-4">
          <h2 className="mb-3 text-sm font-semibold text-ink">Add a quality</h2>
          <WeavingQualityForm value={{ weavingId, name: "", tanaMetersPerBag: 0, banaMetersPerBag: 0, doraMetersPerBag: 0, conversionCommissionPercent: 1, checkryPaisaPerMeterX1000: 0, overheadPaisaPerMeter: 0 }} />
        </Card>
      </>
    );
  }

  const requested = typeof search.quality === "string" ? search.quality : undefined;
  const selected = qualities.find((q) => q.id === requested) ?? qualities[0];

  const [purchases, lots] = await Promise.all([
    db.yarnPurchase.findMany({
      where: { qualityId: selected.id, deletedAt: null },
      include: { supplier: { select: { id: true, name: true } } },
      orderBy: [{ date: "desc" }, { createdAt: "desc" }],
    }),
    db.conversionLot.findMany({
      where: { qualityId: selected.id, deletedAt: null },
      orderBy: [{ date: "desc" }, { createdAt: "desc" }],
    }),
  ]);

  const summary = dashboardRows.find((r) => r.qualityId === selected.id);

  return (
    <>
      <PageHeader
        title={`${weaving.name} · Conversion`}
        subtitle="Yarn purchases and job-work settlement"
        actions={<LinkButton href={`/weavings/${weavingId}`}>Back to weaving</LinkButton>}
      />

      {qualities.length > 1 ? (
        <div className="mb-4 flex flex-wrap gap-2">
          {qualities.map((q) => (
            <Link
              key={q.id}
              href={`/weavings/${weavingId}/conversion?quality=${q.id}`}
              className={
                "rounded-md border px-3 py-1.5 text-xs font-medium " +
                (q.id === selected.id
                  ? "border-accent bg-accent-soft text-accent"
                  : "border-edge text-ink-muted hover:bg-panel-raised")
              }
            >
              {q.name}
            </Link>
          ))}
        </div>
      ) : null}

      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        <Stat
          label="Remaining fabric"
          value={<Meters meters={summary?.remainingFabricMeters ?? 0} />}
          hint="TANA capacity not yet received back"
        />
        <Stat
          label="Sold / settled"
          value={<Meters meters={summary?.soldSettledMeters ?? 0} />}
        />
        <Stat
          label="Avg cost / m"
          value={<Money paisa={summary?.avgCostPaisaPerMeter ?? 0} />}
          hint="Yarn + overhead"
        />
      </div>

      <Card className="mb-4">
        <CardHeader title="Yarn purchase log" subtitle={`${selected.name} — TANA / BANA / DORA`} />
        <YarnPurchaseEntryFormProvider>
          <Table>
            <thead>
              <tr>
                <Th>Date</Th>
                <Th>Type</Th>
                <Th numeric>Bags</Th>
                <Th numeric>Rate/bag</Th>
                <Th>Supplier</Th>
                <Th>Do#</Th>
                <Th numeric>Amount</Th>
                <Th className="no-print">
                  <span className="sr-only">Action</span>
                </Th>
              </tr>
            </thead>
            <tbody>
              <YarnPurchaseRowForm qualityId={selected.id} suppliers={suppliers} columnCount={8} />
              {purchases.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-3 py-6 text-center text-sm text-ink-faint">
                    No purchases yet — fill in the row above.
                  </td>
                </tr>
              ) : (
                purchases.map((p) => (
                  <Tr key={p.id}>
                    <Td className="whitespace-nowrap text-ink-muted">
                      {format(p.date, "d MMM yyyy")}
                    </Td>
                    <Td>{YARN_TYPE_LABELS[p.yarnType as YarnType] ?? p.yarnType}</Td>
                    <Td numeric className="tnum font-mono">
                      {p.bags}
                    </Td>
                    <Td numeric className="text-ink-muted">
                      <Money paisa={p.ratePaisaPerBag} />
                    </Td>
                    <Td className="text-ink-muted">{p.supplier?.name ?? "Cash"}</Td>
                    <Td className="text-ink-muted">{p.doNo || "—"}</Td>
                    <Td numeric>
                      <Money paisa={p.amountPaisa} />
                    </Td>
                    <Td className="no-print" />
                  </Tr>
                ))
              )}
            </tbody>
          </Table>
        </YarnPurchaseEntryFormProvider>
      </Card>

      <Card className="mb-4">
        <CardHeader
          title="Lot tracker"
          subtitle="Dispatch-to-weaver / receive-back settlement, one row per lot"
        />

        {lots.length === 0 ? (
          <EmptyState title="No lots settled yet" message="Add the first lot below." />
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Date</Th>
                <Th>Bill #</Th>
                <Th numeric>Receive</Th>
                <Th numeric>Rejection</Th>
                <Th numeric>L/K</Th>
                <Th numeric>Net</Th>
                <Th numeric>Rate</Th>
                <Th numeric>Final amount</Th>
              </tr>
            </thead>
            <tbody>
              {lots.map((lot) => (
                <Tr key={lot.id}>
                  <Td className="whitespace-nowrap text-ink-muted">
                    {format(lot.date, "d MMM yyyy")}
                  </Td>
                  <Td className="text-ink-muted">{lot.billNo || "—"}</Td>
                  <Td numeric>
                    <Meters meters={lot.receiveMeters} />
                  </Td>
                  <Td numeric className="text-ink-muted">
                    <Meters meters={lot.rejectionMeters} showZero={false} />
                  </Td>
                  <Td numeric className="text-ink-muted">
                    <Meters meters={lot.lkMeters} showZero={false} />
                  </Td>
                  <Td numeric>
                    <Meters meters={lot.netMeters} />
                  </Td>
                  <Td numeric className="text-ink-muted">
                    <Money paisa={lot.ratePaisaPerMeter} />
                  </Td>
                  <Td numeric>
                    <Money paisa={lot.finalAmountPaisa} />
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        )}

        <details className="no-print mt-3">
          <summary className="cursor-pointer text-sm font-medium text-accent">
            + Add a lot
          </summary>
          <div className="mt-3 border-t border-edge pt-3">
            <ConversionLotForm
              qualityId={selected.id}
              commissionPercent={selected.conversionCommissionPercent}
              checkryPaisaPerMeterX1000={selected.checkryPaisaPerMeterX1000}
              overheadPaisaPerMeter={selected.overheadPaisaPerMeter}
            />
          </div>
        </details>
      </Card>

      <Card className="p-4">
        <details>
          <summary className="cursor-pointer text-sm font-medium text-accent">
            + Add another quality
          </summary>
          <div className="mt-3 border-t border-edge pt-3">
            <WeavingQualityForm
              value={{
                weavingId,
                name: "",
                tanaMetersPerBag: 0,
                banaMetersPerBag: 0,
                doraMetersPerBag: 0,
                conversionCommissionPercent: 1,
                checkryPaisaPerMeterX1000: 0,
                overheadPaisaPerMeter: 0,
              }}
            />
          </div>
        </details>
      </Card>
    </>
  );
}
