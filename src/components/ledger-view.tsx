import Link from "next/link";
import clsx from "clsx";
import { db } from "@/lib/db";
import { getLedgerStatement } from "@/lib/ledger";
import { rangeParamsFrom, resolveRange } from "@/lib/range";
import type { AccountType } from "@/lib/enums";
import {
  Card,
  CardHeader,
  EmptyState,
  LinkButton,
  PageHeader,
  Stat,
} from "./ui";
import { Balance, BalanceLegend, Money } from "./money-display";
import { LedgerTable } from "./ledger-table";
import { TAccountLedger } from "./t-account-ledger";
import { DateRangeFilter } from "./date-range-filter";
import { PrintButton } from "./print-button";
import { PrintHeader } from "./print-header";

/**
 * Shared statement view for the Party, Weaving and Broker ledgers.
 *
 * All three read the same way and follow the same sign convention, so they run
 * off one component — the only differences are which accounts are listed and
 * where "Add account" points.
 */

type LedgerFormat = "t-account" | "statement";

const CONFIG: Record<
  AccountType,
  {
    title: string;
    basePath: string;
    detailPath: string;
    newPath: string;
    noun: string;
    /** Which layout this ledger opens in. */
    defaultFormat: LedgerFormat;
  }
> = {
  PARTY: {
    title: "Party Ledger",
    basePath: "/ledgers/party",
    detailPath: "/parties",
    newPath: "/parties",
    noun: "party",
    // Kept in traditional T-account form, as the books are read on paper.
    defaultFormat: "t-account",
  },
  WEAVING: {
    title: "Weaving Ledger",
    basePath: "/ledgers/weaving",
    detailPath: "/weavings",
    newPath: "/weavings/new",
    noun: "weaving",
    defaultFormat: "t-account",
  },
  BROKER: {
    title: "Broker Ledger",
    basePath: "/ledgers/broker",
    detailPath: "/brokers",
    newPath: "/brokers",
    noun: "broker",
    defaultFormat: "t-account",
  },
};

