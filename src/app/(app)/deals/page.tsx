import Link from "next/link";
import { format } from "date-fns";
import type { Metadata } from "next";
import { db } from "@/lib/db";
import { getSettings } from "@/lib/queries";
import { DEAL_FLAG_PRIORITY, dealFlag } from "@/lib/deal-flags";
import { meterValuePaisa } from "@/lib/money";
import { DEAL_STATUSES, type DealStatus } from "@/lib/enums";
import {
  Card,
  CardHeader,
  EmptyState,
  LinkButton,
  PageHeader,
  Table,
  Td,
  Th,
  Tr,
} from "@/components/ui";
import { Meters, Money } from "@/components/money-display";
import { FlagBadge, StatusBadge } from "@/components/status-badge";
import { PrintButton } from "@/components/print-button";

export const metadata: Metadata = { title: "Deals" };

export default async function DealsPage({ searchParams }: PageProps<"/deals">) {
  const params = await searchParams;
  const statusFilter =
    typeof params.status === "string" &&
    DEAL_STATUSES.includes(params.status as DealStatus)
      ? (params.status as DealStatus)
      : undefined;

  const [settings, deals] = await Promise.all([
    getSettings(),
    db.deal.findMany({
      where: { deletedAt: null, ...(statusFilter ? { status: statusFilter } : {}) },
      include: {
        party: { select: { name: true } },
        broker: { select: { name: true } },
        lot: { select: { lotNo: true, weaving: { select: { name: true } } } },
      },
      orderBy: [{ dispatchDate: "desc" }],
    }),
  ]);

  // Most urgent first, so anything overdue is at the top of the page.
  const rows = deals
    .map((deal) => ({
      deal,
      flag: dealFlag({
        dispatchDate: deal.dispatchDate,
        dueDate: deal.dueDate,
        status: deal.status as DealStatus,
        reminderDays: settings.reminderFlagDays,
      }),
    }))
    .sort(
      (a, b) =>
        DEAL_FLAG_PRIORITY[a.flag] - DEAL_FLAG_PRIORITY[b.flag] ||
        b.deal.dispatchDate.getTime() - a.deal.dispatchDate.getTime(),
    );

  const filters: { label: string; href: string; active: boolean }[] = [
    { label: "All", href: "/deals", active: !statusFilter },
    ...DEAL_STATUSES.map((status) => ({
      label: status.charAt(0) + status.slice(1).toLowerCase(),
      href: `/deals?status=${status}`,
      active: statusFilter === status,
    })),
  ];

  return (
    <>
      <PageHeader
        title="Deals"
        subtitle={`${rows.length} ${statusFilter ? statusFilter.toLowerCase() : "recorded"} deal${rows.length === 1 ? "" : "s"}`}
        actions={
          <>
            <PrintButton />
            <LinkButton href="/deals/new" variant="primary">
              New dispatch
            </LinkButton>
          </>
        }
      />

      <div className="no-print mb-3 flex flex-wrap gap-1.5">
        {filters.map((filter) => (
          <Link
            key={filter.href}
            href={filter.href}
            className={
              "rounded-md px-2.5 py-1 text-xs font-medium transition-colors " +
              (filter.active
                ? "bg-accent text-accent-ink"
                : "border border-edge-strong text-ink-muted hover:bg-panel-raised hover:text-ink")
            }
          >
            {filter.label}
          </Link>
        ))}
      </div>

      <Card>
        <CardHeader title="All deals" subtitle="Most urgent first" />
        {rows.length === 0 ? (
          <EmptyState
            title="No deals"
            message="Record a dispatch to open the first deal."
            action={
              <LinkButton href="/deals/new" variant="primary">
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
                <Th>Weaving / Lot</Th>
                <Th>Dispatched</Th>
                <Th numeric>Meters</Th>
                <Th numeric>Rejected</Th>
                <Th numeric>Net value</Th>
                <Th>Broker</Th>
                <Th>Due</Th>
                <Th>Status</Th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ deal, flag }) => {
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
                    <Td>{deal.party.name}</Td>
                    <Td className="text-ink-muted">
                      {deal.lot.weaving.name} · {deal.lot.lotNo}
                    </Td>
                    <Td className="whitespace-nowrap text-ink-muted">
                      {format(deal.dispatchDate, "d MMM yy")}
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
                    <Td className="text-ink-muted">{deal.broker?.name ?? "—"}</Td>
                    <Td className="whitespace-nowrap text-ink-muted">
                      {format(deal.dueDate, "d MMM yy")}
                    </Td>
                    <Td>
                      <div className="flex flex-wrap items-center gap-1">
                        <StatusBadge status={deal.status as DealStatus} />
                        <FlagBadge flag={flag} />
                      </div>
                    </Td>
                  </Tr>
                );
              })}
            </tbody>
          </Table>
        )}
      </Card>
    </>
  );
}
