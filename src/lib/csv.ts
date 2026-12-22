import "server-only";

/**
 * Minimal CSV rendering for the Books export routes.
 *
 * Only what RFC 4180 actually requires: wrap a field in quotes if it contains
 * a comma, quote, or newline, doubling any quotes inside it. Nothing fancier —
 * these are small, one-off downloads, not a general-purpose CSV library.
 */
export function toCsv(headers: string[], rows: (string | number)[][]): string {
  const lines = [headers, ...rows].map((row) => row.map(escapeCsvField).join(","));
  // CRLF, which is what most spreadsheet software expects from a CSV file.
  return lines.join("\r\n") + "\r\n";
}

function escapeCsvField(value: string | number): string {
  const str = String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/** Response headers for a downloadable CSV file. */
export function csvResponseInit(filename: string): ResponseInit {
  return {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
    },
  };
}
