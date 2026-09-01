import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { db } from "@/lib/db";
import { Card, PageHeader } from "@/components/ui";
import { DeleteForm } from "@/components/action-form";
import { BrokerForm } from "@/components/forms/broker-form";
import { deleteBrokerAction } from "@/app/actions/accounts";

export const metadata: Metadata = { title: "Edit broker" };

export default async function EditBrokerPage({
  params,
}: PageProps<"/brokers/[id]/edit">) {
  const { id } = await params;
  const broker = await db.broker.findFirst({ where: { id, deletedAt: null } });
  if (!broker) notFound();

  return (
    <div className="max-w-2xl">
      <PageHeader title={`Edit ${broker.name}`} />

      <Card className="p-4">
        <BrokerForm value={broker} />
      </Card>

      <Card className="mt-4 p-4">
        <h2 className="text-sm font-semibold text-ink">Delete broker</h2>
        <p className="mt-1 mb-3 text-xs text-ink-muted">
          Only possible while no deal names this broker.
        </p>
        <DeleteForm
          action={deleteBrokerAction}
          id={broker.id}
          label="Delete broker"
          confirm={`Delete "${broker.name}"?`}
        />
      </Card>
    </div>
  );
}
