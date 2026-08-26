// Generates a realistic multi-garage, multi-month demo dataset. Shared by the
// CLI seed script (scripts/seed.ts) and by db.ts, which calls this
// automatically the first time the app runs against an empty database (e.g.
// a fresh persistent volume on a host like Railway) so no manual step is
// needed after deploy.
import type Database from "better-sqlite3";
import { randomUUID } from "crypto";

export function seedDatabase(db: Database.Database) {
  // --- deterministic PRNG (mulberry32) -------------------------------------
  let seed = 42;
  function rand(): number {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  function pick<T>(arr: readonly T[]): T {
    return arr[Math.floor(rand() * arr.length)];
  }
  function randInt(min: number, max: number): number {
    return Math.floor(rand() * (max - min + 1)) + min;
  }
  function money(n: number): string {
    return n.toFixed(2);
  }
  function pad(n: number): string {
    return n.toString().padStart(2, "0");
  }
  function isoDate(d: Date): string {
    return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
  }

  // --- ingestion sources -----------------------------------------------------
  db.prepare(`INSERT INTO ingestion_sources (id, kind, label, auto_sync) VALUES (?,?,?,1)`).run(
    "transactions_api",
    "garagenet",
    "GarageNet"
  );
  db.prepare(`INSERT INTO ingestion_sources (id, kind, label, auto_sync) VALUES (?,?,?,1)`).run(
    "parkingbase:airport-east",
    "parkingbase",
    "ParkingBase — Airport East Lot"
  );
  db.prepare(`INSERT INTO ingestion_sources (id, kind, label, auto_sync) VALUES (?,?,?,0)`).run(
    "parkingbase:legacy-import",
    "parkingbase",
    "ParkingBase — Legacy Import (manual sync)"
  );

  // --- garages ----------------------------------------------------------------
  type GarageSeed = {
    id: string;
    displayName: string;
    timezone: string;
    totalSpaces: number;
    monthlySpaces: number;
    transientSpaces: number;
    hotelSpaces: number;
    burdenRate: number;
    hotelTaxRate: number;
    source: string;
    monthlyRevenueMode: "manual" | "ingested";
    hasHotel: boolean;
  };

  const garages: GarageSeed[] = [
    {
      id: "gar-midtown",
      displayName: "Midtown Garage",
      timezone: "America/New_York",
      totalSpaces: 320,
      monthlySpaces: 140,
      transientSpaces: 150,
      hotelSpaces: 30,
      burdenRate: 1.22,
      hotelTaxRate: 0.08,
      source: "transactions_api",
      monthlyRevenueMode: "manual",
      hasHotel: true,
    },
    {
      id: "gar-riverfront",
      displayName: "Riverfront Deck",
      timezone: "America/New_York",
      totalSpaces: 210,
      monthlySpaces: 90,
      transientSpaces: 100,
      hotelSpaces: 20,
      burdenRate: 1.15,
      hotelTaxRate: 0.08,
      source: "transactions_api",
      monthlyRevenueMode: "manual",
      hasHotel: true,
    },
    {
      id: "gar-downtown-primary",
      displayName: "Downtown Plaza",
      timezone: "America/Chicago",
      totalSpaces: 400,
      monthlySpaces: 160,
      transientSpaces: 200,
      hotelSpaces: 40,
      burdenRate: 1.3,
      hotelTaxRate: 0.075,
      source: "transactions_api",
      monthlyRevenueMode: "manual",
      hasHotel: true,
    },
    {
      id: "gar-downtown-secondary",
      displayName: "Downtown Plaza — Valet Overflow (ParkingBase)",
      timezone: "America/Chicago",
      totalSpaces: 60,
      monthlySpaces: 0,
      transientSpaces: 60,
      hotelSpaces: 0,
      burdenRate: 1.0,
      hotelTaxRate: 0.075,
      source: "parkingbase:airport-east",
      monthlyRevenueMode: "ingested",
      hasHotel: false,
    },
  ];

  const insertGarage = db.prepare(
    `INSERT INTO garages (id, display_name, timezone, total_spaces, monthly_spaces, transient_spaces, hotel_spaces, burden_rate, hotel_tax_rate)
     VALUES (@id, @displayName, @timezone, @totalSpaces, @monthlySpaces, @transientSpaces, @hotelSpaces, @burdenRate, @hotelTaxRate)`
  );
  for (const g of garages) insertGarage.run(g);

  // garage_identifiers: give downtown-secondary a ParkingBase upstream identity
  db.prepare(
    `INSERT INTO garage_identifiers (id, garage_id, source_id, upstream_identifier) VALUES (?,?,?,?)`
  ).run(randomUUID(), "gar-downtown-secondary", "parkingbase:airport-east", "PB-LOT-9042");

  // link downtown-secondary under downtown-primary (non-destructive group)
  db.prepare(
    `INSERT INTO garage_links (id, primary_garage_id, secondary_garage_id) VALUES (?,?,?)`
  ).run(randomUUID(), "gar-downtown-primary", "gar-downtown-secondary");

  // --- hotels -------------------------------------------------------------
  type HotelSeed = { id: string; garageId: string; accountNumber: string; hotelName: string };
  const hotels: HotelSeed[] = [
    { id: "hotel-1", garageId: "gar-midtown", accountNumber: "H-1001", hotelName: "The Ashcombe Hotel" },
    { id: "hotel-2", garageId: "gar-midtown", accountNumber: "H-1002", hotelName: "Midtown Suites & Spa" },
    { id: "hotel-3", garageId: "gar-riverfront", accountNumber: "H-2001", hotelName: "Riverfront Grand Hotel" },
    { id: "hotel-4", garageId: "gar-downtown-primary", accountNumber: "H-3001", hotelName: "Plaza Executive Inn" },
  ];
  const insertHotel = db.prepare(
    `INSERT INTO hotels (id, garage_id, account_number, hotel_name, contact_name, contact_email, billing_address_1, payment_terms, active)
     VALUES (@id, @garageId, @accountNumber, @hotelName, @contactName, @contactEmail, @billingAddress1, 'Net 30', 1)`
  );
  for (const h of hotels) {
    insertHotel.run({
      ...h,
      contactName: "Accounts Payable",
      contactEmail: `ap@${h.hotelName.toLowerCase().replace(/[^a-z]+/g, "")}.com`,
      billingAddress1: "1 Hotel Plaza",
    });
  }

  // --- transactions_fact generation ----------------------------------------
  const RATE_NAMES = ["Standard Daily", "Early Bird", "Weekend Special", "Event Rate", "Validated Parking"];
  const CONTRACT_TYPES = ["Standard Monthly", "Reserved Monthly", "Corporate Monthly"];
  const ONLINE_PROVIDERS = ["SpotHero", "ParkWhiz", "Way.com", "BestParking", "ParkMe", "Parkopedia", "On-Air-Parking", "Park-n-Save"];
  const CARD_BRANDS = ["visa", "mc", "amex", "discover"];

  const insertTxn = db.prepare(`
    INSERT INTO transactions_fact (
      id, source_id, source_key, garage_id, business_date, payment_bd_source, entry_type,
      discount_name, contract_type, provider, payment_method, card_brand,
      is_cash, is_credit_card, is_charge, total_amount, reservation_value, tax_amount, cc_fee_amount, tip_amount,
      is_void, is_zero, is_no_charge, is_activity, is_paid, counts_as_revenue,
      vehicle_type, account_number, entry_timestamp_utc, exit_timestamp_utc, payment_timestamp_utc,
      entry_date, exit_date, payment_date
    ) VALUES (
      @id, @sourceId, @sourceKey, @garageId, @businessDate, @paymentBdSource, @entryType,
      @discountName, @contractType, @provider, @paymentMethod, @cardBrand,
      @isCash, @isCreditCard, @isCharge, @totalAmount, @reservationValue, @taxAmount, @ccFeeAmount, @tipAmount,
      @isVoid, @isZero, @isNoCharge, @isActivity, @isPaid, @countsAsRevenue,
      @vehicleType, @accountNumber, @entryTimestampUtc, @exitTimestampUtc, @paymentTimestampUtc,
      @entryDate, @exitDate, @paymentDate
    )
  `);

  function taxFor(total: number, rate = 0.08): number {
    return Math.round(total * (rate / (1 + rate)) * 100) / 100; // tax-inclusive
  }
  function ccFeeFor(total: number): number {
    return Math.round((total * 0.029 + 0.3) * 100) / 100;
  }

  let txnCounter = 0;
  function nextSourceKey(prefix: string): string {
    txnCounter += 1;
    return `${prefix}-${txnCounter}`;
  }

  function makePaymentMethod(): { method: "cash" | "credit_card" | "charge"; isCash: number; isCC: number; isCharge: number; cardBrand: string | null } {
    const r = rand();
    if (r < 0.35) return { method: "cash", isCash: 1, isCC: 0, isCharge: 0, cardBrand: null };
    if (r < 0.9) return { method: "credit_card", isCash: 0, isCC: 1, isCharge: 0, cardBrand: pick(CARD_BRANDS) };
    return { method: "charge", isCash: 0, isCC: 0, isCharge: 1, cardBrand: null };
  }

  const START = new Date(Date.UTC(2026, 4, 1)); // May 1, 2026
  const END = new Date(Date.UTC(2026, 7, 25)); // Aug 25, 2026 (matches "today")

  const monthlyParkerNames = [
    "A. Nguyen", "B. Carter", "C. Ibrahim", "D. Martinez", "E. Whitfield", "F. Osei",
    "G. Petrova", "H. Alvarez", "I. Kowalski", "J. Reyes", "K. Thibodeaux", "L. Mensah",
  ];

  const insertShift = db.prepare(`
    INSERT INTO shift_report_daily (
      garage_id, business_date, tickets_activity, tickets_paid, tickets_void, tickets_zero, tickets_no_charge,
      tickets_transient, tickets_monthly, tickets_misc, gross_revenue, net_revenue, gross_cash, gross_cc, gross_charge,
      tax_total, cc_fee_total, tips_total, business_rules_version
    ) VALUES (
      @garageId, @businessDate, @ticketsActivity, @ticketsPaid, @ticketsVoid, @ticketsZero, @ticketsNoCharge,
      @ticketsTransient, @ticketsMonthly, @ticketsMisc, @grossRevenue, @netRevenue, @grossCash, @grossCc, @grossCharge,
      @taxTotal, @ccFeeTotal, @tipsTotal, 3
    )
  `);

  const insertDeposit = db.prepare(
    `INSERT INTO deposit_entries (id, garage_id, business_date, deposited_amount, deposit_number, supervisor) VALUES (?,?,?,?,?,?)`
  );
  const insertExpense = db.prepare(`
    INSERT INTO garage_daily_expense (garage_id, business_date, payroll_hourly_rate, payroll_hours, payroll_total, operating_expenses, notes)
    VALUES (@garageId, @businessDate, @rate, @hours, @payrollTotal, @opex, @notes)
  `);
  const insertMonthlyParker = db.prepare(
    `INSERT INTO monthly_parker_payments (id, garage_id, payment_bd_source, parker_name, contract_type, amount, is_correction)
     VALUES (?,?,?,?,?,?,0)`
  );

  const txn = db.transaction(() => {
    for (const g of garages) {
      const isSecondary = g.id === "gar-downtown-secondary";
      let cumulativeCashByMonth = new Map<string, number>();

      for (let d = new Date(START); d <= END; d.setUTCDate(d.getUTCDate() + 1)) {
        const businessDate = isoDate(d);
        const monthKey = businessDate.slice(0, 7);
        const dow = d.getUTCDay(); // 0=Sun
        const weekendFactor = dow === 0 || dow === 6 ? 0.7 : 1.0;
        const eventDay = rand() < 0.05;

        const baseVolume = isSecondary ? 25 : g.totalSpaces / 2.6;
        const transientCount = Math.max(5, Math.round(baseVolume * weekendFactor * (0.85 + rand() * 0.3) * (eventDay ? 1.4 : 1)));

        let ticketsActivity = 0,
          ticketsPaid = 0,
          ticketsVoid = 0,
          ticketsZero = 0,
          ticketsNoCharge = 0,
          ticketsTransient = 0,
          ticketsMonthly = 0,
          ticketsMisc = 0;
        let grossRevenue = 0,
          netRevenue = 0,
          grossCash = 0,
          grossCc = 0,
          grossCharge = 0,
          taxTotal = 0,
          ccFeeTotal = 0,
          tipsTotal = 0;
        let dailyRevenueCollected = 0,
          dailyCcTotal = 0;

        // --- transient tickets (walk-up + online) ---
        for (let i = 0; i < transientCount; i++) {
          ticketsActivity++;
          const isOnline = rand() < 0.22;
          const provider = isOnline ? pick(ONLINE_PROVIDERS) : null;
          const isVoid = rand() < 0.015;
          const isNoCharge = !isVoid && rand() < 0.01;
          const isZero = !isVoid && !isNoCharge && rand() < 0.008;

          const baseRate = 12 + rand() * 28;
          const total = isZero || isNoCharge ? 0 : Math.round(baseRate * 100) / 100;
          const reservationValue = isOnline && !isZero && !isNoCharge ? Math.round((total * (1.12 + rand() * 0.2)) * 100) / 100 : null;

          const pm = makePaymentMethod();
          const tax = total > 0 ? taxFor(total) : 0;
          const ccFee = pm.method === "credit_card" && total > 0 ? ccFeeFor(total) : 0;
          const tip = pm.method !== "cash" && rand() < 0.1 ? Math.round(rand() * 5 * 100) / 100 : 0;

          const entryHour = randInt(0, 23);
          const durationHrs = 1 + rand() * 7;
          const entryTs = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), entryHour));
          const exitTs = new Date(entryTs.getTime() + durationHrs * 3600 * 1000);

          insertTxn.run({
            id: randomUUID(),
            sourceId: g.source,
            sourceKey: nextSourceKey("txn"),
            garageId: g.id,
            businessDate,
            paymentBdSource: businessDate,
            entryType: "transient_ticket",
            discountName: RATE_NAMES[i % RATE_NAMES.length],
            contractType: null,
            provider,
            paymentMethod: pm.method,
            cardBrand: pm.cardBrand,
            isCash: pm.isCash,
            isCreditCard: pm.isCC,
            isCharge: pm.isCharge,
            totalAmount: money(total),
            reservationValue: reservationValue !== null ? money(reservationValue) : null,
            taxAmount: money(tax),
            ccFeeAmount: money(ccFee),
            tipAmount: money(tip),
            isVoid: isVoid ? 1 : 0,
            isZero: isZero ? 1 : 0,
            isNoCharge: isNoCharge ? 1 : 0,
            isActivity: 1,
            isPaid: !isVoid && !isNoCharge && total > 0 ? 1 : 0,
            countsAsRevenue: isVoid ? 0 : 1,
            vehicleType: rand() < 0.05 ? "OVERSIZE" : "STANDARD",
            accountNumber: null,
            entryTimestampUtc: entryTs.toISOString(),
            exitTimestampUtc: exitTs.toISOString(),
            paymentTimestampUtc: exitTs.toISOString(),
            entryDate: businessDate,
            exitDate: businessDate,
            paymentDate: businessDate,
          });

          if (isVoid) {
            ticketsVoid++;
            continue;
          }
          ticketsTransient++;
          if (isZero) ticketsZero++;
          if (isNoCharge) ticketsNoCharge++;
          if (!isNoCharge && total > 0) ticketsPaid++;

          grossRevenue += total;
          netRevenue += total - ccFee;
          taxTotal += tax;
          ccFeeTotal += ccFee;
          tipsTotal += tip;
          if (pm.method === "cash") grossCash += total;
          if (pm.method === "credit_card") grossCc += total;
          if (pm.method === "charge") grossCharge += total;

          dailyRevenueCollected += total;
          if (pm.method === "credit_card" || pm.method === "charge") dailyCcTotal += total;
        }

        // --- monthly tickets: only ingested-mode garages create transactions_fact rows ---
        const monthlyCount = isSecondary ? 0 : Math.round((g.monthlySpaces / 30) * (0.9 + rand() * 0.2));
        if (g.monthlyRevenueMode === "ingested") {
          for (let i = 0; i < monthlyCount; i++) {
            ticketsActivity++;
            ticketsTransient += 0;
            ticketsMonthly++;
            ticketsPaid++;
            const monthlyRate = 180 + rand() * 60;
            const total = Math.round((monthlyRate / 30) * 100) / 100;
            insertTxn.run({
              id: randomUUID(),
              sourceId: g.source,
              sourceKey: nextSourceKey("txn"),
              garageId: g.id,
              businessDate,
              paymentBdSource: businessDate,
              entryType: "monthly_ticket",
              discountName: null,
              contractType: pick(CONTRACT_TYPES),
              provider: null,
              paymentMethod: "credit_card",
              cardBrand: pick(CARD_BRANDS),
              isCash: 0,
              isCreditCard: 1,
              isCharge: 0,
              totalAmount: money(total),
              reservationValue: null,
              taxAmount: money(0),
              ccFeeAmount: money(ccFeeFor(total)),
              tipAmount: "0.00",
              isVoid: 0,
              isZero: 0,
              isNoCharge: 0,
              isActivity: 1,
              isPaid: 1,
              countsAsRevenue: 1,
              vehicleType: "STANDARD",
              accountNumber: null,
              entryTimestampUtc: new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 7)).toISOString(),
              exitTimestampUtc: new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 18)).toISOString(),
              paymentTimestampUtc: new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 7)).toISOString(),
              entryDate: businessDate,
              exitDate: businessDate,
              paymentDate: businessDate,
            });
            grossRevenue += total;
            netRevenue += total;
            grossCc += total;
            ccFeeTotal += ccFeeFor(total);
            dailyRevenueCollected += total;
            dailyCcTotal += total;
          }
        } else {
          // manual ledger: one payment per active monthly parker, roughly monthly (on the 1st +/- few days)
          if (d.getUTCDate() <= 5) {
            const parkerCount = Math.round(g.monthlySpaces * (0.85 + rand() * 0.1));
            for (let i = 0; i < parkerCount; i++) {
              const amount = 190 + rand() * 50;
              insertMonthlyParker.run(
                randomUUID(),
                g.id,
                businessDate,
                monthlyParkerNames[i % monthlyParkerNames.length] + ` #${i + 1}`,
                pick(CONTRACT_TYPES),
                money(amount)
              );
            }
          }
        }

        // --- hotel / charge tickets ---
        if (g.hasHotel && !isSecondary) {
          const hotelAccounts = hotels.filter((h) => h.garageId === g.id);
          const hotelTxnCount = randInt(3, 10);
          for (let i = 0; i < hotelTxnCount; i++) {
            ticketsActivity++;
            const hotel = pick(hotelAccounts);
            const stayDays = randInt(1, 3);
            const entryTs = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), randInt(6, 22)));
            const exitTs = new Date(entryTs.getTime() + stayDays * 24 * 3600 * 1000);
            const dailyRate = 22 + rand() * 10;
            const total = Math.round(dailyRate * stayDays * 100) / 100;
            const tax = taxFor(total, g.hotelTaxRate);
            insertTxn.run({
              id: randomUUID(),
              sourceId: g.source,
              sourceKey: nextSourceKey("txn"),
              garageId: g.id,
              businessDate,
              paymentBdSource: businessDate,
              entryType: "charge_ticket",
              discountName: null,
              contractType: null,
              provider: null,
              paymentMethod: "charge",
              cardBrand: null,
              isCash: 0,
              isCreditCard: 0,
              isCharge: 1,
              totalAmount: money(total),
              reservationValue: null,
              taxAmount: money(tax),
              ccFeeAmount: "0.00",
              tipAmount: "0.00",
              isVoid: 0,
              isZero: 0,
              isNoCharge: 0,
              isActivity: 1,
              isPaid: 1,
              countsAsRevenue: 1,
              vehicleType: rand() < 0.08 ? "VAN" : "STANDARD",
              accountNumber: hotel.accountNumber,
              entryTimestampUtc: entryTs.toISOString(),
              exitTimestampUtc: exitTs.toISOString(),
              paymentTimestampUtc: exitTs.toISOString(),
              entryDate: businessDate,
              exitDate: isoDate(exitTs),
              paymentDate: isoDate(exitTs),
            });
            ticketsMisc += 0;
            grossRevenue += total;
            netRevenue += total; // hotel/source rows: net basis differs per report; base rollup only removes cc fee (0 here)
            grossCharge += total;
            taxTotal += tax;
            dailyRevenueCollected += total;
            dailyCcTotal += total; // charge counted with CC in deposit recap cc bucket
          }
        }

        // --- misc account tickets ---
        const miscCount = randInt(0, 3);
        for (let i = 0; i < miscCount; i++) {
          ticketsActivity++;
          ticketsMisc++;
          const total = Math.round((5 + rand() * 20) * 100) / 100;
          const pm = makePaymentMethod();
          insertTxn.run({
            id: randomUUID(),
            sourceId: g.source,
            sourceKey: nextSourceKey("txn"),
            garageId: g.id,
            businessDate,
            paymentBdSource: businessDate,
            entryType: "misc_account",
            discountName: null,
            contractType: null,
            provider: null,
            paymentMethod: pm.method,
            cardBrand: pm.cardBrand,
            isCash: pm.isCash,
            isCreditCard: pm.isCC,
            isCharge: pm.isCharge,
            totalAmount: money(total),
            reservationValue: null,
            taxAmount: "0.00",
            ccFeeAmount: pm.method === "credit_card" ? money(ccFeeFor(total)) : "0.00",
            tipAmount: "0.00",
            isVoid: 0,
            isZero: 0,
            isNoCharge: 0,
            isActivity: 1,
            isPaid: 1,
            countsAsRevenue: 1,
            vehicleType: "STANDARD",
            accountNumber: null,
            entryTimestampUtc: new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), randInt(6, 22))).toISOString(),
            exitTimestampUtc: new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), randInt(6, 22) + 1)).toISOString(),
            paymentTimestampUtc: new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), randInt(6, 22))).toISOString(),
            entryDate: businessDate,
            exitDate: businessDate,
            paymentDate: businessDate,
          });
          grossRevenue += total;
          netRevenue += total - (pm.method === "credit_card" ? ccFeeFor(total) : 0);
          if (pm.method === "cash") grossCash += total;
          if (pm.method === "credit_card") {
            grossCc += total;
            ccFeeTotal += ccFeeFor(total);
          }
          if (pm.method === "charge") grossCharge += total;
          dailyRevenueCollected += total;
          if (pm.method === "credit_card" || pm.method === "charge") dailyCcTotal += total;
        }

        ticketsPaid = Math.max(ticketsPaid, 0);

        insertShift.run({
          garageId: g.id,
          businessDate,
          ticketsActivity,
          ticketsPaid,
          ticketsVoid,
          ticketsZero,
          ticketsNoCharge,
          ticketsTransient,
          ticketsMonthly,
          ticketsMisc,
          grossRevenue: money(grossRevenue),
          netRevenue: money(netRevenue),
          grossCash: money(grossCash),
          grossCc: money(grossCc),
          grossCharge: money(grossCharge),
          taxTotal: money(taxTotal),
          ccFeeTotal: money(ccFeeTotal),
          tipsTotal: money(tipsTotal),
        });

        // --- deposit recap: running cash balance resets monthly ---
        if (d.getUTCDate() === 1) cumulativeCashByMonth.set(monthKey, 0);
        const dailyCash = dailyRevenueCollected - dailyCcTotal;
        const prevCum = cumulativeCashByMonth.get(monthKey) ?? 0;
        const newCum = prevCum + dailyCash;
        cumulativeCashByMonth.set(monthKey, newCum);

        // Deposit most of the owed cash same-day, occasionally lag a day or two (creates realistic outstanding balance)
        const depositRate = rand() < 0.85 ? 1.0 : rand() * 0.6;
        const deposited = Math.max(0, Math.round(dailyCash * depositRate * 100) / 100);
        if (deposited > 0) {
          insertDeposit.run(randomUUID(), g.id, businessDate, money(deposited), `DEP-${g.id}-${businessDate}`, pick(["J. Alvarez", "M. Chen", "R. Douglas", "T. Okafor"]));
        }

        // --- daily expenses (skip a few random days to exercise "no data" nulls) ---
        if (rand() > 0.04) {
          const hours = isSecondary ? randInt(8, 16) : randInt(24, 60);
          const rate = 16 + rand() * 6;
          const opex = 40 + rand() * 180;
          insertExpense.run({
            garageId: g.id,
            businessDate,
            rate: Math.round(rate * 100) / 100,
            hours,
            payrollTotal: money(rate * hours),
            opex: money(opex),
            notes: eventDay ? "Extra staffing for event" : null,
          });
        }
      }

      // --- budget config: one per month present in range ---
      for (let m = new Date(START); m <= END; m.setUTCMonth(m.getUTCMonth() + 1)) {
        const monthKey = isoDate(m).slice(0, 7);
        db.prepare(
          `INSERT INTO garage_budget_config (
            garage_id, month, online_target, transient_target, monthly_target, hotel_target, total_target,
            online_gross_rate_target, online_net_rate_target, transient_gross_rate_target, transient_net_rate_target,
            monthly_gross_rate_target, monthly_net_rate_target, hotel_gross_rate_target, hotel_net_rate_target
          ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`
        ).run(
          g.id,
          monthKey,
          money(3000 + rand() * 1500),
          money(9000 + rand() * 3000),
          money(g.monthlySpaces * 195),
          g.hasHotel ? money(4000 + rand() * 1500) : null,
          money(20000 + rand() * 6000),
          money(28 + rand() * 4),
          money(24 + rand() * 3),
          money(20 + rand() * 4),
          money(17 + rand() * 3),
          money(6.2 + rand()),
          money(6.2 + rand()),
          g.hasHotel ? money(24 + rand() * 3) : null,
          g.hasHotel ? money(22 + rand() * 3) : null
        );
      }
    }
  });

  txn();

  // --- a sample hotel invoice already generated, to exercise invoice lifecycle ---
  const sampleHotel = hotels[0];
  const periodStart = "2026-07-01";
  const periodEnd = "2026-07-31";
  const rows = db
    .prepare(
      `SELECT vehicle_type as vt, total_amount as amt, tax_amount as tax, entry_timestamp_utc as entry, exit_timestamp_utc as exitT
       FROM transactions_fact
       WHERE garage_id = ? AND account_number = ? AND entry_type='charge_ticket' AND is_void=0
         AND business_date BETWEEN ? AND ?`
    )
    .all(sampleHotel.garageId, sampleHotel.accountNumber, periodStart, periodEnd) as any[];

  const byClass = new Map<string, { qty: number; amount: number }>();
  for (const r of rows) {
    const vt = !r.vt || ["STANDARD", "REGULAR", "NORMAL"].includes(r.vt) ? "STANDARD" : r.vt;
    const entry = new Date(r.entry);
    const exit = new Date(r.exitT);
    const billableDays = Math.max(1, Math.ceil((exit.getTime() - entry.getTime()) / (24 * 3600 * 1000)));
    const cur = byClass.get(vt) ?? { qty: 0, amount: 0 };
    cur.qty += billableDays;
    cur.amount += parseFloat(r.amt);
    byClass.set(vt, cur);
  }
  const lineItems = Array.from(byClass.entries()).map(([vehicleType, v]) => ({
    vehicleType,
    quantity: v.qty,
    amount: Math.round(v.amount * 100) / 100,
    unitPrice: Math.round((v.amount / v.qty) * 100) / 100,
  }));
  const subtotal = lineItems.reduce((s, l) => s + l.amount, 0);
  db.prepare(
    `INSERT INTO hotel_invoices (id, hotel_id, invoice_number, period_start, period_end, line_items_json, car_count, subtotal, total_due, terms, due_date, status)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`
  ).run(
    randomUUID(),
    sampleHotel.id,
    "INV-2026-07-1001",
    periodStart,
    periodEnd,
    JSON.stringify(lineItems),
    lineItems.reduce((s, l) => s + l.quantity, 0),
    money(subtotal),
    money(subtotal),
    "Net 30",
    "2026-08-30",
    "sent"
  );

  const txnCount = (db.prepare("SELECT COUNT(*) c FROM transactions_fact").get() as any).c;
  const shiftCount = (db.prepare("SELECT COUNT(*) c FROM shift_report_daily").get() as any).c;
  return { garages: garages.length, transactions: txnCount, shiftRows: shiftCount };
}
