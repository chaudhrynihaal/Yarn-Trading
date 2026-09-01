import Link from "next/link";
import { notFound } from "next/navigation";
import { format } from "date-fns";
import type { Metadata } from "next";
import { db } from "@/lib/db";
import { getLedgerStatement } from "@/lib/ledger";
import { getSettings } from "@/lib/queries";
import { meterValuePaisa } from "@/lib/money";
import { dealFlag } from "@/lib/deal-flags";
import type { DealStatus } from "@/lib/enums";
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
import { FlagBadge, StatusBadge } from "@/components/status-badge";
import { TAccountLedger } from "@/components/t-account-ledger";

export async function generateMetadata({
  params,
}: PageProps<"/parties/[id]">): Promise<Metadata> {
  const { id } = await params;
  const party = await db.party.findFirst({ where: { id, deletedAt: null } });
  return { title: party?.name ?? "Party" };
}

export default async function PartyDetailPage({
  params,
}: PageProps<"/parties/[id]">) {
  const { id } = await params;

  const party = await db.party.findFirst({ where: { id, deletedAt: null } });
  if (!party) notFound();

  const [settings, statement, deals] = await Promise.all([
    getSettings(),
    getLedgerStatement("PARTY", id),
    db.deal.findMany({
      where: { partyId: id, deletedAt: null },
      include: { lot: { select: { lotNo: true, weaving: { select: { name: true } } } } },
      orderBy: { dispatchDate: "desc" },
    }),
  ]);
  if (!statement) notFound();

  const openDeals = deals.filter((d) => d.status !== "CLOSED");

  return (
    <>
      <PageHeader
        title={party.name}
        subtitle={[party.phone, party.address].filter(Boolean).join(" · ") || undefined}
        actions={
          <>
            <LinkButton href={`/ledgers/party?account=${party.id}`}>
              Full ledger
            </LinkButton>
            <LinkButton href={`/parties/${party.id}/edit`}>Edit</LinkButton>
            <LinkButton href={`/deals/new?party=${party.id}`} variant="primary">
              New dispatch
            </LinkButton>
          </>
        }
      />

      <div className="mb-5 grid gap-3 sm:grid-cols-3">
        <Stat
          label="Balance"
          value={<Balance paisa={statement.closingPaisa} showSuffix={false} />}
          tone={
            statement.closingPaisa > 0
              ? "positive"
              : statement.closingPaisa < 0
                ? "negative"
                : "neutral"
          }
          hint={
            statement.closingPaisa > 0
              ? "Party owes you"
              : statement.closingPaisa < 0
                ? "You owe this party"
                : "Settled"
          }
        />
        <Stat label="Open deals" value={openDeals.length} hint={`${deals.length} total`} />
        <Stat
          label="Meters open"
          value={
            <Meters
              meters={openDeals.reduce(
                (s, d) => s + d.dispatchMeters - d.rejectionMeters,
                0,
              )}
            />
          }
          hint="Net, on unsettled deals"
        />
      </div>

      <Card className="mb-4">
        <CardHeader title="Deals" subtitle="Every dispatch made to this party" />
        {deals.length === 0 ? (
          <EmptyState
            title="No deals yet"
            message="Dispatch fabric from a weaving lot to get started."
          />
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Deal</Th>
                <Th>Weaving / Lot</Th>
                <Th>Dispatched</Th>
                <Th numeric>Meters</Th>
                <Th numeric>Rejected</Th>
                <Th numeric>Net value</Th>
                <Th>Due</Th>
                <Th>Status</Th>
              </tr>
            </thead>
            <tbody>
              {deals.map((deal) => {
                const net = deal.dispatchMeters - deal.rejectionMeters;
                return (
                  <Tr key={deal.id}>
                    <Td>
                      <Link
                        href={`/deals/${deal.id}`}
                        className="font-medium text-accent hover:underline"
                      >
                        {deal.dealNo}
                      </Link>
                    </Td>
                    <Td className="text-ink-muted">
                      {deal.lot.weaving.name} · {deal.lot.lotNo}
                    </Td>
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
                      <Money paisa={meterValuePaisa(net, deal.ratePaisa)} />
                    </Td>
                    <Td className="whitespace-nowrap text-ink-muted">
                      {format(deal.dueDate, "d MMM yyyy")}
                    </Td>
                    <Td>
                      <div className="flex flex-wrap items-center gap-1">
                        <StatusBadge status={deal.status as DealStatus} />
                        <FlagBadge
                          flag={dealFlag({
                            dispatchDate: deal.dispatchDate,
                            dueDate: deal.dueDate,
                            status: deal.status as DealStatus,
                            reminderDays: settings.reminderFlagDays,
                          })}
                        />
                      </div>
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
          title="Ledger"
          subtitle="All movements on this account"
          action={
            <Link
              href={`/ledgers/party?account=${party.id}`}
              className="text-xs text-accent hover:underline"
            >
              Open full ledger →
            </Link>
          }
        />
        <TAccountLedger statement={statement} accountName={party.name} />
      </Card>

      {party.notes ? (
        <Card className="mt-4 p-4">
          <h2 className="mb-1 text-sm font-semibold text-ink">Notes</h2>
          <p className="whitespace-pre-wrap text-sm text-ink-muted">{party.notes}</p>
        </Card>
      ) : null}
    </>
  );
}
