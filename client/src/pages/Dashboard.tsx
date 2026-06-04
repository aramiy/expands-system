import { useEffect, useState } from "react";
import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer, Legend } from "recharts";
import {
  getDashboard, getMonths, getTransactions, setExcluded,
  type Dashboard as Dash, type Transaction,
} from "../api";
import { ils, monthLabel } from "../format";

export default function Dashboard() {
  const [months, setMonths] = useState<string[]>([]);
  const [month, setMonth] = useState<string>("");
  const [data, setData] = useState<Dash | null>(null);
  const [selectedCat, setSelectedCat] = useState<{ id: number | null; name: string } | null>(null);
  const [txs, setTxs] = useState<Transaction[]>([]);

  useEffect(() => {
    getMonths().then((m) => { setMonths(m); if (m[0]) setMonth(m[0]); });
  }, []);

  useEffect(() => {
    if (!month) return;
    setSelectedCat(null); setTxs([]);
    getDashboard(month).then(setData);
  }, [month]);

  const openCategory = async (id: number | null, name: string) => {
    setSelectedCat({ id, name });
    setTxs(await getTransactions({ month, category_id: id ?? 0 }));
  };

  const toggleExclude = async (t: Transaction) => {
    const next = !t.excluded;
    await setExcluded(Number(t.id), next);
    setTxs((prev) => prev.map((x) => (x.id === t.id ? { ...x, excluded: next ? 1 : 0 } : x)));
    getDashboard(month).then(setData); // רענון הסכומים
  };

  if (months.length === 0) {
    return <div className="card"><h2>אין נתונים עדיין</h2><p className="muted">עברו לעמוד <b>ייבוא</b> כדי להעלות קובץ אקסל ראשון.</p></div>;
  }

  return (
    <>
      <div className="card">
        <div className="row" style={{ justifyContent: "space-between" }}>
          <h2 style={{ margin: 0 }}>פילוג הוצאות — {month === "all" ? "כל החודשים" : monthLabel(month)}</h2>
          <select value={month} onChange={(e) => setMonth(e.target.value)}>
            <option value="all">כל החודשים (מאוחד)</option>
            {months.map((m) => <option key={m} value={m}>{monthLabel(m)}</option>)}
          </select>
        </div>
      </div>

      {data && (
        <>
          <div className="stat-grid" style={{ marginBottom: 20 }}>
            <div className="stat"><div className="value">{ils(data.total)}</div><div className="label">{month === "all" ? "סה״כ מצטבר" : "סה״כ החודש"}</div></div>
            <div className="stat"><div className="value">{data.count}</div><div className="label">עסקאות (אשראי)</div></div>
            <div className="stat"><div className="value">{ils(data.recurring)}</div><div className="label">הוצאות חוזרות</div></div>
            <div className="stat"><div className="value">{ils(data.fixedTotal)}</div><div className="label">מתוכן קבועות</div></div>
          </div>

          <div className="card">
            <h2>לפי קטגוריה</h2>
            <div style={{ display: "flex", gap: 24, flexWrap: "wrap", alignItems: "center" }}>
              <div style={{ width: 320, height: 280 }}>
                <ResponsiveContainer>
                  <PieChart>
                    <Pie data={data.byCategory} dataKey="total" nameKey="category" outerRadius={100}
                      onClick={(d: any) => openCategory(d.category_id, d.category)}>
                      {data.byCategory.map((c, i) => <Cell key={i} fill={c.color} />)}
                    </Pie>
                    <Tooltip formatter={(v: any) => ils(Number(v))} />
                    <Legend />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <table style={{ flex: 1, minWidth: 280 }}>
                <thead><tr><th>קטגוריה</th><th>סכום</th><th>%</th></tr></thead>
                <tbody>
                  {data.byCategory.map((c) => (
                    <tr key={String(c.category_id)} style={{ cursor: "pointer" }} onClick={() => openCategory(c.category_id, c.category)}>
                      <td><span className="chip" style={{ background: c.color }} />{c.category}</td>
                      <td>{ils(c.total)}</td>
                      <td>{data.total ? Math.round((c.total / data.total) * 100) : 0}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {selectedCat && (
            <div className="card">
              <h2>עסקאות — {selectedCat.name}</h2>
              <table>
                <thead><tr><th>תאריך</th><th>בית עסק</th><th>סכום</th><th>כרטיס</th><th>פירוט</th><th></th></tr></thead>
                <tbody>
                  {txs.map((t) => (
                    <tr key={t.id} style={t.excluded ? { opacity: 0.45, textDecoration: "line-through" } : undefined}>
                      <td>{t.purchase_date || "—"}</td>
                      <td>{t.merchant_name}</td>
                      <td>{ils(t.charge_amount)}</td>
                      <td className="muted">{t.card_name}</td>
                      <td className="muted">{t.details}</td>
                      <td>
                        {!t.is_fixed && (
                          <button className="secondary" onClick={() => toggleExclude(t)}>
                            {t.excluded ? "החזר" : "החרג"}
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </>
  );
}
