import {
  calculateNetWorthVariation,
  getDefaultTransactionImpact,
  toMoneyNumber,
  type MoneyValue,
  type TransactionType
} from "./financial-calculations";

export const UNCATEGORIZED_CATEGORY_ID = "sin-categoria";

export type CategoryTotal = {
  categoryId: string;
  count: number;
  name: string;
  value: number;
};

export type CategoryTransaction = {
  amount: MoneyValue;
  category: { id: string; name: string } | null;
  categoryId: string | null;
  date: Date | string;
  affectsPersonalExpense: boolean;
  affectsPersonalIncome: boolean;
};

export type DashboardNetWorthVariation = {
  amount: number;
  label: string;
};

export type PendingRecurringOccurrenceForDashboard = {
  amount: MoneyValue;
  status: string;
  recurringTransaction: {
    account?: { includeInMonthlySavings: boolean };
    isActive?: boolean;
    type: Extract<
      TransactionType,
      "expense" | "income" | "transfer" | "savings_allocation"
    >;
  };
};

export type ProjectedMonthlyCashflow = {
  expense: number;
  income: number;
  savings: number;
};

export function calculateCategoryTotals({
  month,
  transactions,
  type,
  year
}: {
  month: number;
  transactions: CategoryTransaction[];
  type: "expense" | "income";
  year: number;
}): CategoryTotal[] {
  const totals = new Map<string, CategoryTotal>();

  for (const transaction of transactions) {
    const date = new Date(transaction.date);
    const isCurrentMonth =
      date.getFullYear() === year && date.getMonth() + 1 === month;
    const affectsRequestedType =
      type === "expense"
        ? transaction.affectsPersonalExpense
        : transaction.affectsPersonalIncome;

    if (!isCurrentMonth || !affectsRequestedType) {
      continue;
    }

    const categoryId =
      transaction.categoryId ?? UNCATEGORIZED_CATEGORY_ID;
    const existing = totals.get(categoryId);
    const amount = toMoneyNumber(transaction.amount);

    if (existing) {
      existing.count += 1;
      existing.value += amount;
      continue;
    }

    totals.set(categoryId, {
      categoryId,
      count: 1,
      name: transaction.category?.name ?? "Sin categoría",
      value: amount
    });
  }

  return Array.from(totals.values()).sort(
    (left, right) => right.value - left.value
  );
}

export function calculateDashboardNetWorthVariation(
  monthlyCloses: Array<{
    month: number;
    netWorth: MoneyValue;
    year: number;
  }>
): DashboardNetWorthVariation | null {
  if (monthlyCloses.length < 2) {
    return null;
  }

  const [latestClose, previousClose] = monthlyCloses;
  const amount = calculateNetWorthVariation(
    latestClose.netWorth,
    previousClose.netWorth
  );

  if (amount === null) {
    return null;
  }

  return {
    amount,
    label: `${formatCloseMonth(previousClose)} → ${formatCloseMonth(latestClose)}`
  };
}

export function calculateProjectedMonthlyCashflow({
  actualExpense,
  actualIncome,
  actualSavings,
  recurringOccurrences
}: {
  actualSavings?: MoneyValue;
  actualExpense: MoneyValue;
  actualIncome: MoneyValue;
  recurringOccurrences: PendingRecurringOccurrenceForDashboard[];
}): ProjectedMonthlyCashflow {
  let income = toMoneyNumber(actualIncome);
  let expense = toMoneyNumber(actualExpense);
  let savings = actualSavings === undefined ? income - expense : toMoneyNumber(actualSavings);

  for (const occurrence of recurringOccurrences) {
    if (occurrence.status !== "pending" || occurrence.recurringTransaction.isActive === false) {
      continue;
    }

    const impact = getDefaultTransactionImpact(
      occurrence.recurringTransaction.type
    );
    const amount = toMoneyNumber(occurrence.amount);

    if (occurrence.recurringTransaction.account?.includeInMonthlySavings !== false) savings += impact.affectsPersonalIncome ? amount : impact.affectsPersonalExpense ? -amount : 0;

    if (impact.affectsPersonalIncome) {
      income += amount;
    }

    if (impact.affectsPersonalExpense) {
      expense += amount;
    }
  }

  return {
    expense: toMoneyNumber(expense),
    income: toMoneyNumber(income),
    savings: toMoneyNumber(savings)
  };
}

function formatCloseMonth(close: { month: number; year: number }): string {
  return `${String(close.month).padStart(2, "0")}/${close.year}`;
}

export type ExcludedMonthTransaction = {
  amount: MoneyValue;
  recurringOccurrence?: { id: string } | null;
  type: TransactionType;
  weeklyBudgetImpactScope: string;
};

export type ExcludedMonthTotals = {
  count: number;
  expense: number;
  income: number;
  other: number;
};

/**
 * Movimientos que quedan fuera del objetivo semanal y mensual:
 * - los marcados como "Excluir de semana y mes" (gastos, transferencias…);
 * - los ingresos puntuales con "No contar en objetivo semanal" (scope
 *   `normal`). Los ingresos fijos confirmados no entran: el objetivo los
 *   calcula desde su regla recurrente.
 * Los gastos incluyen los reembolsables; "other" agrupa transferencias y
 * demás tipos.
 */
export function isExcludedFromMonth(
  transaction: Omit<ExcludedMonthTransaction, "amount">
): boolean {
  if (transaction.weeklyBudgetImpactScope === "exclude_weekly_and_monthly") {
    return true;
  }

  return (
    transaction.type === "income" &&
    transaction.weeklyBudgetImpactScope === "normal" &&
    !transaction.recurringOccurrence
  );
}

export function calculateExcludedMonthTotals(
  transactions: ExcludedMonthTransaction[]
): ExcludedMonthTotals {
  let count = 0;
  let expense = 0;
  let income = 0;
  let other = 0;

  for (const transaction of transactions) {
    if (!isExcludedFromMonth(transaction)) {
      continue;
    }

    const amount = toMoneyNumber(transaction.amount);
    count += 1;

    if (
      transaction.type === "expense" ||
      transaction.type === "reimbursable_expense"
    ) {
      expense += amount;
    } else if (
      transaction.type === "income" ||
      transaction.type === "reimbursement_income"
    ) {
      income += amount;
    } else {
      other += amount;
    }
  }

  return {
    count,
    expense: toMoneyNumber(expense),
    income: toMoneyNumber(income),
    other: toMoneyNumber(other)
  };
}
