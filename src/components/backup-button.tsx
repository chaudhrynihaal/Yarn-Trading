import { LinkButton } from "./ui";

/**
 * Plain link to the export route rather than a fetch-and-save in the browser —
 * the server sets Content-Disposition, so the download works the same in every
 * browser with no client-side blob handling.
 */
export function BackupButton() {
  return (
    <LinkButton href="/api/backup" variant="primary" prefetch={false}>
      Download backup (JSON)
    </LinkButton>
  );
}
