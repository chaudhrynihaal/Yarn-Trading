"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import clsx from "clsx";

/**
 * Left navigation. Grouped by what the owner is doing rather than by data
 * model: day-to-day operations first, the books second, reports last.
 */

type NavItem = { href: string; label: string };
type NavGroup = { heading: string; items: NavItem[] };

const NAV: NavGroup[] = [
  {
    heading: "Overview",
    items: [{ href: "/", label: "Dashboard" }],
  },
  {
    heading: "Operations",
    items: [
      { href: "/weavings", label: "Weavings" },
      { href: "/deals", label: "Deals" },
      { href: "/parties", label: "Parties" },
      { href: "/suppliers", label: "Suppliers" },
    ],
  },
  {
    heading: "Books",
    items: [
      { href: "/cashbook", label: "Cashbook" },
      { href: "/ledgers/party", label: "Party Ledger" },
      { href: "/balance-sheet", label: "Balance Sheet" },
      { href: "/receivables", label: "Receivables" },
      { href: "/payables", label: "Payables" },
    ],
  },
  {
    heading: "Reports",
    items: [
      { href: "/profit-loss", label: "Profit & Loss" },
      { href: "/weaving-dashboard", label: "Weaving Dashboard" },
      { href: "/pakki-parchi", label: "Pakki Parchi" },
    ],
  },
  {
    heading: "System",
    items: [
      { href: "/settings", label: "Settings" },
      { href: "/audit", label: "Audit Trail" },
    ],
  },
];

export function Sidebar() {
  const pathname = usePathname();

  return (
    <nav
      className="no-print flex h-full w-52 shrink-0 flex-col overflow-y-auto
                 border-r border-edge bg-panel"
      aria-label="Main"
    >
      <div className="border-b border-edge px-4 py-3">
        <Link href="/" className="block">
          <span className="block text-sm font-semibold tracking-tight text-ink">
            ALI SAPNA
          </span>
          <span className="block text-[11px] uppercase tracking-widest text-accent">
            Fabrics
          </span>
        </Link>
      </div>

      <div className="flex-1 px-2 py-3">
        {NAV.map((group) => (
          <div key={group.heading} className="mb-4 last:mb-0">
            <p className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-widest text-ink-faint">
              {group.heading}
            </p>
            <ul>
              {group.items.map((item) => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={isActive(pathname, item.href) ? "page" : undefined}
                    className={clsx(
                      "block rounded-md px-2 py-1.5 text-sm transition-colors",
                      isActive(pathname, item.href)
                        ? "bg-accent-soft font-medium text-accent"
                        : "text-ink-muted hover:bg-panel-raised hover:text-ink",
                    )}
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </nav>
  );
}

/**
 * "/" only matches exactly; every other item also matches its sub-pages, so
 * drilling into /weavings/<id> keeps Weavings highlighted.
 */
function isActive(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}
