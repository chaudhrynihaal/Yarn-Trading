/**
 * Amount in words, for the Pakki Parchi.
 *
 * A bill states the amount twice — figures and words — so a digit cannot be
 * altered after it is handed over.
 *
 * Uses international scale (thousand / million) to match the international
 * digit grouping chosen for the rest of the app. To switch the bill to
 * lakh/crore wording, replace `groupsOf` with the Indian grouping; nothing else
 * needs to change.
 */

const ONES = [
  "", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine",
  "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen",
  "Seventeen", "Eighteen", "Nineteen",
];

const TENS = [
  "", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty",
  "Ninety",
];

const SCALES = ["", "Thousand", "Million", "Billion", "Trillion"];

function underThousand(n: number): string {
  if (n === 0) return "";
  if (n < 20) return ONES[n];
  if (n < 100) {
    const rest = n % 10;
    return TENS[Math.floor(n / 10)] + (rest ? `-${ONES[rest]}` : "");
  }
  const rest = n % 100;
  return `${ONES[Math.floor(n / 100)]} Hundred${rest ? ` ${underThousand(rest)}` : ""}`;
}

/** Splits into three-digit groups, least significant first. */
function groupsOf(n: number): number[] {
  const groups: number[] = [];
  while (n > 0) {
    groups.push(n % 1000);
    n = Math.floor(n / 1000);
  }
  return groups;
}

function wholeToWords(n: number): string {
  if (n === 0) return "Zero";

  const parts: string[] = [];
  groupsOf(n).forEach((group, index) => {
    if (group === 0) return;
    parts.unshift(`${underThousand(group)}${SCALES[index] ? ` ${SCALES[index]}` : ""}`);
  });

  return parts.join(" ");
}

/**
 * Formats integer paisa as a bill-ready phrase, e.g.
 *   5_500_000 -> "Rupees Fifty-Five Thousand Only"
 *   5_500_050 -> "Rupees Fifty-Five Thousand and Fifty Paisa Only"
 */
export function amountInWords(paisa: number): string {
  const negative = paisa < 0;
  const absolute = Math.abs(Math.round(paisa));

  const rupees = Math.floor(absolute / 100);
  const remainder = absolute % 100;

  let text = `Rupees ${wholeToWords(rupees)}`;
  if (remainder > 0) {
    text += ` and ${wholeToWords(remainder)} Paisa`;
  }
  text += " Only";

  return negative ? `Minus ${text}` : text;
}
