import Link from "next/link";
import { notFound } from "next/navigation";
import { format } from "date-fns";
import type { Metadata } from "next";
import { db } from "@/lib/db";
import { getSettings } from "@/lib/queries";
import { dealFlag } from "@/lib/deal-flags";
import { formatMoney, meterValuePaisa } from "@/lib/money";
import { DEFAULT_CHECKRY_PAISA_PER_METER_X1000 } from "@/lib/rates";
import type { DealStatus } from "@/lib/enums";
import {
  Card,
  CardHeader,
  LinkButton,
  PageHeader,
  Stat,
  Table,
  Td,
  Th,
  Tr,
} from "@/components/ui";
import { Balance, Meters, Money } from "@/components/money-display";
import { FlagBadge, StatusBadge } from "@/components/status-badge";
import { DeleteForm } from "@/components/action-form";
import { SettlementForm } from "@/components/forms/settlement-form";
import { PakkiParchiForm } from "@/components/forms/pakki-parchi-form";
import { CancelParchiForm } from "@/components/forms/cancel-parchi-form";
import { deleteDealAction } from "@/app/actions/deals";

export async function generateMetadata({
  params,
}: PageProps<"/deals/[id]">): Promise<Metadata> {
  const { id } = await params;
  const deal = await db.deal.findFirst({ where: { id, deletedAt: null } });
  return { title: deal?.dealNo ?? "Deal" };
}

