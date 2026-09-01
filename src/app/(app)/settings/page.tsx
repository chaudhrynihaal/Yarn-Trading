import type { Metadata } from "next";
import { getSettings } from "@/lib/queries";
import { DEFAULT_CHECKRY_PAISA_PER_METER_X1000 } from "@/lib/rates";
import { Card, CardHeader, PageHeader } from "@/components/ui";
import { SettingsForm } from "@/components/forms/settings-form";
import { BackupButton } from "@/components/backup-button";
import { signatureImageUrl } from "@/lib/signature";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  const settings = await getSettings();
  const signatureUrl = signatureImageUrl();

  return (
    <div className="max-w-3xl">
      <PageHeader
        title="Settings"
        subtitle="Letterhead, default rates and backups"
      />

      <Card className="mb-4">
        <CardHeader
          title="Business details"
          subtitle="Printed on the Pakki Parchi and every printed ledger"
        />
        <div className="p-4">
          <SettingsForm value={settings} />
        </div>
      </Card>

      <Card className="mb-4">
        <CardHeader
          title="Signature"
          subtitle="Printed above the “For …” line on every Pakki Parchi"
        />
        <div className="p-4 text-xs text-ink-muted">
          {signatureUrl ? (
            <>
              <p className="mb-2">
                Currently using{" "}
                <span className="font-mono text-ink">public{signatureUrl}</span>.
                Replace that file to change it.
              </p>
              <div className="inline-block rounded-md border border-edge bg-panel-raised p-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={signatureUrl}
                  alt="Authorised signature"
                  className="max-h-16 w-auto dark:invert"
                />
              </div>
            </>
          ) : (
            <>
              <p className="mb-1">
                No signature file found, so bills currently print a blank line to
                sign by hand.
              </p>
              <p>
                To add one, save the image as{" "}
                <span className="font-mono text-ink">public/signature.png</span>{" "}
                (SVG, WebP and JPG also work). It should be{" "}
                <strong className="text-ink">dark ink on a transparent or
                white background</strong> — a white-on-black image would print as
                a black block on paper.
              </p>
            </>
          )}
        </div>
      </Card>

      <Card className="mb-4">
        <CardHeader
          title="Backup"
          subtitle="Download every record as a single JSON file"
        />
        <div className="p-4">
          <p className="mb-3 text-xs text-ink-muted">
            Includes all weavings, lots, parties, brokers, deals, bills, cashbook
            entries, ledger rows and the audit trail — soft-deleted records
            included, so nothing is lost. Keep a copy somewhere off this machine.
          </p>
          <BackupButton />
        </div>
      </Card>

      <Card>
        <CardHeader title="Fixed rules" subtitle="Built into the calculations" />
        <dl className="p-4 text-xs">
          <Rule
            label="Checkry"
            value={`Rs ${DEFAULT_CHECKRY_PAISA_PER_METER_X1000 / 100000} per dispatch meter`}
            note="Held internally in thousandths of a paisa so the rate stays exact; only the final total is rounded."
          />
          <Rule
            label="Commission basis"
            value="Percentage of net meter value"
            note="Net meters (dispatch less rejection) valued at the deal rate. Confirm this matches your intent — the rule was given as '1% of net meters'."
          />
          <Rule
            label="Rounding"
            value="Nearest paisa"
            note="All money is stored as whole paisa; meters are kept to three decimals."
          />
          <Rule
            label="Rate snapshots"
            value="Taken at settlement"
            note="Changing the commission rate above affects future settlements only. Settled deals keep the rate they were settled at."
          />
        </dl>
      </Card>
    </div>
  );
}

function Rule({
  label,
  value,
  note,
}: {
  label: string;
  value: string;
  note: string;
}) {
  return (
    <div className="border-b border-edge py-2 last:border-0">
      <div className="flex justify-between gap-4">
        <dt className="font-medium text-ink">{label}</dt>
        <dd className="tnum font-mono text-ink">{value}</dd>
      </div>
      <p className="mt-0.5 text-ink-faint">{note}</p>
    </div>
  );
}
