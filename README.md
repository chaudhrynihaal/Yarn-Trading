# Ali Sapna Fabrics — Ledger & Billing System

Weaving production, dispatch deals, ledgers, and Pakki Parchi billing for a
fabric trading business.

---

## Running it

```bash
npm install
npm run db:migrate     # create the database
npm run db:seed        # create the owner login + settings
npm run dev            # http://localhost:3000
```

Sign in with the `OWNER_USERNAME` / `OWNER_PASSWORD` from `.env`.

Optional sample data to click through:

```bash
npm run db:demo        # 2 weavings, 2 parties, 3 deals at 3 stages
npm run db:reset       # wipe everything and start clean
```

---

## The business flow

A deal moves through three stages. Each one posts to the books, and nothing is
posted twice.

**1 · Dispatch (day 0)**
Meters leave a weaving lot for a party.
The party is **debited the full dispatch value**. The weaving's meter stock drops.

**2 · Settlement (~day 15)**
Rejection figures arrive and commission/checkry are computed.
The party is **credited** the value of rejected meters, and those meters go back
into the weaving's stock. Commission and checkry are recorded as plain expense
figures on the deal — not paid to any tracked counterparty, and not posted to
any ledger.

- Commission = 1% of net meter value (net meters × deal rate)
- Checkry = Rs 0.015 per **dispatch** meter

**3 · Pakki Parchi (full payment received)**
The final bill is issued and the deal closes.
The weaving is **credited** net meters × the weaving's own rate per meter — this
is where the weaving's *money* position moves, having only moved *meters* at
dispatch.

Refused if the party still owes anything on that deal: a Pakki Parchi is by
definition the receipt for a completed payment cycle.

---

## Cashbook categories

Every cashbook entry carries a category, and categories are bound to the entry
type — a receipt category cannot be saved on a payment.

| Receipts | Payments |
| --- | --- |
| Against Pakki Parchi | Payment to weaving |
| Advance against dispatch | Business expense |
| Deal payment | Other payment |
| Other receipt | |

**Against Pakki Parchi** additionally links the receipt to a specific issued
bill. Choosing the bill determines the party and the deal, so a receipt against
a bill can never post to the wrong ledger. The closing payment that a deal
records when its Pakki Parchi is issued is categorised and linked automatically.

Entries the deal flow creates itself are marked `systemGenerated` and are edited
from the deal that owns them, not from the cashbook — otherwise the deal and its
postings would fall out of step. Note that a *manual* receipt against a bill also
carries a `dealId`, which is why the guard keys off `systemGenerated` rather than
off the deal link.

Filtering the cashbook by category hides the running-balance column: a running
cash balance is only meaningful across every category, and showing one over a
filtered subset would be misleading.

## How the money is kept honest

These are the decisions that matter most. Changing any of them needs care.

**Money is integer paisa, never floats.** Every amount column ends in `Paisa`
and holds a whole number (100 = Rs 1). Conversion happens only at the UI edge,
in `src/lib/money.ts`. Repeated float arithmetic drifts, and a ledger that
drifts is worthless.

**Balances are derived, never stored.** Every balance is recomputed from ledger
rows on read. A stored balance column drifts the first time an edit or a
soft-delete is missed.

```
balance = openingBalancePaisa + SUM(debitPaisa) − SUM(creditPaisa)
  > 0  they owe us   (receivable — shown green, "Dr")
  < 0  we owe them   (payable    — shown red,   "Cr")
```

The same convention applies to parties and weavings alike.

**One file writes ledger rows.** `src/lib/posting.ts` is the only module that
creates `LedgerEntry` records. Everything else goes through it.

**Edits reverse and re-post.** Changing a dispatch soft-deletes its old postings
and writes fresh ones rather than computing a delta. A wrong delta is nearly
impossible to spot months later.

**Nothing is hard-deleted.** Every financial record has `deletedAt` and every
change writes an `AuditLog` row with before/after JSON snapshots.

**Rates are snapshotted.** Each deal stores the commission and checkry rates in
force when it was settled, so changing the defaults never rewrites history.

**Bills are snapshotted.** A Pakki Parchi copies the party name, address,
weaving name and lot number at issue time. A bill in a client's hands cannot
change because a master record was edited afterwards.

