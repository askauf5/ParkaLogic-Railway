# Parkalogic Reporting Platform

A working demo implementation of the system described in *Parkalogic Reporting
System — Query Logic and Business Rules*: financial, operational, occupancy,
transient, and hotel-invoice reporting for parking garages.

Stack: **Next.js 16 (App Router) + TypeScript + SQLite (better-sqlite3) + Tailwind**,
running entirely locally — no external services required.

## Quick start

```bash
npm install
npm run seed     # generates ~45k realistic transactions across 4 garages, May–Aug 2026
npm run dev       # http://localhost:3000
```

Re-running `npm run seed` wipes and regenerates `data/parkalogic.db` from scratch
(deterministic — same data every time). A pre-seeded database is already included
in `data/parkalogic.db`, so you can skip the seed step and go straight to `npm run dev`.

## What's implemented

Every section of the source document has a working report, backed by real
calculation logic (not mocked numbers) against the seeded transaction data:

| Doc section | Feature | Where |
|---|---|---|
| 2 | Shift Report (daily rollup, ticket counts, revenue calcs, grand totals, rate/payment breakdown, recomputation) | `/shift-report`, `src/lib/parkalogic/reports/shiftReport.ts` |
| 3 | Monthly Revenue & Expense Summary (revenue by source, expense merge, daily grid, monthly-parker ledger merge) | `/monthly-summary`, `reports/monthlySummary.ts` |
| 4 | Extended Monthly Summary (revenue by ticket source, budget variance, rate comparisons, day-of-week traffic) | `/extended-summary`, `reports/extendedSummary.ts` |
| 5 | Deposit Recap (running cash balance, CC/provider breakdown with % share) | `/deposit-recap`, `reports/depositRecap.ts` |
| 6 | Occupancy Report (hourly time slots, 6am business-day convention, vehicle presence sweep-line) | `/occupancy`, `reports/occupancy.ts` |
| 7 | Daily Expense Management (per-day entry, weighted avg rate, bulk entry) | `/expenses`, `expenses.ts` |
| 8 | Garage Configuration (budget targets, facility space configuration) | `/garages`, `garages.ts` |
| 9 | Source-Aware Ingestion & Linked Garages (source registry, non-destructive linking, scope resolution) | `/garages`, `transactions/sources/registry.ts`, `garageLinks.ts` |
| 10 | Transient Breakdown (rate/duration summary, daily/weekday/hourly views) | `/transient-breakdown`, `reports/transientBreakdown.ts` |
| 11 | Hotel Accounts & Invoice Logic (charge eligibility, billable days, tax-inclusive rounding, PDF generation, invoice lifecycle) | `/hotels`, `reports/hotelInvoices.ts`, `pdf/hotelInvoicePdf.ts` |
| 12 | Report Table Customization (localStorage column order/visibility, working vs. saved state) | `hooks/useColumnConfig.ts`, `components/ColumnCustomizer.tsx` |

## Seeded data

`scripts/seed.ts` generates a deterministic dataset:

- **4 garage rows / 3 physical facilities** — Midtown Garage and Riverfront Deck
  are standalone GarageNet garages; Downtown Plaza is a **linked group**: a
  GarageNet primary plus a ParkingBase secondary ("Valet Overflow"), demonstrating
  non-destructive garage linking end-to-end.
- **~45,000 transactions** across May 1 – Aug 25, 2026: walk-up transient, online
  (via 8 known providers, using reservation-value pricing), monthly passes (split
  between the manual CRM ledger and ingested `monthly_ticket` facts, per garage,
  to exercise the merge logic in 3.6), hotel/charge tickets, and misc payments.
- Realistic noise: void/zero/no-charge tickets, weekend traffic dips, occasional
  event-day spikes, partial cash deposits (to produce a non-zero Deposit Recap
  balance), and days with no expense entry (to exercise the "no data" vs "zero"
  null-handling rule in 7.2/3.3).
- 4 hotel accounts with a sample invoice-ready charge history.

## Deploying (e.g. Railway)

The app seeds itself automatically the first time it runs against an empty
database — there's no manual seed step required after deploy. The only thing
a host needs to provide is a **persistent volume** mounted somewhere, with a
`DATA_DIR` environment variable pointing at it (see `.env.example`). Without
that, an ephemeral host will wipe the database on every restart/redeploy.

On Railway: create the project from this repo, add a Volume to the service
(e.g. mounted at `/data`), set the environment variable `DATA_DIR=/data`, and
deploy — Railway auto-detects the `build`/`start` scripts and injects `PORT`,
which `next start` already respects.

## Notes on interpretation

A few places in the source doc describe business rules at a level that maps
directly to SQL/behavior; a few required a judgment call, documented inline
where they occur:

- **Deposit Recap's cash math is scoped to `transactions_fact` only.** Section
  5.1 lists its data source as transactions grouped by business date; unlike the
  Monthly Summary (3.6), it never cites `monthly_parker_payments`. Manual ledger
  monthly payments don't move through a booth cash drawer, so they're shown
  informationally in the "Monthly" column but excluded from the cash-owed
  calculation — otherwise the report would show manually-recorded revenue as
  perpetually "undeposited."
- **PDF storage** follows 11.4 literally: local dev writes to `data/.local-blob/`
  standing in for production's private Vercel Blob storage.
- **Timezone conversion** (6.1, 6.2) uses a small `Intl.DateTimeFormat`-based
  offset helper (`lib/parkalogic/tz.ts`) rather than a third-party tz library,
  since Node's built-in `Intl` already carries the IANA database.

## Project layout

```
src/lib/parkalogic/        business logic (DB-adjacent, no React)
  schema.sql                SQLite schema mirroring the doc's table list (1.1)
  db.ts                     connection singleton
  money.ts                  safe decimal (cents-based) arithmetic
  garages.ts, expenses.ts, garageLinks.ts
  transactions/sources/registry.ts
  reports/*.ts              one file per report section (2–6, 10, 11)
  pdf/hotelInvoicePdf.ts
src/app/api/                route handlers, one per report/action
src/app/*/page.tsx          one page per report
src/hooks/useColumnConfig.ts, src/components/ColumnCustomizer.tsx  (section 12)
scripts/seed.ts             deterministic data generator
```