export default async function DealDetailPage({ params }: PageProps<"/deals/[id]">) {
  const { id } = await params;

  const deal = await db.deal.findFirst({
    where: { id, deletedAt: null },
    include: {
      party: true,
      broker: true,
      lot: { include: { weaving: true } },
      pakkiParchi: true,
    },
  });
  if (!deal) notFound();

  const [settings, brokers, ledgerRows, cashRows] = await Promise.all([
    getSettings(),
    db.broker.findMany({
      where: { deletedAt: null },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
    db.ledgerEntry.findMany({
      where: { dealId: id, deletedAt: null },
      orderBy: [{ date: "asc" }, { createdAt: "asc" }],
    }),
    db.cashbookEntry.findMany({
      where: { dealId: id, deletedAt: null },
      orderBy: [{ date: "asc" }, { createdAt: "asc" }],
    }),
  ]);

  // What the party still owes on THIS deal — other deals are not included.
  const partyRows = ledgerRows.filter((r) => r.accountType === "PARTY");
  const outstandingPaisa = partyRows.reduce(
    (sum, r) => sum + r.debitPaisa - r.creditPaisa,
    0,
  );

  const netMeters = deal.dispatchMeters - deal.rejectionMeters;
  const netValuePaisa = meterValuePaisa(netMeters, deal.ratePaisa);
  const receivedPaisa = cashRows
    .filter((c) => c.type === "RECEIPT")
    .reduce((s, c) => s + c.amountPaisa, 0);
  const weavingDuePaisa = meterValuePaisa(
    netMeters,
    deal.lot.weaving.ratePerMeterPaisa,
  );

  const parchiIssued = deal.pakkiParchi && !deal.pakkiParchi.deletedAt;
  const status = deal.status as DealStatus;

  return (
    <>
      <PageHeader
        title={deal.dealNo}
        subtitle={
          <>
            {deal.party.name} · {deal.lot.weaving.name} {deal.lot.lotNo} ·
            dispatched {format(deal.dispatchDate, "d MMM yyyy")}
          </>
        }
        actions={
          <>
            <StatusBadge status={status} />
            <FlagBadge
              flag={dealFlag({
                dispatchDate: deal.dispatchDate,
                dueDate: deal.dueDate,
                status,
                reminderDays: settings.reminderFlagDays,
              })}
            />
            {parchiIssued ? (
              <LinkButton
                href={`/pakki-parchi/${deal.pakkiParchi!.id}`}
                variant="primary"
              >
                View Pakki Parchi
              </LinkButton>
            ) : null}
            {status === "DISPATCHED" ? (
              <LinkButton href={`/deals/${deal.id}/edit`}>Edit dispatch</LinkButton>
            ) : null}
          </>
        }
      />

      <div className="mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <Stat
          label="Dispatched"
          value={<Meters meters={deal.dispatchMeters} />}
          hint={`@ ${formatMoney(deal.ratePaisa)}/m`}
        />
        <Stat
          label="Rejected"
          value={<Meters meters={deal.rejectionMeters} />}
          hint="Returned to weaving stock"
        />
        <Stat label="Net value" value={<Money paisa={netValuePaisa} />} hint={`${netMeters} m`} />
        <Stat label="Received" value={<Money paisa={receivedPaisa} />} hint="From this party" />
        <Stat
          label="Outstanding"
          value={<Money paisa={outstandingPaisa} />}
          tone={outstandingPaisa > 0 ? "negative" : "positive"}
          hint={`Due ${format(deal.dueDate, "d MMM yyyy")}`}
        />
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <div className="space-y-4 xl:col-span-2">
          <Card>
            <CardHeader title="Postings" subtitle="Every ledger line this deal created" />
            <Table>
              <thead>
                <tr>
                  <Th>Date</Th>
                  <Th>Account</Th>
                  <Th>Particulars</Th>
                  <Th numeric>Debit</Th>
                  <Th numeric>Credit</Th>
                </tr>
              </thead>
              <tbody>
                {ledgerRows.map((row) => (
                  <Tr key={row.id}>
                    <Td className="whitespace-nowrap text-ink-muted">
                      {format(row.date, "d MMM yy")}
                    </Td>
                    <Td className="text-ink-muted">
                      {row.accountType.charAt(0) +
                        row.accountType.slice(1).toLowerCase()}
                    </Td>
                    <Td>{row.narration}</Td>
                    <Td numeric>
                      <Money paisa={row.debitPaisa} showZero={false} />
                    </Td>
                    <Td numeric>
                      <Money paisa={row.creditPaisa} showZero={false} />
                    </Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
          </Card>

          {cashRows.length > 0 ? (
            <Card>
              <CardHeader title="Payments" subtitle="Cashbook entries against this deal" />
              <Table>
                <thead>
                  <tr>
                    <Th>Date</Th>
                    <Th>Type</Th>
                    <Th>Narration</Th>
                    <Th numeric>Amount</Th>
                  </tr>
                </thead>
                <tbody>
                  {cashRows.map((row) => (
                    <Tr key={row.id}>
                      <Td className="whitespace-nowrap text-ink-muted">
                        {format(row.date, "d MMM yy")}
                      </Td>
                      <Td>{row.type === "RECEIPT" ? "Receipt" : "Payment"}</Td>
                      <Td className="text-ink-muted">{row.narration}</Td>
                      <Td numeric>
                        <Money paisa={row.amountPaisa} />
                      </Td>
                    </Tr>
                  ))}
                </tbody>
              </Table>
            </Card>
          ) : null}

          <Card className="p-4">
            <h2 className="text-sm font-semibold text-ink">Delete deal</h2>
            <p className="mt-1 mb-3 text-xs text-ink-muted">
              Reverses every posting, payment and bill created by this deal, and
              returns the meters to the lot. Kept in the audit trail.
            </p>
            <DeleteForm
              action={deleteDealAction}
              id={deal.id}
              label="Delete deal"
              confirm={`Delete ${deal.dealNo}? All its postings and payments will be reversed.`}
            />
          </Card>
        </div>

        <div className="space-y-4">
          <Card>
            <CardHeader
              title={status === "DISPATCHED" ? "Settlement" : "Settlement recorded"}
              subtitle={
                status === "DISPATCHED"
                  ? `Due ${format(deal.dueDate, "d MMM yyyy")}`
                  : deal.settledAt
                    ? `Settled ${format(deal.settledAt, "d MMM yyyy")}`
                    : undefined
              }
            />
            <div className="p-4">
              {status === "CLOSED" ? (
                <dl className="space-y-1 text-xs">
                  <SummaryRow label="Rejection" value={`${deal.rejectionMeters} m`} />
                  <SummaryRow
                    label="Commission"
                    value={formatMoney(deal.commissionPaisa)}
                  />
                  <SummaryRow label="Checkry" value={formatMoney(deal.checkryPaisa)} />
                  <SummaryRow label="Broker" value={deal.broker?.name ?? "None"} />
                </dl>
              ) : (
                <SettlementForm
                  dealId={deal.id}
                  dispatchMeters={deal.dispatchMeters}
                  ratePaisa={deal.ratePaisa}
                  outstandingPaisa={outstandingPaisa}
                  brokers={brokers}
                  commissionPercent={settings.commissionPercent}
                  checkryPaisaPerMeterX1000={
                    deal.checkryPaisaPerMeterX1000 ??
                    DEFAULT_CHECKRY_PAISA_PER_METER_X1000
                  }
                  value={{
                    rejectionMeters: deal.rejectionMeters,
                    brokerId: deal.brokerId,
                    settledAt: deal.settledAt,
                  }}
                />
              )}
            </div>
          </Card>

          <Card>
            <CardHeader
              title="Pakki Parchi"
              subtitle={
                parchiIssued
                  ? `${deal.pakkiParchi!.parchiNo} issued ${format(deal.pakkiParchi!.issueDate, "d MMM yyyy")}`
                  : "Issued once the deal is fully paid"
              }
            />
            <div className="p-4">
              {parchiIssued ? (
                <div className="space-y-3">
                  <dl className="space-y-1 text-xs">
                    <SummaryRow
                      label="Net meters"
                      value={`${deal.pakkiParchi!.netMeters} m`}
                    />
                    <SummaryRow
                      label="Amount"
                      value={formatMoney(deal.pakkiParchi!.amountPaisa)}
                    />
                  </dl>
                  <Link
                    href={`/pakki-parchi/${deal.pakkiParchi!.id}`}
                    className="block text-xs text-accent hover:underline"
                  >
                    Open the bill →
                  </Link>
                  <CancelParchiForm dealId={deal.id} />
                </div>
              ) : status === "DISPATCHED" ? (
                <p className="text-xs text-ink-muted">
                  Record the settlement first — rejection figures and the broker
                  have to be known before the bill can be raised.
                </p>
              ) : (
                <PakkiParchiForm
                  dealId={deal.id}
                  outstandingPaisa={outstandingPaisa}
                  weavingName={deal.lot.weaving.name}
                  weavingDuePaisa={weavingDuePaisa}
                />
              )}
            </div>
          </Card>

          <Card className="p-4">
            <h2 className="mb-2 text-sm font-semibold text-ink">Balances</h2>
            <dl className="space-y-1 text-xs">
              <div className="flex justify-between gap-2">
                <dt className="text-ink-muted">
                  <Link href={`/parties/${deal.partyId}`} className="hover:underline">
                    {deal.party.name}
                  </Link>
                </dt>
                <dd>
                  <Balance paisa={outstandingPaisa} />
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-ink-muted">
                  <Link
                    href={`/weavings/${deal.lot.weavingId}`}
                    className="hover:underline"
                  >
                    {deal.lot.weaving.name}
                  </Link>
                </dt>
                <dd className="tnum font-mono text-ink-muted">
                  {parchiIssued
                    ? `${formatMoney(weavingDuePaisa)} credited`
                    : `${formatMoney(weavingDuePaisa)} on billing`}
                </dd>
              </div>
            </dl>
          </Card>
        </div>
      </div>

      {deal.notes ? (
        <Card className="mt-4 p-4">
          <h2 className="mb-1 text-sm font-semibold text-ink">Notes</h2>
          <p className="whitespace-pre-wrap text-sm text-ink-muted">{deal.notes}</p>
        </Card>
      ) : null}
    </>
  );
}

function SummaryRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-2">
      <dt className="text-ink-muted">{label}</dt>
      <dd className="tnum font-mono text-ink">{value}</dd>
    </div>
  );
}
