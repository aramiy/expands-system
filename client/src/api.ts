import axios from "axios";

export const api = axios.create({ baseURL: "/api" });

// פרופיל פעיל — נשמר ב-localStorage ונשלח בכל בקשה ב-header
const PROFILE_KEY = "activeProfileId";
export const getActiveProfileId = () => Number(localStorage.getItem(PROFILE_KEY)) || 1;
export const setActiveProfileId = (id: number) => localStorage.setItem(PROFILE_KEY, String(id));
api.interceptors.request.use((cfg) => {
  cfg.headers["X-Profile-Id"] = String(getActiveProfileId());
  return cfg;
});

export interface Profile { id: number; name: string; }
export const getProfiles = () => api.get<Profile[]>("/profiles").then((r) => r.data);
export const addProfile = (name: string) => api.post<Profile>("/profiles", { name }).then((r) => r.data);

export interface Card { id: number; name: string; last4: string | null; }
export interface Category { id: number; name: string; color: string; }
export interface ReviewItem {
  merchant_key: string;
  merchant_name: string;
  tx_count: number;
  total: number;
}
export interface ImportSummary {
  cardId: number;
  detectedLast4: string | null;
  reportedTotal: number | null;
  parsed: number;
  inserted: number;
  duplicates: number;
  autoCategorized: number;
  months: string[];
}
export interface Dashboard {
  month: string;
  total: number;
  count: number;
  fixedTotal: number;
  byCategory: { category: string; color: string; category_id: number | null; total: number; tx_count: number }[];
  recurring: number;
  new: number;
}
export interface Merchant {
  merchant_key: string;
  merchant_name: string;
  tx_count: number;
  total: number;
  category_id: number | null;
  category_name: string | null;
  category_color: string | null;
}
export interface FixedExpense {
  id: number;
  name: string;
  amount: number;
  category_id: number | null;
  category_name?: string | null;
  category_color?: string | null;
}
export interface Transaction {
  id: number | string;
  is_fixed?: boolean;
  excluded?: number;
  purchase_date: string;
  merchant_name: string;
  charge_amount: number;
  original_currency: string | null;
  voucher_number: string | null;
  details: string | null;
  category_name: string | null;
  category_color: string | null;
  card_name: string | null;
}

export const getCards = () => api.get<Card[]>("/cards").then((r) => r.data);
export const renameCard = (id: number, name: string) =>
  api.patch<Card>(`/cards/${id}`, { name }).then((r) => r.data);
export const getCategories = () => api.get<Category[]>("/categories").then((r) => r.data);
export const addCategory = (name: string, color?: string) =>
  api.post<Category>("/categories", { name, color }).then((r) => r.data);
export const assign = (merchant_key: string, category_id: number) =>
  api.post("/assign", { merchant_key, category_id }).then((r) => r.data);
export const getMonths = () => api.get<string[]>("/months").then((r) => r.data);
export const getDashboard = (month: string) =>
  api.get<Dashboard>("/dashboard", { params: { month } }).then((r) => r.data);
export const getTransactions = (params: { month?: string; category_id?: number }) =>
  api.get<Transaction[]>("/transactions", { params }).then((r) => r.data);
export const getMerchants = () => api.get<Merchant[]>("/merchants").then((r) => r.data);
export const getFixedExpenses = () => api.get<FixedExpense[]>("/fixed-expenses").then((r) => r.data);
export const addFixedExpense = (name: string, amount: number, category_id: number | null) =>
  api.post<FixedExpense>("/fixed-expenses", { name, amount, category_id }).then((r) => r.data);
export const deleteFixedExpense = (id: number) =>
  api.delete(`/fixed-expenses/${id}`).then((r) => r.data);
export const importFile = (file: File) => {
  const fd = new FormData();
  fd.append("file", file);
  return api.post<ImportSummary>("/import", fd).then((r) => r.data);
};
export const setExcluded = (id: number, excluded: boolean) =>
  api.patch(`/transactions/${id}/exclude`, { excluded }).then((r) => r.data);
