import { Router } from "express";
import multer from "multer";
import { db } from "./db.js";
import { importExcel } from "./import.js";

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } });
export const router = Router();

// הפרופיל הפעיל מגיע מ-header (ברירת מחדל: 1 = "בית")
const pid = (req: any): number => req.profileId as number;

/* ---------- פרופילים ---------- */
router.get("/profiles", (_req, res) => {
  res.json(db.prepare("SELECT * FROM profiles ORDER BY id").all());
});

router.post("/profiles", (req, res) => {
  const { name } = req.body as { name?: string };
  if (!name) return res.status(400).json({ error: "נדרש שם לפרופיל" });
  const info = db.prepare("INSERT INTO profiles (name) VALUES (?)").run(name);
  res.json(db.prepare("SELECT * FROM profiles WHERE id = ?").get(info.lastInsertRowid));
});

router.patch("/profiles/:id", (req, res) => {
  const { name } = req.body as { name?: string };
  if (!name) return res.status(400).json({ error: "נדרש שם לפרופיל" });
  db.prepare("UPDATE profiles SET name = ? WHERE id = ?").run(name, req.params.id);
  res.json(db.prepare("SELECT * FROM profiles WHERE id = ?").get(req.params.id));
});

/* ---------- כרטיסים (מסוננים לפי פרופיל) ---------- */
router.get("/cards", (req, res) => {
  res.json(db.prepare("SELECT * FROM cards WHERE profile_id = ? ORDER BY id").all(pid(req)));
});

router.patch("/cards/:id", (req, res) => {
  const { name } = req.body as { name?: string };
  if (!name) return res.status(400).json({ error: "נדרש שם לכרטיס" });
  db.prepare("UPDATE cards SET name = ? WHERE id = ? AND profile_id = ?").run(name, req.params.id, pid(req));
  res.json(db.prepare("SELECT * FROM cards WHERE id = ?").get(req.params.id));
});

/* ---------- קטגוריות (משותפות לכל הפרופילים) ---------- */
router.get("/categories", (_req, res) => {
  res.json(db.prepare("SELECT * FROM categories ORDER BY name").all());
});

router.post("/categories", (req, res) => {
  const { name, color } = req.body as { name?: string; color?: string };
  if (!name) return res.status(400).json({ error: "נדרש שם לקטגוריה" });
  try {
    const info = db.prepare("INSERT INTO categories (name, color) VALUES (?, ?)").run(name, color ?? "#888888");
    res.json(db.prepare("SELECT * FROM categories WHERE id = ?").get(info.lastInsertRowid));
  } catch {
    res.status(409).json({ error: "קטגוריה בשם זה כבר קיימת" });
  }
});

router.patch("/categories/:id", (req, res) => {
  const { name, color } = req.body as { name?: string; color?: string };
  db.prepare("UPDATE categories SET name = COALESCE(?, name), color = COALESCE(?, color) WHERE id = ?")
    .run(name ?? null, color ?? null, req.params.id);
  res.json(db.prepare("SELECT * FROM categories WHERE id = ?").get(req.params.id));
});

/* ---------- ייבוא (לפרופיל הפעיל) ---------- */
router.post("/import", upload.single("file"), (req, res) => {
  if (!req.file) return res.status(400).json({ error: "לא צורף קובץ" });
  try {
    const summary = importExcel(req.file.buffer, pid(req));
    res.json(summary);
  } catch (e) {
    res.status(400).json({ error: e instanceof Error ? e.message : "שגיאה בפענוח הקובץ" });
  }
});

// החרגה/החזרה של עסקה מהחישובים
router.patch("/transactions/:id/exclude", (req, res) => {
  const { excluded } = req.body as { excluded?: boolean };
  db.prepare("UPDATE transactions SET excluded = ? WHERE id = ? AND profile_id = ?")
    .run(excluded ? 1 : 0, req.params.id, pid(req));
  res.json({ ok: true });
});

// שיוך בית עסק לקטגוריה -> נשמר בטבלה הלומדת (משותפת) ומוחל על כל העסקאות התואמות
router.post("/assign", (req, res) => {
  const { merchant_key, category_id } = req.body as { merchant_key?: string; category_id?: number };
  if (!merchant_key || !category_id) return res.status(400).json({ error: "נדרשים merchant_key ו-category_id" });
  const apply = db.transaction(() => {
    db.prepare(
      `INSERT INTO merchant_categories (merchant_key, category_id) VALUES (?, ?)
       ON CONFLICT(merchant_key) DO UPDATE SET category_id = excluded.category_id`,
    ).run(merchant_key, category_id);
    db.prepare("UPDATE transactions SET category_id = ? WHERE merchant_key = ?").run(category_id, merchant_key);
  });
  apply();
  res.json({ ok: true });
});

