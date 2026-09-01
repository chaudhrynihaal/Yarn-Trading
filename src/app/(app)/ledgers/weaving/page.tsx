import type { Metadata } from "next";
import { LedgerView } from "@/components/ledger-view";

export const metadata: Metadata = { title: "Weaving Ledger" };

export default async function WeavingLedgerPage({
  searchParams,
}: PageProps<"/ledgers/weaving">) {
  return <LedgerView accountType="WEAVING" searchParams={await searchParams} />;
}
