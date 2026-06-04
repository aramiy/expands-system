import React, { useEffect, useState } from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter, NavLink, Routes, Route, Navigate } from "react-router-dom";
import Dashboard from "./pages/Dashboard";
import Import from "./pages/Import";
import Merchants from "./pages/Merchants";
import Fixed from "./pages/Fixed";
import Categories from "./pages/Categories";
import { addProfile, getActiveProfileId, getProfiles, setActiveProfileId, type Profile } from "./api";
import "./styles.css";

function ProfileSwitcher() {
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [active, setActive] = useState(getActiveProfileId());

  useEffect(() => { getProfiles().then(setProfiles); }, []);

  const onChange = async (value: string) => {
    if (value === "__new__") {
      const name = prompt("שם הפרופיל החדש (למשל: פרטי):");
      if (!name || !name.trim()) return;
      const p = await addProfile(name.trim());
      setActiveProfileId(p.id);
      window.location.reload();
      return;
    }
    setActiveProfileId(Number(value));
    setActive(Number(value));
    window.location.reload(); // טעינה מחדש כדי לרענן את כל הנתונים לפרופיל
  };

  return (
    <select value={active} onChange={(e) => onChange(e.target.value)} title="פרופיל פעיל"
      style={{ fontWeight: 600 }}>
      {profiles.map((p) => <option key={p.id} value={p.id}>👤 {p.name}</option>)}
      <option value="__new__">➕ פרופיל חדש…</option>
    </select>
  );
}

function App() {
  const link = ({ isActive }: { isActive: boolean }) => (isActive ? "active" : "");
  return (
    <BrowserRouter>
      <nav className="nav">
        <NavLink to="/" className={link} end>דשבורד</NavLink>
        <NavLink to="/import" className={link}>ייבוא</NavLink>
        <NavLink to="/merchants" className={link}>בתי עסק</NavLink>
        <NavLink to="/fixed" className={link}>קבועות</NavLink>
        <NavLink to="/categories" className={link}>קטגוריות</NavLink>
        <ProfileSwitcher />
        <span className="brand">💳 ניהול הוצאות</span>
      </nav>
      <div className="container">
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/import" element={<Import />} />
          <Route path="/merchants" element={<Merchants />} />
          <Route path="/fixed" element={<Fixed />} />
          <Route path="/categories" element={<Categories />} />
          <Route path="*" element={<Navigate to="/" />} />
        </Routes>
      </div>
    </BrowserRouter>
  );
}

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
