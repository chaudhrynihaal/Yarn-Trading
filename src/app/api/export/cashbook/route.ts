import { NextRequest, NextResponse } from "next/server";
import { format } from "date-fns";
import { db } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { resolveRange } from "@/lib/range";
import { toCsv, csvResponseInit } from "@/lib/csv";
import { formatMoneyLoose } from "@/lib/money";
import { CASHBOOK_CATEGORY_META, isCashbookCategory } from "@/lib/enums";

/** Downloads exactly the Cashbook rows the current filters show — never the whole table. */
export async function GET(request: NextRequest) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Not authorised." }, { status: 401 });

  const search = request.nextUrl.searchParams;
  const range = resolveRange({
    from: search.get("from") ?? undefined,
    to: search.get("to") ?? undefined,
    preset: search.get("preset") ?? undefined,
  });
  const categoryParam = search.get("category");
  const categoryFilter = categoryParam && isCashbookCategory(categoryParam) ? categoryParam : undefined;

  const entries = await db.cashbookEntry.findMany({
    where: {
      deletedAt: null,
      ...(range.from || range.to
        ? { date: { ...(range.from && { gte: range.from }), ...(range.to && { lte: range.to }) } }
        : {}),
      ...(categoryFilter ? { category: categoryFilter } : {}),
    },
    include: {
      party: { select: { name: true } },
      weaving: { select: { name: true } },
      supplier: { select: { name: true } },
    },
    orderBy: [{ date: "asc" }, { createdAt: "asc" }],
  });

  let running = 0;
  const rows = entries.map((entry) => {
    running += entry.type === "RECEIPT" ? entry.amountPaisa : -entry.amountPaisa;
    const account = entry.party?.name ?? entry.weaving?.name ?? entry.supplier?.name ?? "";
    const categoryLabel =
      CASHBOOK_CATEGORY_META[entry.category as keyof typeof CASHBOOK_CATEGORY_META]?.label ??
      entry.category;

    return [
      format(entry.date, "yyyy-MM-dd"),
      account,
      entry.type === "RECEIPT" ? formatMoneyLoose(entry.amountPaisa) : "",
      entry.type === "PAYMENT" ? formatMoneyLoose(entry.amountPaisa) : "",
      formatMoneyLoose(running),
      entry.narration,
      entry.dueDate ? format(entry.dueDate, "yyyy-MM-dd") : "",
      entry.status ?? "",
      categoryLabel,
    ];
  });

  const csv = toCsv(
    ["Date", "Party Name", "Cash In", "Cash Out", "Total Balance", "Notes", "Due Date", "Status", "Category"],
    rows,
  );

  return new NextResponse(csv, csvResponseInit(`cashbook-${range.preset ?? "all"}.csv`));
}
