import { NextRequest, NextResponse } from "next/server";
import { format } from "date-fns";
import { getSessionUser } from "@/lib/auth";
import { resolveRange } from "@/lib/range";
import { receivablesAndPayables } from "@/lib/books";
import { toCsv, csvResponseInit } from "@/lib/csv";
import { formatMoneyLoose } from "@/lib/money";

/** Downloads every outstanding receivable transaction for the selected period. */
export async function GET(request: NextRequest) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Not authorised." }, { status: 401 });

  const search = request.nextUrl.searchParams;
  const range = resolveRange({
    from: search.get("from") ?? undefined,
    to: search.get("to") ?? undefined,
    preset: search.get("preset") ?? undefined,
  });

  const { receivables } = await receivablesAndPayables({ from: range.from, to: range.to });

  const rows = receivables.flatMap((party) =>
    party.rows.map((row) => [
      party.name,
      format(row.date, "yyyy-MM-dd"),
      row.narration,
      formatMoneyLoose(row.cashInPaisa),
      formatMoneyLoose(row.cashOutPaisa),
      row.dueDate ? format(row.dueDate, "yyyy-MM-dd") : "",
      row.status ?? "",
      formatMoneyLoose(party.balancePaisa),
    ]),
  );

  const csv = toCsv(
    ["Party Name", "Date", "Notes", "Cash In", "Cash Out", "Due Date", "Status", "Party Total Balance"],
    rows,
  );

  return new NextResponse(csv, csvResponseInit("receivables.csv"));
}