/* ---------- בתי עסק של הפרופיל (עם הסיווג הנוכחי) ---------- */
router.get("/merchants", (req, res) => {
  const rows = db
    .prepare(
      `SELECT t.merchant_key,
              MAX(t.merchant_name)          AS merchant_name,
              COUNT(*)                      AS tx_count,
              ROUND(SUM(t.charge_amount),2) AS total,
              mc.category_id                AS category_id,
              c.name                        AS category_name,
              c.color                       AS category_color
       FROM transactions t
       LEFT JOIN merchant_categories mc ON mc.merchant_key = t.merchant_key
       LEFT JOIN categories c ON c.id = mc.category_id
       WHERE t.profile_id = ?
       GROUP BY t.merchant_key
       ORDER BY (mc.category_id IS NULL) DESC, total DESC`,
    )
    .all(pid(req));
  res.json(rows);
});

/* ---------- הוצאות קבועות (לפי פרופיל) ---------- */
router.get("/fixed-expenses", (req, res) => {
  res.json(
    db
      .prepare(
        `SELECT f.*, c.name AS category_name, c.color AS category_color
         FROM fixed_expenses f LEFT JOIN categories c ON c.id = f.category_id
         WHERE f.profile_id = ? ORDER BY f.amount DESC`,
      )
      .all(pid(req)),
  );
});

router.post("/fixed-expenses", (req, res) => {
  const { name, amount, category_id } = req.body as { name?: string; amount?: number; category_id?: number };
  if (!name || amount == null) return res.status(400).json({ error: "נדרשים שם וסכום" });
  const info = db
    .prepare("INSERT INTO fixed_expenses (name, amount, category_id, profile_id) VALUES (?, ?, ?, ?)")
    .run(name, amount, category_id ?? null, pid(req));
  res.json(db.prepare("SELECT * FROM fixed_expenses WHERE id = ?").get(info.lastInsertRowid));
});

router.patch("/fixed-expenses/:id", (req, res) => {
  const { name, amount, category_id } = req.body as { name?: string; amount?: number; category_id?: number };
  db.prepare(
    `UPDATE fixed_expenses SET name = COALESCE(?, name), amount = COALESCE(?, amount),
       category_id = COALESCE(?, category_id) WHERE id = ? AND profile_id = ?`,
  ).run(name ?? null, amount ?? null, category_id ?? null, req.params.id, pid(req));
  res.json(db.prepare("SELECT * FROM fixed_expenses WHERE id = ?").get(req.params.id));
});

router.delete("/fixed-expenses/:id", (req, res) => {
  db.prepare("DELETE FROM fixed_expenses WHERE id = ? AND profile_id = ?").run(req.params.id, pid(req));
  res.json({ ok: true });
});

/* ---------- רשימת חודשים (של הפרופיל) ---------- */
router.get("/months", (req, res) => {
  const rows = db
    .prepare("SELECT DISTINCT statement_month AS month FROM transactions WHERE profile_id = ? ORDER BY month DESC")
    .all(pid(req));
  res.json(rows.map((r: any) => r.month));
});

/* ---------- דשבורד: פילוג לפי קטגוריה (חודש נתון או "all") ---------- */
const round2 = (n: number) => Math.round(n * 100) / 100;

