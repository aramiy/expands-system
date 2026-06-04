import * as XLSX from "xlsx";

export interface ParsedTransaction {
  purchase_date: string; // ISO yyyy-mm-dd
  merchant_name: string;
  merchant_key: string;
  original_amount: number | null;
  original_currency: string | null;
  charge_amount: number;
  voucher_number: string | null;
  details: string | null;
}

export interface ParseResult {
  transactions: ParsedTransaction[];
  detectedLast4: string | null;
  reportedTotal: number | null; // "סה"כ לחיוב החודש" אם נמצא
}

// מילות מפתח לזיהוי עמודות (תומך בפורמטים שונים בין כרטיסים)
const COLUMN_KEYWORDS: Record<keyof ColumnMap, string[]> = {
  date: ["תאריך רכישה", "תאריך עסקה", "תאריך"],
  merchant: ["שם בית עסק", "שם בית העסק", "בית עסק", "תיאור"],
  originalAmount: ["סכום עסקה", "סכום העסקה"],
  originalCurrency: ["מטבע עסקה"],
  chargeAmount: ["סכום חיוב", "סכום החיוב", "סכום לחיוב"],
  chargeCurrency: ["מטבע חיוב"],
  voucher: ["מס' שובר", "מספר שובר", "אסמכתא", "שובר"],
  details: ["פירוט נוסף", "הערות", "פירוט"],
};

interface ColumnMap {
  date: number;
  merchant: number;
  originalAmount: number;
  originalCurrency: number;
  chargeAmount: number;
  chargeCurrency: number;
  voucher: number;
  details: number;
}

function normalizeMerchant(name: string): string {
  return name.replace(/\s+/g, " ").trim().toLowerCase();
}

function cellText(v: unknown): string {
  if (v === null || v === undefined) return "";
  return String(v).replace(/\s+/g, " ").trim();
}

function parseNumber(v: unknown): number | null {
  if (v === null || v === undefined || v === "") return null;
  if (typeof v === "number") return v;
  const cleaned = String(v).replace(/[^\d.,-]/g, "").replace(/,/g, "");
  if (cleaned === "" || cleaned === "-") return null;
  const n = Number(cleaned);
  return Number.isNaN(n) ? null : n;
}

// המרת תאריך מתא Excel (יכול להיות serial number או מחרוזת dd.mm.yy) ל-ISO
function parseDate(v: unknown): string | null {
  if (v === null || v === undefined || v === "") return null;
  if (typeof v === "number") {
    const d = XLSX.SSF.parse_date_code(v);
    if (d) return `${d.y.toString().padStart(4, "0")}-${String(d.m).padStart(2, "0")}-${String(d.d).padStart(2, "0")}`;
  }
  const s = String(v).trim();
  const m = s.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{2,4})$/);
  if (m) {
    let [, d, mo, y] = m;
    if (y.length === 2) y = "20" + y;
    return `${y}-${mo.padStart(2, "0")}-${d.padStart(2, "0")}`;
  }
  return null;
}

function findColumns(rows: unknown[][]): { headerRow: number; cols: ColumnMap } | null {
  for (let r = 0; r < Math.min(rows.length, 30); r++) {
    const row = rows[r].map((c) => cellText(c));
    const cols: Partial<ColumnMap> = {};
    for (const key of Object.keys(COLUMN_KEYWORDS) as (keyof ColumnMap)[]) {
      const idx = row.findIndex((cell) =>
        COLUMN_KEYWORDS[key].some((kw) => cell === kw || cell.includes(kw)),
      );
      if (idx >= 0) cols[key] = idx;
    }
    // שורת כותרת חוקית חייבת לכלול לפחות בית עסק וסכום חיוב
    if (cols.merchant !== undefined && cols.chargeAmount !== undefined) {
      return {
        headerRow: r,
        cols: {
          date: cols.date ?? -1,
          merchant: cols.merchant,
          originalAmount: cols.originalAmount ?? -1,
          originalCurrency: cols.originalCurrency ?? -1,
          chargeAmount: cols.chargeAmount,
          chargeCurrency: cols.chargeCurrency ?? -1,
          voucher: cols.voucher ?? -1,
          details: cols.details ?? -1,
        },
      };
    }
  }
  return null;
}

export function parseExcel(buffer: Buffer): ParseResult {
  const wb = XLSX.read(buffer, { type: "buffer", cellDates: false });
  const sheet = wb.Sheets[wb.SheetNames[0]];
  const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, raw: true, defval: null });

  const found = findColumns(rows);
  if (!found) {
    throw new Error("לא זוהתה טבלת עסקאות בקובץ (לא נמצאו עמודות 'שם בית עסק' / 'סכום חיוב').");
  }
  const { headerRow, cols } = found;

  // זיהוי 4 ספרות אחרונות של הכרטיס מהשורות העליונות
  let detectedLast4: string | null = null;
  for (let r = 0; r < headerRow; r++) {
    for (const cell of rows[r]) {
      const m = cellText(cell).match(/\b(\d{4})\b/);
      if (m) detectedLast4 = m[1];
    }
  }

  const get = (row: unknown[], idx: number) => (idx >= 0 ? row[idx] : null);
  const transactions: ParsedTransaction[] = [];
  let reportedTotal: number | null = null;

  for (let r = headerRow + 1; r < rows.length; r++) {
    const row = rows[r];
    const rowText = row.map((c) => cellText(c)).join(" ");

    // שורת סיכום
    if (rowText.includes("סה") && rowText.includes("לחיוב")) {
      const nums = row.map((c) => parseNumber(c)).filter((n): n is number => n !== null);
      if (nums.length) reportedTotal = Math.max(...nums);
      continue;
    }

    const merchant = cellText(get(row, cols.merchant));
    const charge = parseNumber(get(row, cols.chargeAmount));
    if (!merchant || charge === null) continue; // דילוג על שורות ריקות/לא תקינות

    transactions.push({
      purchase_date: parseDate(get(row, cols.date)) ?? "",
      merchant_name: merchant,
      merchant_key: normalizeMerchant(merchant),
      original_amount: parseNumber(get(row, cols.originalAmount)),
      original_currency: cellText(get(row, cols.originalCurrency)) || null,
      charge_amount: charge,
      voucher_number: cellText(get(row, cols.voucher)) || null,
      details: cellText(get(row, cols.details)) || null,
    });
  }

  return { transactions, detectedLast4, reportedTotal };
}

export { normalizeMerchant };
