import Link from "next/link";
import { notFound } from "next/navigation";
import { format } from "date-fns";
import type { Metadata } from "next";
import { db } from "@/lib/db";
import { accountBalance } from "@/lib/queries";
import { lotAvailableMeters, weavingMeterStock } from "@/lib/production";
import { formatMoney, meterValuePaisa } from "@/lib/money";
import { type DealStatus } from "@/lib/enums";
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
import { Balance, Meters, Money } from "@/components/money-display";
import { StatusBadge } from "@/components/status-badge";
import { LotForm } from "@/components/forms/lot-form";
import { DeleteForm } from "@/components/action-form";
import { deleteLotAction } from "@/app/actions/weavings";

export async function generateMetadata({
  params,
}: PageProps<"/weavings/[id]">): Promise<Metadata> {
  const { id } = await params;
  const weaving = await db.weaving.findFirst({ where: { id, deletedAt: null } });
  return { title: weaving?.name ?? "Weaving" };
}

export default async function WeavingDetailPage({
  params,
}: PageProps<"/weavings/[id]">) {
  const { id } = await params;

  const weaving = await db.weaving.findFirst({
    where: { id, deletedAt: null },
    include: {
      lots: {
        where: { deletedAt: null },
        orderBy: { date: "desc" },
        include: {
          deals: {
            where: { deletedAt: null },
            include: { party: { select: { name: true } } },
            orderBy: { dispatchDate: "desc" },
          },
        },
      },
    },
  });
  if (!weaving) notFound();

  const balancePaisa = await accountBalance("WEAVING", weaving.id);

  const allDeals = weaving.lots.flatMap((lot) =>
    lot.deals.map((deal) => ({ ...deal, lotNo: lot.lotNo })),
  );

  const stock = weavingMeterStock({
    producedMeters: weaving.lots.reduce((s, l) => s + l.readyMeters, 0),
    dispatchedMeters: allDeals.reduce((s, d) => s + d.dispatchMeters, 0),
    rejectedMeters: allDeals.reduce((s, d) => s + d.rejectionMeters, 0),
  });

  return (
    <>
      <PageHeader
        title={weaving.name}
        subtitle={
          [weaving.contact, weaving.address].filter(Boolean).join(" · ") ||
          undefined
        }
        actions={
          <>
            <LinkButton href={`/ledgers/weaving?account=${weaving.id}`}>
              Ledger
            </LinkButton>
            <LinkButton href={`/weavings/${weaving.id}/conversion`}>
              Conversion
            </LinkButton>
            <LinkButton href={`/weavings/${weaving.id}/edit`}>Edit</LinkButton>
            <LinkButton
              href={`/deals/new?weaving=${weaving.id}`}
              variant="primary"
            >
              New dispatch
            </LinkButton>
          </>
        }
      />

      <div className="mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat
          label="Meters on hand"
          value={<Meters meters={stock} />}
          hint="Produced − dispatched + rejected"
        />
        <Stat
          label="Balance"
          value={<Balance paisa={balancePaisa} showSuffix={false} />}
          tone={balancePaisa < 0 ? "negative" : balancePaisa > 0 ? "positive" : "neutral"}
          hint={
            balancePaisa < 0
              ? "You owe this weaving"
              : balancePaisa > 0
                ? "Weaving owes you"
                : "Settled"
          }
        />
        <Stat
          label="Rate per meter"
          value={formatMoney(weaving.ratePerMeterPaisa)}
          hint="Paid to this weaving"
        />
        <Stat
          label="Lots"
          value={weaving.lots.length}
          hint={`${allDeals.filter((d) => d.status !== "CLOSED").length} open deals`}
        />
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <div className="space-y-4 xl:col-span-2">
          <Card>
            <CardHeader
              title="Lots"
              subtitle="Production batches recorded against this weaving"
            />
            {weaving.lots.length === 0 ? (
              <EmptyState
                title="No lots yet"
                message="Add a production lot using the form alongside."
              />
            ) : (
              <Table>
                <thead>
                  <tr>
                    <Th>Lot</Th>
                    <Th>Date</Th>
                    <Th numeric>Warp m</Th>
                    <Th numeric>Weft m</Th>
                    <Th numeric>Ready m</Th>
                    <Th numeric>Available</Th>
                    <Th>Deals</Th>
                    <Th className="no-print" />
                  </tr>
                </thead>
                <tbody>
                  {weaving.lots.map((lot) => {
                    const available = lotAvailableMeters({
                      readyMeters: lot.readyMeters,
                      dispatchedMeters: lot.deals.reduce(
                        (s, d) => s + d.dispatchMeters,
                        0,
                      ),
                      rejectedMeters: lot.deals.reduce(
                        (s, d) => s + d.rejectionMeters,
                        0,
                      ),
                    });

                    return (
                      <Tr key={lot.id}>
                        <Td className="font-medium">{lot.lotNo}</Td>
                        <Td className="whitespace-nowrap text-ink-muted">
                          {format(lot.date, "d MMM yyyy")}
                        </Td>
                        <Td numeric className="text-ink-muted">
                          {lot.warpMeters}
                        </Td>
                        <Td numeric className="text-ink-muted">
                          {lot.weftMeters}
                        </Td>
                        <Td numeric>{lot.readyMeters}</Td>
                        <Td numeric>
                          <span
                            className={
                              available <= 0 ? "text-ink-faint" : "text-ink"
                            }
                          >
                            {available}
                          </span>
                        </Td>
                        <Td className="text-ink-muted">{lot.deals.length}</Td>
                        <Td className="no-print">
                          {lot.deals.length === 0 ? (
                            <DeleteForm
                              action={deleteLotAction}
                              id={lot.id}
                              label="Delete"
                              confirm={`Delete lot ${lot.lotNo}?`}
                            />
                          ) : null}
                        </Td>
                      </Tr>
                    );
                  })}
                </tbody>
              </Table>
            )}
          </Card>

          <Card>
            <CardHeader
              title="Dispatches from this weaving"
              subtitle="Every deal drawn from these lots"
            />
            {allDeals.length === 0 ? (
              <EmptyState
                title="Nothing dispatched yet"
                message="Create a dispatch once a lot has ready meters."
                action={
                  <LinkButton
                    href={`/deals/new?weaving=${weaving.id}`}
                    variant="primary"
                  >
                    New dispatch
                  </LinkButton>
                }
              />
            ) : (
              <Table>
                <thead>
                  <tr>
                    <Th>Deal</Th>
                    <Th>Party</Th>
                    <Th>Lot</Th>
                    <Th>Dispatched</Th>
                    <Th numeric>Meters</Th>
                    <Th numeric>Rejected</Th>
                    <Th numeric>Value</Th>
                    <Th>Status</Th>
                  </tr>
                </thead>
                <tbody>
                  {allDeals.map((deal) => (
                    <Tr key={deal.id}>
                      <Td>
                        <Link
                          href={`/deals/${deal.id}`}
                          className="font-medium text-accent hover:underline"
                        >
                          {deal.dealNo}
                        </Link>
                      </Td>
                      <Td>{deal.party.name}</Td>
                      <Td className="text-ink-muted">{deal.lotNo}</Td>
                      <Td className="whitespace-nowrap text-ink-muted">
                        {format(deal.dispatchDate, "d MMM yyyy")}
                      </Td>
                      <Td numeric>
                        <Meters meters={deal.dispatchMeters} />
                      </Td>
                      <Td numeric>
                        <Meters meters={deal.rejectionMeters} showZero={false} />
                      </Td>
                      <Td numeric>
                        <Money
                          paisa={meterValuePaisa(
                            deal.dispatchMeters - deal.rejectionMeters,
                            deal.ratePaisa,
                          )}
                        />
                      </Td>
                      <Td>
                        <StatusBadge status={deal.status as DealStatus} />
                      </Td>
                    </Tr>
                  ))}
                </tbody>
              </Table>
            )}
          </Card>
        </div>

        <Card className="h-fit">
          <CardHeader
            title="Add lot"
            subtitle="Warp and weft for one production batch"
          />
          <div className="p-4">
            <LotForm weavingId={weaving.id} />
          </div>
        </Card>
      </div>

      {weaving.notes ? (
        <Card className="mt-4 p-4">
          <h2 className="mb-1 text-sm font-semibold text-ink">Notes</h2>
          <p className="whitespace-pre-wrap text-sm text-ink-muted">
            {weaving.notes}
          </p>
        </Card>
      ) : null}
    </>
  );
}