export async function LedgerView({
  accountType,
  searchParams,
}: {
  accountType: AccountType;
  searchParams: Record<string, string | string[] | undefined>;
}) {
  const config = CONFIG[accountType];
  const range = resolveRange(rangeParamsFrom(searchParams));
  const requested =
    typeof searchParams.account === "string" ? searchParams.account : undefined;

  // T-account is the book form; the statement view keeps a running balance,
  // which is easier for reconciling against a bank or a client's own figures.
  const format: LedgerFormat =
    searchParams.view === "statement"
      ? "statement"
      : searchParams.view === "t-account"
        ? "t-account"
        : config.defaultFormat;

  const accounts = await listAccounts(accountType);
  const settings = await db.settings.findUnique({ where: { id: "singleton" } });

  if (accounts.length === 0) {
    return (
      <>
        <PageHeader title={config.title} />
        <Card>
          <EmptyState
            title={`No ${config.noun} accounts yet`}
            message={`Add a ${config.noun} to start recording movements.`}
            action={
              <LinkButton href={config.newPath} variant="primary">
                Add {config.noun}
              </LinkButton>
            }
          />
        </Card>
      </>
    );
  }

  // Default to the first account so the page is never empty on arrival.
  const selectedId = accounts.some((a) => a.id === requested)
    ? (requested as string)
    : accounts[0].id;
  const selected = accounts.find((a) => a.id === selectedId)!;

  const statement = await getLedgerStatement(accountType, selectedId, {
    from: range.from,
    to: range.to,
  });
  if (!statement) return null;

  /** Builds a link that keeps the current period and layout. */
  const linkFor = (id: string, view?: LedgerFormat) => {
    const search = new URLSearchParams({ account: id });
    if (range.preset && range.preset !== "all" && range.preset !== "custom") {
      search.set("preset", range.preset);
    }
    const chosen = view ?? format;
    if (chosen !== config.defaultFormat) search.set("view", chosen);
    return `${config.basePath}?${search.toString()}`;
  };

  return (
    <>
      <PrintHeader
        businessName={settings?.businessName ?? "ALI SAPNA FABRICS"}
        title={`${config.title} — ${selected.name}`}
        subtitle={range.label}
      />

      <PageHeader
        title={config.title}
        subtitle={`${selected.name} · ${range.label}`}
        actions={
          <>
            <PrintButton />
            <LinkButton href={`${config.detailPath}/${selected.id}`}>
              Open {config.noun}
            </LinkButton>
          </>
        }
      />

      <div className="no-print mb-3 flex flex-wrap items-center justify-between gap-3">
        <DateRangeFilter
          basePath={config.basePath}
          range={range}
          extra={{
            account: selectedId,
            ...(format !== config.defaultFormat ? { view: format } : {}),
          }}
        />

        <div className="mb-3 flex gap-1.5">
          <FormatLink
            href={linkFor(selectedId, "t-account")}
            active={format === "t-account"}
            label="T-account"
          />
          <FormatLink
            href={linkFor(selectedId, "statement")}
            active={format === "statement"}
            label="Statement"
          />
        </div>
      </div>

      <div className="grid gap-4 xl:grid-cols-4">
        <Card className="no-print h-fit xl:col-span-1">
          <CardHeader title="Accounts" subtitle={`${accounts.length} on record`} />
          <ul className="max-h-[60vh] overflow-y-auto p-2">
            {accounts.map((account) => (
              <li key={account.id}>
                <Link
                  href={linkFor(account.id)}
                  className={clsx(
                    "flex items-baseline justify-between gap-2 rounded-md px-2 py-1.5 text-sm transition-colors",
                    account.id === selectedId
                      ? "bg-accent-soft font-medium text-accent"
                      : "text-ink-muted hover:bg-panel-raised hover:text-ink",
                  )}
                >
                  <span className="truncate">{account.name}</span>
                  <Balance
                    paisa={account.balancePaisa}
                    showSuffix={false}
                    className="shrink-0 text-xs"
                  />
                </Link>
              </li>
            ))}
          </ul>
          <div className="border-t border-edge px-3 py-2">
            <BalanceLegend />
          </div>
        </Card>

        <div className="space-y-4 xl:col-span-3">
          <div className="grid gap-3 sm:grid-cols-3">
            <Stat label="Opening" value={<Money paisa={statement.openingPaisa} />} />
            <Stat
              label="Movement"
              value={
                <Money
                  paisa={statement.totalDebitPaisa - statement.totalCreditPaisa}
                />
              }
              hint="Debit less credit"
            />
            <Stat
              label="Closing"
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
                  ? "Owed to you"
                  : statement.closingPaisa < 0
                    ? "You owe"
                    : "Settled"
              }
            />
          </div>

          <Card>
            <CardHeader
              title={selected.name}
              subtitle={
                format === "t-account"
                  ? `${range.label} · T-account`
                  : `${range.label} · running balance`
              }
            />
            {format === "t-account" ? (
              <TAccountLedger statement={statement} accountName={selected.name} />
            ) : (
              <LedgerTable statement={statement} />
            )}
          </Card>
        </div>
      </div>
    </>
  );
}

function FormatLink({
  href,
  active,
  label,
}: {
  href: string;
  active: boolean;
  label: string;
}) {
  return (
    <Link
      href={href}
      className={clsx(
        "rounded-md px-2.5 py-1 text-xs font-medium transition-colors",
        active
          ? "bg-accent text-accent-ink"
          : "border border-edge-strong text-ink-muted hover:bg-panel-raised hover:text-ink",
      )}
    >
      {label}
    </Link>
  );
}

async function listAccounts(accountType: AccountType) {
  const [records, movement] = await Promise.all([
    accountType === "PARTY"
      ? db.party.findMany({ where: { deletedAt: null }, orderBy: { name: "asc" } })
      : accountType === "WEAVING"
        ? db.weaving.findMany({ where: { deletedAt: null }, orderBy: { name: "asc" } })
        : db.broker.findMany({ where: { deletedAt: null }, orderBy: { name: "asc" } }),
    db.ledgerEntry.groupBy({
      by: [
        accountType === "PARTY"
          ? "partyId"
          : accountType === "WEAVING"
            ? "weavingId"
            : "brokerId",
      ],
      where: { deletedAt: null, accountType },
      _sum: { debitPaisa: true, creditPaisa: true },
    }),
  ]);

  const key =
    accountType === "PARTY"
      ? "partyId"
      : accountType === "WEAVING"
        ? "weavingId"
        : "brokerId";

  const moved = new Map<string, number>();
  for (const row of movement) {
    const id = (row as Record<string, unknown>)[key] as string | null;
    if (!id) continue;
    moved.set(id, (row._sum.debitPaisa ?? 0) - (row._sum.creditPaisa ?? 0));
  }

  return records.map((record) => ({
    id: record.id,
    name: record.name,
    balancePaisa: record.openingBalancePaisa + (moved.get(record.id) ?? 0),
  }));
}
