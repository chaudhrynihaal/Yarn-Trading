import Link from "next/link";
import { format } from "date-fns";
import clsx from "clsx";
import type { Metadata } from "next";
import { db } from "@/lib/db";
import { rangeParamsFrom, resolveRange } from "@/lib/range";
import {
  Badge,
  Card,
  CardHeader,
  EmptyState,
  PageHeader,
  Table,
  Td,
  Th,
  Tr,
} from "@/components/ui";
import { DateRangeFilter } from "@/components/date-range-filter";
import { PrintButton } from "@/components/print-button";
import { PrintHeader } from "@/components/print-header";

export const metadata: Metadata = { title: "Audit Trail" };

const PAGE_SIZE = 100;

const ACTION_STYLES: Record<string, string> = {
  CREATE: "bg-positive-soft text-positive",
  UPDATE: "bg-accent-soft text-accent",
  DELETE: "bg-negative-soft text-negative",
  RESTORE: "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300",
};

/** Where a given entity type can be opened, when it still exists. */
function hrefFor(entityType: string, entityId: string): string | null {
  switch (entityType) {
    case "Weaving":
      return `/weavings/${entityId}`;
    case "Party":
      return `/parties/${entityId}`;
    case "Broker":
      return `/brokers/${entityId}`;
    case "Deal":
      return `/deals/${entityId}`;
    case "PakkiParchi":
      return `/pakki-parchi/${entityId}`;
    default:
      return null;
  }
}

export default async function AuditPage({ searchParams }: PageProps<"/audit">) {
  const params = await searchParams;
  const range = resolveRange(rangeParamsFrom(params));
  const page = Math.max(1, Number(params.page) || 1);

  const where = {
    ...(range.from || range.to
      ? {
          at: {
            ...(range.from && { gte: range.from }),
            ...(range.to && { lte: range.to }),
          },
        }
      : {}),
  };

  const [logs, total, settings] = await Promise.all([
    db.auditLog.findMany({
      where,
      include: { user: { select: { displayName: true } } },
      orderBy: { at: "desc" },
      take: PAGE_SIZE,
      skip: (page - 1) * PAGE_SIZE,
    }),
    db.auditLog.count({ where }),
    db.settings.findUnique({ where: { id: "singleton" } }),
  ]);

  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <>
      <PrintHeader
        businessName={settings?.businessName ?? "ALI SAPNA FABRICS"}
        title="Audit Trail"
        subtitle={range.label}
      />

      <PageHeader
        title="Audit Trail"
        subtitle={`${total} recorded change${total === 1 ? "" : "s"} · ${range.label}`}
        actions={<PrintButton />}
      />

      <DateRangeFilter basePath="/audit" range={range} />

      <Card>
        <CardHeader
          title="Changes"
          subtitle="Every create, edit and delete on financial records"
        />
        {logs.length === 0 ? (
          <EmptyState
            title="Nothing recorded"
            message="Changes to weavings, deals, cashbook entries and bills appear here."
          />
        ) : (
          <Table>
            <thead>
              <tr>
                <Th className="w-40">When</Th>
                <Th className="w-24">Action</Th>
                <Th className="w-28">Record</Th>
                <Th>What changed</Th>
                <Th className="w-28">By</Th>
              </tr>
            </thead>
            <tbody>
              {logs.map((log) => {
                const href = hrefFor(log.entityType, log.entityId);
                return (
                  <Tr key={log.id}>
                    <Td className="whitespace-nowrap text-ink-muted">
                      {format(log.at, "d MMM yyyy, HH:mm")}
                    </Td>
                    <Td>
                      <Badge
                        className={clsx(
                          ACTION_STYLES[log.action] ?? ACTION_STYLES.RESTORE,
                        )}
                      >
                        {log.action}
                      </Badge>
                    </Td>
                    <Td className="text-ink-muted">
                      {href && log.action !== "DELETE" ? (
                        <Link href={href} className="text-accent hover:underline">
                          {log.entityType}
                        </Link>
                      ) : (
                        log.entityType
                      )}
                    </Td>
                    <Td>{log.summary || <span className="text-ink-faint">—</span>}</Td>
                    <Td className="text-ink-muted">
                      {log.user?.displayName ?? "—"}
                    </Td>
                  </Tr>
                );
              })}
            </tbody>
          </Table>
        )}
      </Card>

      {pageCount > 1 ? (
        <div className="no-print mt-3 flex items-center justify-between text-xs text-ink-muted">
          <span>
            Page {page} of {pageCount}
          </span>
          <div className="flex gap-2">
            {page > 1 ? (
              <Link
                href={`/audit?page=${page - 1}`}
                className="rounded-md border border-edge-strong px-2.5 py-1 hover:bg-panel-raised hover:text-ink"
              >
                ← Newer
              </Link>
            ) : null}
            {page < pageCount ? (
              <Link
                href={`/audit?page=${page + 1}`}
                className="rounded-md border border-edge-strong px-2.5 py-1 hover:bg-panel-raised hover:text-ink"
              >
                Older →
              </Link>
            ) : null}
          </div>
        </div>
      ) : null}

      <p className="mt-3 text-xs text-ink-faint">
        Nothing in this system is permanently erased. Deleting a record hides it
        from the books and reverses its postings, but the record and this entry
        remain.
      </p>
    </>
  );
}
