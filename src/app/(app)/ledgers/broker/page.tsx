import type { Metadata } from "next";
import { LedgerView } from "@/components/ledger-view";

export const metadata: Metadata = { title: "Broker Ledger" };

export default async function BrokerLedgerPage({
  searchParams,
}: PageProps<"/ledgers/broker">) {
  return <LedgerView accountType="BROKER" searchParams={await searchParams} />;
}
