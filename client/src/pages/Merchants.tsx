import { useEffect, useState } from "react";
import { assign, getCategories, getMerchants, type Category, type Merchant } from "../api";
import { ils } from "../format";

export default function Merchants() {
  const [items, setItems] = useState<Merchant[]>([]);
  const [cats, setCats] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [onlyNew, setOnlyNew] = useState(false);

  const load = async () => {
    setLoading(true);
    const [m, c] = await Promise.all([getMerchants(), getCategories()]);
    setItems(m); setCats(c); setLoading(false);
  };
  useEffect(() => { load(); }, []);

  const choose = async (merchant_key: string, category_id: number) => {
    await assign(merchant_key, category_id);
    setItems((prev) =>
      prev.map((i) =>
        i.merchant_key === merchant_key
          ? { ...i, category_id, category_name: cats.find((c) => c.id === category_id)?.name ?? null,
              category_color: cats.find((c) => c.id === category_id)?.color ?? null }
          : i,
      ),
    );
  };

  if (loading) return <div className="card">טוען…</div>;
  const shown = onlyNew ? items.filter((i) => i.category_id == null) : items;
  const newCount = items.filter((i) => i.category_id == null).length;

  return (
    <div className="card">
      <div className="row" style={{ justifyContent: "space-between" }}>
        <h2 style={{ margin: 0 }}>בתי עסק</h2>
        <label className="row" style={{ gap: 6 }}>
          <input type="checkbox" checked={onlyNew} onChange={(e) => setOnlyNew(e.target.checked)} />
          הצג רק חדשים שלא סווגו ({newCount})
        </label>
      </div>
      <p className="muted">בחירת קטגוריה נשמרת ומוחלת על כל העסקאות של בית העסק — גם בייבואים הבאים.</p>
      <table>
        <thead>
          <tr><th>בית עסק</th><th>עסקאות</th><th>סה״כ</th><th>קטגוריה</th></tr>
        </thead>
        <tbody>
          {shown.map((it) => (
            <tr key={it.merchant_key} style={it.category_id == null ? { background: "#fff7ed" } : undefined}>
              <td>
                {it.merchant_name}
                {it.category_id == null && <span className="pill" style={{ background: "#f59e0b", marginRight: 8 }}>חדש</span>}
              </td>
              <td>{it.tx_count}</td>
              <td>{ils(it.total)}</td>
              <td>
                <select value={it.category_id ?? ""} onChange={(e) => e.target.value && choose(it.merchant_key, Number(e.target.value))}>
                  <option value="" disabled>— בחר —</option>
                  {cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
