import { db } from "./db.js";
import { parseExcel, type ParsedTransaction } from "./excelParser.js";

export interface ImportSummary {
  cardId: number;
  detectedLast4: string | null;
  reportedTotal: number | null;
  parsed: number;
  inserted: number;
  duplicates: number;
  autoCategorized: number;
  months: string[];
}

function statementMonthOf(t: ParsedTransaction): string {
  // נגזר מתאריך הרכישה; אם אין תאריך — לא ידוע
  if (t.purchase_date) return t.purchase_date.slice(0, 7);
  return "unknown";
}

const insertTx = db.prepare(`
  INSERT INTO transactions
    (card_id, purchase_date, merchant_name, merchant_key, original_amount,
     original_currency, charge_amount, voucher_number, details, category_id, statement_month, profile_id)
  VALUES
    (@card_id, @purchase_date, @merchant_name, @merchant_key, @original_amount,
     @original_currency, @charge_amount, @voucher_number, @details, @category_id, @statement_month, @profile_id)
  ON CONFLICT(card_id, voucher_number) DO NOTHING
`);

const lookupCategory = db.prepare(
  "SELECT category_id FROM merchant_categories WHERE merchant_key = ?",
);

// מציאת כרטיס בתוך הפרופיל לפי 4 ספרות אחרונות, או יצירתו אוטומטית
function resolveCard(last4: string | null, profileId: number): number {
  if (last4) {
    const existing = db.prepare("SELECT id FROM cards WHERE last4 = ? AND profile_id = ?").get(last4, profileId) as
      | { id: number }
      | undefined;
    if (existing) return existing.id;
    const info = db
      .prepare("INSERT INTO cards (name, last4, profile_id) VALUES (?, ?, ?)")
      .run(`כרטיס ····${last4}`, last4, profileId);
    return Number(info.lastInsertRowid);
  }
  // אין זיהוי כרטיס בקובץ — כרטיס ברירת מחדל יחיד לפרופיל
  const fallback = db.prepare("SELECT id FROM cards WHERE last4 IS NULL AND profile_id = ?").get(profileId) as
    | { id: number }
    | undefined;
  if (fallback) return fallback.id;
  return Number(
    db.prepare("INSERT INTO cards (name, last4, profile_id) VALUES (?, NULL, ?)").run("כרטיס לא מזוהה", profileId).lastInsertRowid,
  );
}

export function importExcel(buffer: Buffer, profileId: number): ImportSummary {
  const { transactions, detectedLast4, reportedTotal } = parseExcel(buffer);
  const cardId = resolveCard(detectedLast4, profileId);

  let inserted = 0;
  let duplicates = 0;
  let autoCategorized = 0;
  const months = new Set<string>();

  const run = db.transaction(() => {
    for (const t of transactions) {
      const month = statementMonthOf(t);
      months.add(month);

      // סיווג אוטומטי מהטבלה הלומדת
      const known = lookupCategory.get(t.merchant_key) as { category_id: number } | undefined;
      const categoryId = known ? known.category_id : null;
      if (categoryId !== null) autoCategorized++;

      const res = insertTx.run({
        card_id: cardId,
        purchase_date: t.purchase_date,
        merchant_name: t.merchant_name,
        merchant_key: t.merchant_key,
        original_amount: t.original_amount,
        original_currency: t.original_currency,
        charge_amount: t.charge_amount,
        voucher_number: t.voucher_number,
        details: t.details,
        category_id: categoryId,
        statement_month: month,
        profile_id: profileId,
      });
      if (res.changes > 0) inserted++;
      else duplicates++;
    }
  });
  run();

  return {
    cardId,
    detectedLast4,
    reportedTotal,
    parsed: transactions.length,
    inserted,
    duplicates,
    autoCategorized,
    months: [...months].sort(),
  };
}
