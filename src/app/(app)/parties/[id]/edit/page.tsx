import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { db } from "@/lib/db";
import { Card, PageHeader } from "@/components/ui";
import { DeleteForm } from "@/components/action-form";
import { PartyForm } from "@/components/forms/party-form";
import { deletePartyAction } from "@/app/actions/accounts";

export const metadata: Metadata = { title: "Edit party" };

export default async function EditPartyPage({
  params,
}: PageProps<"/parties/[id]/edit">) {
  const { id } = await params;
  const party = await db.party.findFirst({ where: { id, deletedAt: null } });
  if (!party) notFound();

  return (
    <div className="max-w-2xl">
      <PageHeader title={`Edit ${party.name}`} />

      <Card className="p-4">
        <PartyForm value={party} />
      </Card>

      <Card className="mt-4 p-4">
        <h2 className="text-sm font-semibold text-ink">Delete party</h2>
        <p className="mt-1 mb-3 text-xs text-ink-muted">
          Only possible while the party has no deals. The record is kept in the
          audit trail.
        </p>
        <DeleteForm
          action={deletePartyAction}
          id={party.id}
          label="Delete party"
          confirm={`Delete "${party.name}"?`}
        />
      </Card>
    </div>
  );
}
