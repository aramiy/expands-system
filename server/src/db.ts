import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { mkdirSync } from "node:fs";

const __dirname = dirname(fileURLToPath(import.meta.url));
const dataDir = join(__dirname, "..", "data");
mkdirSync(dataDir, { recursive: true });

const rawDb = new DatabaseSync(join(dataDir, "expenses.db"));
rawDb.exec("PRAGMA journal_mode = WAL;");
rawDb.exec("PRAGMA foreign_keys = ON;");

// עוטף את DatabaseSync ומוסיף עזר transaction() בסגנון better-sqlite3
export const db = Object.assign(rawDb, {
  transaction<T extends (...args: any[]) => any>(fn: T): T {
    return ((...args: Parameters<T>) => {
      rawDb.exec("BEGIN");
      try {
        const result = fn(...args);
        rawDb.exec("COMMIT");
        return result;
      } catch (e) {
        rawDb.exec("ROLLBACK");
        throw e;
      }
    }) as T;
  },
});

db.exec(`
CREATE TABLE IF NOT EXISTS profiles (
  id   INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS cards (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  name       TEXT NOT NULL,
  last4      TEXT,
  profile_id INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS categories (
  id        INTEGER PRIMARY KEY AUTOINCREMENT,
  name      TEXT NOT NULL UNIQUE,
  color     TEXT NOT NULL DEFAULT '#888888'
);

-- הטבלה הלומדת: מיפוי בית עסק (מנורמל) -> קטגוריה
CREATE TABLE IF NOT EXISTS merchant_categories (
  merchant_key TEXT PRIMARY KEY,
  category_id  INTEGER NOT NULL REFERENCES categories(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS transactions (
  id                INTEGER PRIMARY KEY AUTOINCREMENT,
  card_id           INTEGER NOT NULL REFERENCES cards(id) ON DELETE CASCADE,
  purchase_date     TEXT NOT NULL,           -- ISO yyyy-mm-dd
  merchant_name     TEXT NOT NULL,
  merchant_key      TEXT NOT NULL,
  original_amount   REAL,
  original_currency TEXT,
  charge_amount     REAL NOT NULL,           -- סכום חיוב בש"ח
  voucher_number    TEXT,
  details           TEXT,
  category_id       INTEGER REFERENCES categories(id) ON DELETE SET NULL,
  statement_month   TEXT NOT NULL,           -- yyyy-mm
  excluded          INTEGER NOT NULL DEFAULT 0, -- 1 = לא להחשיב בחישובים
  profile_id        INTEGER NOT NULL DEFAULT 1,
  UNIQUE(card_id, voucher_number)
);

CREATE INDEX IF NOT EXISTS idx_tx_month ON transactions(statement_month);
CREATE INDEX IF NOT EXISTS idx_tx_merchant ON transactions(merchant_key);

-- הוצאות קבועות שחוזרות בכל חודש (לא מגיעות מהאקסל), למשל שכירות
CREATE TABLE IF NOT EXISTS fixed_expenses (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  name        TEXT NOT NULL,
  amount      REAL NOT NULL,
  category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL,
  profile_id  INTEGER NOT NULL DEFAULT 1
);
`);

// מיגרציות ל-DB קיים: הוספת עמודות חסרות (כל אחת עטופה בנפרד)
const migrations = [
  "ALTER TABLE transactions ADD COLUMN excluded INTEGER NOT NULL DEFAULT 0",
  "ALTER TABLE cards ADD COLUMN profile_id INTEGER NOT NULL DEFAULT 1",
  "ALTER TABLE transactions ADD COLUMN profile_id INTEGER NOT NULL DEFAULT 1",
  "ALTER TABLE fixed_expenses ADD COLUMN profile_id INTEGER NOT NULL DEFAULT 1",
];
for (const sql of migrations) {
  try {
    rawDb.exec(sql);
  } catch {
    /* העמודה כבר קיימת */
  }
}

// פרופיל ברירת מחדל "בית" (id 1) — אליו משויך כל המידע הקיים
const profCount = (db.prepare("SELECT COUNT(*) AS c FROM profiles").get() as { c: number }).c;
if (profCount === 0) {
  db.prepare("INSERT INTO profiles (id, name) VALUES (1, ?)").run("בית");
}

// קטגוריות ברירת מחדל (seed פעם אחת)
const defaultCategories: [string, string][] = [
  ["מזון וסופרמרקט", "#4caf50"],
  ["מסעדות ובתי קפה", "#ff9800"],
  ["דלק ותחבורה", "#2196f3"],
  ["קניות וביגוד", "#9c27b0"],
  ["חשבונות ומנויים", "#f44336"],
  ["בריאות ופארמה", "#00bcd4"],
  ["בידור ופנאי", "#e91e63"],
  ["אחר", "#9e9e9e"],
];

const catCount = (db.prepare("SELECT COUNT(*) AS c FROM categories").get() as { c: number }).c;
if (catCount === 0) {
  const insert = db.prepare("INSERT INTO categories (name, color) VALUES (?, ?)");
  const tx = db.transaction(() => {
    for (const [name, color] of defaultCategories) insert.run(name, color);
  });
  tx();
}

// קטגוריית דיור + הוצאת שכירות קבועה (פעם אחת; ניתן לערוך/למחוק בממשק)
let housing = db.prepare("SELECT id FROM categories WHERE name = ?").get("דיור ושכירות") as
  | { id: number }
  | undefined;
if (!housing) {
  const id = Number(
    db.prepare("INSERT INTO categories (name, color) VALUES (?, ?)").run("דיור ושכירות", "#795548")
      .lastInsertRowid,
  );
  housing = { id };
}
const fxCount = (db.prepare("SELECT COUNT(*) AS c FROM fixed_expenses").get() as { c: number }).c;
if (fxCount === 0) {
  db.prepare("INSERT INTO fixed_expenses (name, amount, category_id) VALUES (?, ?, ?)").run(
    "שכירות",
    5700,
    housing.id,
  );
}