**Checkry is held in thousandths of a paisa.** Rs 0.015/m is 1.5 paisa — not a
whole paisa. The rate is carried as `1500` thousandths and only the final total
is rounded, so the fraction never gets lost.

---

## Verifying it

```bash
npm run verify:flow
```

Runs the real posting code through a full deal lifecycle on a throwaway
database and asserts 12 outcomes — party balance after dispatch, commission,
checkry, rejection returning to stock, the weaving credit, cash received, and
P&L revenue and profit.

**Run this after touching anything in `posting.ts`, `rates.ts` or `money.ts`.**
It is the difference between a rounding change failing loudly here and failing
silently in the books.

```bash
npm run typecheck      # tsc --noEmit
npm run lint
npm run build
```

---

## Layout

```
prisma/schema.prisma      data model, with the conventions documented inline
src/lib/
  posting.ts              the only writer of ledger rows
  rates.ts                commission + checkry
  money.ts                paisa handling and formatting
  production.ts           warp/weft maths and stock  ← formula pending
  ledger.ts               statement building with running balances
  reports.ts              P&L and balance sheet
  deal-flags.ts           7-day reminder, 15-day overdue
  audit.ts                audit trail writer
src/app/(app)/            all signed-in pages
src/app/actions/          server actions (the only mutation path)
src/components/           UI primitives, forms, tables
scripts/verify-flow.mts   the lifecycle check
```

---

## Open items

**1 · The warp/weft formula is not implemented.**
Warp meters (`bags × weight`) and weft meters are both recorded, but the rule
that combines them into finished fabric length has not been supplied. Until it
is, **Ready Meters is typed in by hand**.

To add it: implement `computeReadyMeters()` in `src/lib/production.ts` and set
`READY_METERS_IS_AUTOMATIC = true`. The lot form switches the field to read-only
by itself and every downstream calculation picks it up, because they all read
`Lot.readyMeters`.

**2 · Commission basis needs confirming.**
The rule was given as *"1% of net meters"*, which taken literally yields meters
rather than money. It is implemented as **1% of the net meter value**. If that
is wrong, `commissionPaisa()` in `src/lib/rates.ts` is the only place to change.

**Brokers were removed.** Commission and checkry are computed and stored on the
deal at settlement, but are not paid to any tracked counterparty and are not
posted to any ledger — they exist purely as figures for the record. There is no
Broker entity, no Broker Ledger, and no broker selection anywhere in the app.

**3 · Letterhead details.**
Address, phone and email are blank until entered on the Settings page. They feed
the Pakki Parchi and every printed ledger.

**4 · Signature image.**
Save it as `public/signature.png` (SVG, WebP and JPG also work) and it appears
above the "For …" line on every Pakki Parchi. It must be **dark ink on a
transparent or white background** — bills print black-on-white, so a
white-on-black image would come out as a black block. The file is inverted
automatically for the app's dark mode and left alone for printing.

Presence is checked on the server: with no file, bills simply print a blank
signature line, and Settings shows where to put one.

> **The signature is deliberately NOT in version control** (`.gitignore` covers
> `public/signature.*`). Anyone holding that file could put the signature on a
> forged document, and git history would keep it even after a delete. Copy it
> onto each deployment by hand.
>
> To convert a light-on-dark photo or screenshot into the dark-ink-on-transparent
> form the bill needs:
>
> ```bash
> npm install --no-save sharp
> node scripts/make-signature.mjs "path/to/source.png"
> ```

---

## Printing and PDFs

There is no PDF library. `Print / PDF` opens the browser's print dialogue, and
the print stylesheet in `globals.css` strips the navigation and flattens the
page to black-on-white. What you see is what prints — no server round-trip, and
nothing to keep in sync.

Full data export (including soft-deleted rows) is on **Settings → Backup**.

---

## Database

SQLite in development, at `dev.db`. The schema deliberately avoids
provider-specific types, so moving to PostgreSQL is:

1. `npm install @prisma/adapter-pg`
2. `provider = "postgresql"` in `prisma/schema.prisma`
3. swap the adapter in `src/lib/db.ts` for `PrismaPg`
4. point `DATABASE_URL` at the server, then `npx prisma migrate dev`

Before deploying: set a real `AUTH_SECRET` (32+ chars) and change the owner
password.
