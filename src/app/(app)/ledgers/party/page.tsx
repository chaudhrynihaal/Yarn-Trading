import type { Metadata } from "next";
import { LedgerView } from "@/components/ledger-view";

export const metadata: Metadata = { title: "Party Ledger" };

export default async function PartyLedgerPage({
  searchParams,
}: PageProps<"/ledgers/party">) {
  return <LedgerView accountType="PARTY" searchParams={await searchParams} />;
}
