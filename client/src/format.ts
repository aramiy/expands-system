export const ils = (n: number) =>
  new Intl.NumberFormat("he-IL", { style: "currency", currency: "ILS" }).format(n ?? 0);

export const monthLabel = (m: string) => {
  if (!m || m === "unknown") return "ללא תאריך";
  const [y, mo] = m.split("-");
  const names = ["ינואר","פברואר","מרץ","אפריל","מאי","יוני","יולי","אוגוסט","ספטמבר","אוקטובר","נובמבר","דצמבר"];
  return `${names[Number(mo) - 1]} ${y}`;
};
