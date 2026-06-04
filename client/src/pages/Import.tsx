import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import { importFile, type ImportSummary } from "../api";
import { ils, monthLabel } from "../format";

export default function Import() {
  const [drag, setDrag] = useState(false);
  const [busy, setBusy] = useState(false);
  const [summary, setSummary] = useState<ImportSummary | null>(null);
  const [error, setError] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  const handleFile = async (file: File) => {
    setError(""); setSummary(null); setBusy(true);
    try {
      setSummary(await importFile(file));
    } catch (e: any) {
      setError(e?.response?.data?.error ?? "שגיאה בייבוא הקובץ");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className="card">
        <h2>ייבוא קובץ אקסל</h2>
        <p className="muted">הכרטיס מזוהה אוטומטית מתוך הקובץ (לפי 4 הספרות האחרונות). פשוט גרור את הקובץ.</p>
        <div
          className={"dropzone" + (drag ? " drag" : "")}
          onClick={() => fileRef.current?.click()}
          onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => { e.preventDefault(); setDrag(false); if (e.dataTransfer.files[0]) handleFile(e.dataTransfer.files[0]); }}
        >
          {busy ? "מייבא…" : "גרור לכאן קובץ Excel, או לחץ לבחירה"}
          <input
            ref={fileRef}
            type="file"
            accept=".xlsx,.xls"
            hidden
            onChange={(e) => e.target.files?.[0] && handleFile(e.target.files[0])}
          />
        </div>
        {error && <p className="error">{error}</p>}
      </div>

      {summary && (
        <div className="card">
          <h2 className="success">✓ הייבוא הושלם</h2>
          <div className="stat-grid">
            <div className="stat"><div className="value">{summary.inserted}</div><div className="label">עסקאות נוספו</div></div>
            <div className="stat"><div className="value">{summary.duplicates}</div><div className="label">כפילויות דולגו</div></div>
            <div className="stat"><div className="value">{summary.autoCategorized}</div><div className="label">סווגו אוטומטית</div></div>
            <div className="stat"><div className="value">{summary.reportedTotal != null ? ils(summary.reportedTotal) : "—"}</div><div className="label">סה״כ בקובץ</div></div>
          </div>
          <p className="muted" style={{ marginTop: 12 }}>
            חודשים: {summary.months.map(monthLabel).join(", ")}
            {summary.detectedLast4 ? ` · כרטיס ····${summary.detectedLast4}` : " · כרטיס לא זוהה בקובץ"}
          </p>
          <Link to="/merchants"><button>המשך לסיווג בתי עסק חדשים →</button></Link>
        </div>
      )}
    </>
  );
}