router.get("/dashboard", (req, res) => {
  const month = String(req.query.month ?? "");
  if (!month) return res.status(400).json({ error: "נדרש פרמטר month" });
  const profile = pid(req);
  const all = month === "all";
  const monthWhere = all
    ? "WHERE t.excluded = 0 AND t.profile_id = ?"
    : "WHERE t.statement_month = ? AND t.excluded = 0 AND t.profile_id = ?";
  const args = all ? [profile] : [month, profile];

  // מספר החודשים של הפרופיל (להכפלת ההוצאות הקבועות בתצוגת "כל החודשים")
  const monthsCount = all
    ? (db.prepare("SELECT COUNT(DISTINCT statement_month) AS c FROM transactions WHERE profile_id = ?").get(profile) as { c: number }).c
    : 1;

  const txCats = db
    .prepare(
      `SELECT t.category_id AS category_id, ROUND(SUM(t.charge_amount),2) AS total, COUNT(*) AS tx_count
       FROM transactions t ${monthWhere} GROUP BY t.category_id`,
    )
    .all(...args) as { category_id: number | null; total: number; tx_count: number }[];

  const fixedByCat = db
    .prepare("SELECT category_id, SUM(amount) AS amt FROM fixed_expenses WHERE profile_id = ? GROUP BY category_id")
    .all(profile) as { category_id: number | null; amt: number }[];

  const cats = db.prepare("SELECT id, name, color FROM categories").all() as {
    id: number; name: string; color: string;
  }[];
  const meta = new Map(cats.map((c) => [c.id, c]));

  type Agg = { category_id: number | null; total: number; tx_count: number };
  const map = new Map<number | null, Agg>();
  for (const r of txCats) map.set(r.category_id, { category_id: r.category_id, total: r.total, tx_count: r.tx_count });
  let fixedTotal = 0;
  for (const f of fixedByCat) {
    const add = round2((f.amt ?? 0) * monthsCount);
    fixedTotal += add;
    const cur = map.get(f.category_id) ?? { category_id: f.category_id, total: 0, tx_count: 0 };
    cur.total = round2(cur.total + add);
    map.set(f.category_id, cur);
  }

  const byCategory = [...map.values()]
    .map((r) => {
      const m = r.category_id != null ? meta.get(r.category_id) : undefined;
      return {
        category: m ? m.name : "לא מסווג",
        color: m ? m.color : "#cccccc",
        category_id: r.category_id,
        total: r.total,
        tx_count: r.tx_count,
      };
    })
    .sort((a, b) => b.total - a.total);

  const txTotalRow = db
    .prepare(`SELECT ROUND(SUM(charge_amount),2) AS total, COUNT(*) AS cnt FROM transactions t ${monthWhere}`)
    .get(...args) as { total: number | null; cnt: number };

  // חוזרות מול חדשות: בית עסק שמופיע ביותר מחודש אחד (באותו פרופיל) = חוזר
  const recurringArgs = all ? [profile, profile] : [profile, month, profile];
  const recurring = db
    .prepare(
      `WITH merchant_months AS (
         SELECT merchant_key, COUNT(DISTINCT statement_month) AS months
         FROM transactions WHERE profile_id = ? GROUP BY merchant_key
       )
       SELECT CASE WHEN mm.months > 1 THEN 'recurring' ELSE 'new' END AS kind,
              ROUND(SUM(t.charge_amount),2) AS total
       FROM transactions t
       JOIN merchant_months mm ON mm.merchant_key = t.merchant_key
       ${monthWhere} GROUP BY kind`,
    )
    .all(...recurringArgs) as { kind: string; total: number }[];

  res.json({
    month,
    total: round2((txTotalRow.total ?? 0) + fixedTotal),
    count: txTotalRow.cnt,
    fixedTotal,
    byCategory,
    recurring: round2((recurring.find((r) => r.kind === "recurring")?.total ?? 0) + fixedTotal),
    new: recurring.find((r) => r.kind === "new")?.total ?? 0,
  });
});

/* ---------- עסקאות (לפי חודש / קטגוריה, בתוך הפרופיל) ---------- */
router.get("/transactions", (req, res) => {
  const profile = pid(req);
  const monthRaw = req.query.month ? String(req.query.month) : null;
  const month = monthRaw === "all" ? null : monthRaw;
  const hasCategoryFilter = req.query.category_id !== undefined;
  const categoryId = hasCategoryFilter ? Number(req.query.category_id) || null : undefined;

  const where: string[] = ["t.profile_id = ?"];
  const params: any[] = [profile];
  if (month) { where.push("t.statement_month = ?"); params.push(month); }
  if (categoryId !== undefined) { where.push("t.category_id IS ?"); params.push(categoryId); }
  const sql = `
    SELECT t.*, c.name AS category_name, c.color AS category_color, cards.name AS card_name
    FROM transactions t
    LEFT JOIN categories c ON c.id = t.category_id
    LEFT JOIN cards ON cards.id = t.card_id
    WHERE ${where.join(" AND ")}
    ORDER BY t.purchase_date DESC, t.id DESC`;
  const rows = db.prepare(sql).all(...params) as any[];

  // צירוף הוצאות קבועות תואמות (שורה אחת מסומנת, לקריאוּת בפירוט הקטגוריה)
  let fixedRows: any[] = [];
  if (categoryId !== undefined && categoryId !== null) {
    fixedRows = (db
      .prepare(
        `SELECT f.id, f.name AS merchant_name, f.amount AS charge_amount, f.category_id,
                c.name AS category_name, c.color AS category_color
         FROM fixed_expenses f LEFT JOIN categories c ON c.id = f.category_id
         WHERE f.category_id = ? AND f.profile_id = ?`,
      )
      .all(categoryId, profile) as any[]).map((f) => ({
      ...f,
      id: `fixed-${f.id}`,
      purchase_date: "",
      original_currency: null,
      voucher_number: null,
      details: "הוצאה קבועה",
      card_name: null,
      is_fixed: true,
    }));
  }
  res.json([...fixedRows, ...rows]);
});
