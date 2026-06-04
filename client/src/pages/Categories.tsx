import { useEffect, useState } from "react";
import { addCategory, getCards, getCategories, renameCard, type Card, type Category } from "../api";

export default function Categories() {
  const [cats, setCats] = useState<Category[]>([]);
  const [cards, setCards] = useState<Card[]>([]);
  const [name, setName] = useState("");
  const [color, setColor] = useState("#2563eb");
  const [error, setError] = useState("");

  const load = () => {
    getCategories().then(setCats);
    getCards().then(setCards);
  };
  useEffect(() => { load(); }, []);

  const doRename = async (c: Card) => {
    const next = prompt("שם חדש לכרטיס:", c.name);
    if (next && next.trim()) {
      await renameCard(c.id, next.trim());
      getCards().then(setCards);
    }
  };

  const add = async () => {
    setError("");
    if (!name.trim()) return;
    try {
      await addCategory(name.trim(), color);
      setName("");
      load();
    } catch (e: any) {
      setError(e?.response?.data?.error ?? "שגיאה");
    }
  };

  return (
    <>
    <div className="card">
      <h2>כרטיסים</h2>
      <table>
        <thead><tr><th>שם</th><th>4 ספרות</th><th></th></tr></thead>
        <tbody>
          {cards.map((c) => (
            <tr key={c.id}>
              <td>{c.name}</td>
              <td className="muted">{c.last4 ? `····${c.last4}` : "—"}</td>
              <td><button className="secondary" onClick={() => doRename(c)}>שנה שם</button></td>
            </tr>
          ))}
          {cards.length === 0 && <tr><td colSpan={3} className="muted">אין כרטיסים עדיין — ייבא קובץ.</td></tr>}
        </tbody>
      </table>
    </div>
    <div className="card">
      <h2>קטגוריות</h2>
      <div className="row" style={{ marginBottom: 16 }}>
        <input placeholder="שם קטגוריה חדשה" value={name} onChange={(e) => setName(e.target.value)} />
        <input type="color" value={color} onChange={(e) => setColor(e.target.value)} style={{ padding: 2, width: 44 }} />
        <button onClick={add}>הוסף</button>
        {error && <span className="error">{error}</span>}
      </div>
      <table>
        <thead><tr><th>צבע</th><th>שם</th></tr></thead>
        <tbody>
          {cats.map((c) => (
            <tr key={c.id}>
              <td><span className="chip" style={{ background: c.color }} />{c.color}</td>
              <td>{c.name}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
    </>
  );
}
