import { useEffect, useState } from "react";
import {
  addFixedExpense, deleteFixedExpense, getCategories, getFixedExpenses,
  type Category, type FixedExpense,
} from "../api";
import { ils } from "../format";

export default function Fixed() {
  const [items, setItems] = useState<FixedExpense[]>([]);
  const [cats, setCats] = useState<Category[]>([]);
  const [name, setName] = useState("");
  const [amount, setAmount] = useState("");
  const [categoryId, setCategoryId] = useState<number | "">("");

  const load = async () => {
    const [f, c] = await Promise.all([getFixedExpenses(), getCategories()]);
    setItems(f); setCats(c);
    if (categoryId === "" && c[0]) setCategoryId(c[0].id);
  };
  useEffect(() => { load(); }, []);

  const add = async () => {
    if (!name.trim() || !amount) return;
    await addFixedExpense(name.trim(), Number(amount), categoryId === "" ? null : Number(categoryId));
    setName(""); setAmount("");
    load();
  };
  const remove = async (id: number) => { await deleteFixedExpense(id); load(); };

  const total = items.reduce((s, i) => s + i.amount, 0);

  return (
    <div className="card">
      <h2>הוצאות קבועות</h2>
      <p className="muted">הוצאות שחוזרות בכל חודש ואינן מגיעות מקובץ האשראי (למשל שכירות). הן נספרות אוטומטית בכל חודש בדשבורד.</p>

      <div className="row" style={{ marginBottom: 16 }}>
        <input placeholder="שם (למשל שכירות)" value={name} onChange={(e) => setName(e.target.value)} />
        <input type="number" placeholder="סכום בש״ח" value={amount} onChange={(e) => setAmount(e.target.value)} style={{ width: 120 }} />
        <select value={categoryId} onChange={(e) => setCategoryId(Number(e.target.value))}>
          {cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <button onClick={add}>הוסף</button>
      </div>

      <table>
        <thead><tr><th>שם</th><th>סכום חודשי</th><th>קטגוריה</th><th></th></tr></thead>
        <tbody>
          {items.map((f) => (
            <tr key={f.id}>
              <td>{f.name}</td>
              <td>{ils(f.amount)}</td>
              <td>{f.category_color && <span className="chip" style={{ background: f.category_color }} />}{f.category_name ?? "—"}</td>
              <td><button className="secondary" onClick={() => remove(f.id)}>מחק</button></td>
            </tr>
          ))}
          {items.length === 0 && <tr><td colSpan={4} className="muted">אין הוצאות קבועות.</td></tr>}
        </tbody>
        {items.length > 0 && (
          <tfoot><tr><th>סה״כ חודשי</th><th>{ils(total)}</th><th colSpan={2}></th></tr></tfoot>
        )}
      </table>
    </div>
  );
}
