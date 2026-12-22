// Types for the Finance API (/api/v1/finance/…, /expenses/, /expense-categories/).

export type ExpenseCategory = { id: string; name: string; name_ne: string; is_active: boolean };

export type Expense = {
  id: string;
  category: string;
  category_name: string;
  category_name_ne: string;
  amount: string;
  spent_on: string;
  spent_on_bs_display: string | null;
  method: string;
  method_label: string;
  paid_to: string;
  description: string;
  reference: string;
  recorded_by_name: string;
  created_at: string;
};

export type MonthSummary = {
  bs_year: number;
  bs_month: number;
  period: string;
  period_ne: string;
  income: string;
  income_by_method: { method: string; label: string; amount: string }[];
  payments_count: number;
  expenses: string;
  expenses_by_category: { category: string; name: string; name_ne: string; amount: string }[];
  expenses_count: number;
  net: string;
  billed: string;
  billed_collected: string;
  outstanding_dues: string;
};

export type YearMonth = {
  bs_year: number;
  bs_month: number;
  period: string;
  month_name: string;
  month_name_ne: string;
  income: string;
  expenses: string;
  net: string;
};

export type YearReport = { fiscal_year: number; label: string; months: YearMonth[]; income: string; expenses: string; net: string };

export type DueChild = {
  child: string;
  child_name: string;
  child_name_ne: string;
  classroom: string;
  guardian_name: string;
  guardian_phone: string;
  total_due: string;
  months: number;
  oldest_period: string;
  overdue_since: string | null;
  invoices: { id: string; number: string; period: string; balance: string; due_date: string; overdue: boolean }[];
};

export type Dues = { total_due: string; children: DueChild[] };

export type ReminderResult = {
  sent: number;
  sent_to: { child: string; child_name: string }[];
  skipped: { child: string; child_name: string; reason: "no_dues" | "no_guardian" | "reminded_today" }[];
};

export const SKIP_REASON: Record<ReminderResult["skipped"][number]["reason"], string> = {
  no_dues: "nothing owed",
  no_guardian: "no parent linked",
  reminded_today: "already reminded today",
};

/** Nepal's fiscal year starts in Shrawan (month 4): Mangsir 2083 → 2083/84. */
export const fiscalYearOf = (year: number, month: number) => (month >= 4 ? year : year - 1);

/** Chart colours (validated colour-blind-safe pair): money in = blue, money out = orange. */
export const INCOME_COLOR = "#257de0";
export const EXPENSE_COLOR = "#f47230";
