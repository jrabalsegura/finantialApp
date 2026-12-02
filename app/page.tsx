import { requireCurrentUser } from "@/lib/auth";
import Link from "next/link";
import { createQuickTransaction } from "./actions";
import { QuickTransactionForm } from "./components/QuickTransactionForm";
import { toMoneyNumber } from "@/domain/financial-calculations";
import { WeeklyBudgetCard } from "./components/WeeklyBudgetCard";
import { SavingsGoalProgress } from "./components/SavingsGoalProgress";
import {
  CategoryBreakdownPanel,
  DistributionPanel,
  ExcludedMonthCard,
  MetricCard,
  NetWorthVariationCard
} from "./components/dashboard/DashboardPanels";
import { getDashboardData } from "@/lib/dashboard";
import {
  currencyFormatter,
  formatDateInputValue,
  monthYearFormatter as monthFormatter,
  shortDateFormatter as dateFormatter
} from "@/lib/formatters";
import { getBucketGoalProgress } from "@/domain/savings-goals";

export const dynamic = "force-dynamic";

export default async function Home() {
  await requireCurrentUser();
  const today = new Date();
  const {
    currentMonth,
    currentYear,
    accounts,
    categories,
    savingsBuckets,
    weeklyBudgetReport,
    currentMonthClose,
    defaultAccountId,
    availableMoney,
    netWorth,
    monthlyIncome,
    monthlyExpense,
    actualMonthlyExpense,
    excludedMonthTotals,
    monthlySavings,
    pendingReimbursements,
    assignedSavings,
    netWorthVariation,
    expenseCategories,
    incomeCategories,
    pendingRecurringOccurrences,
    pendingRecurringAmount,
    quickTemplateOptions,
    reimbursementOptions
  } = await getDashboardData(today);
  const goalBuckets = savingsBuckets
    .map((bucket) => ({
      ...bucket,
      currentAmountNumber: toMoneyNumber(bucket.currentAmount),
      targetAmountNumber:
        bucket.targetAmount == null ? null : toMoneyNumber(bucket.targetAmount)
    }))
    .filter((bucket) =>
      getBucketGoalProgress({
        currentAmount: bucket.currentAmountNumber,
        targetAmount: bucket.targetAmountNumber
      }).hasGoal
    )
    .sort((left, right) => {
      const leftPriority = left.priority ?? Number.MAX_SAFE_INTEGER;
      const rightPriority = right.priority ?? Number.MAX_SAFE_INTEGER;

      if (leftPriority !== rightPriority) {
        return leftPriority - rightPriority;
      }

      const leftPercentage =
        getBucketGoalProgress({
          currentAmount: left.currentAmountNumber,
          targetAmount: left.targetAmountNumber
        }).percentage ?? Number.MAX_SAFE_INTEGER;
      const rightPercentage =
        getBucketGoalProgress({
          currentAmount: right.currentAmountNumber,
          targetAmount: right.targetAmountNumber
        }).percentage ?? Number.MAX_SAFE_INTEGER;

      if (leftPercentage !== rightPercentage) {
        return leftPercentage - rightPercentage;
      }

      return left.name.localeCompare(right.name, "es");
    });
  const dashboardGoalBuckets = goalBuckets.slice(0, 4);
  const manualSavingsBuckets = savingsBuckets.filter(
    (bucket) => !bucket.isLongTerm
  );

  return (
    <main className="min-h-screen px-4 py-5 sm:px-8 sm:py-8">
      <div className="mx-auto grid w-full max-w-7xl gap-6">
        <header className="grid gap-3">
          <div className="grid gap-2">
            <p className="text-sm font-semibold uppercase tracking-wide text-accent">
              Dashboard
            </p>
            <h1 className="text-3xl font-semibold text-ink sm:text-4xl">
              Finanzas personales
            </h1>
            <p className="text-sm text-muted">
              {capitalize(monthFormatter.format(today))}
            </p>
          </div>
        </header>

        <WeeklyBudgetCard
          closedMonthHref={`/monthly-close?period=${currentYear}-${String(
            currentMonth
          ).padStart(2, "0")}`}
          isMonthClosed={currentMonthClose !== null}
          monthLabel={capitalize(monthFormatter.format(today))}
          weeklySpendingCap={weeklyBudgetReport.setting.weeklySpendingCap}
          status={weeklyBudgetReport.status}
        />

        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start">
          <section className="order-2 grid gap-6 lg:order-1">
            <section className="rounded-lg border border-line bg-white shadow-xs">
              <div className="grid gap-3 border-b border-line px-4 py-4 sm:grid-cols-[1fr_auto] sm:items-center sm:px-5">
                <div>
                  <h2 className="text-lg font-semibold text-ink">
                    Movimientos fijos del mes
                  </h2>
                  <p className="mt-1 text-sm text-muted">
                    {pendingRecurringOccurrences.length} pendientes por{" "}
                    {currencyFormatter.format(pendingRecurringAmount)}
                  </p>
                </div>
                <Link className="primary-button" href="/recurring">
                  Revisar pendientes
                </Link>
              </div>
              {pendingRecurringOccurrences.length > 0 ? (
                <ul className="divide-y divide-line">
                  {pendingRecurringOccurrences.slice(0, 3).map((occurrence) => (
                    <li
                      className="grid min-w-0 gap-1 px-4 py-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:px-5"
                      key={occurrence.id}
                    >
                      <div>
                        <p className="text-sm font-semibold text-ink">
                          {occurrence.recurringTransaction.name}
                        </p>
                        <p className="text-xs text-muted">
                          {occurrence.recurringTransaction.account.name}
                          {occurrence.recurringTransaction.destinationAccount
                            ? ` → ${occurrence.recurringTransaction.destinationAccount.name}`
                            : occurrence.recurringTransaction.savingsBucket
                              ? ` → ${occurrence.recurringTransaction.savingsBucket.name}`
                            : ""}
                          {" · "}
                          {dateFormatter.format(occurrence.scheduledDate)}
                        </p>
                      </div>
                      <p className="amount-text text-sm font-semibold text-ink sm:text-right">
                        {currencyFormatter.format(
                          toMoneyNumber(occurrence.amount)
                        )}
                      </p>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="px-4 py-4 text-sm text-muted sm:px-5">
                  No tienes movimientos fijos pendientes este mes.
                </div>
              )}
            </section>

            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <MetricCard
                label="Dinero disponible"
                value={availableMoney}
                helper="Cuentas marcadas como disponibles"
              />
              <MetricCard
                label="Patrimonio líquido"
                value={netWorth}
                helper="Cuentas patrimoniales y pendientes vivos"
              />
              <MetricCard
                label="Ingresos del mes"
                tone="positive"
                value={monthlyIncome}
                helper="Reales y fijos pendientes del mes"
              />
              <MetricCard
                label="Gastos del mes"
                tone="negative"
                value={monthlyExpense}
                helper="Reales y fijos pendientes del mes"
              />
            </div>

            <section className="grid gap-3 lg:grid-cols-2">
              <MetricCard
                label="Ahorro mensual"
                tone={monthlySavings >= 0 ? "positive" : "negative"}
                value={monthlySavings}
                helper="Ingresos menos gastos previstos del mes"
              />
              <NetWorthVariationCard variation={netWorthVariation} />
            </section>

            <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <MetricCard
                label="Pendientes de cobrar"
                value={pendingReimbursements.totalPending}
                helper={`${pendingReimbursements.count} pendientes abiertos`}
              />
              <MetricCard
                label="Dinero asignado"
                value={assignedSavings}
                helper="Total reservado en partidas"
              />
              <MetricCard
                label="Gastos reales del mes"
                tone="negative"
                value={actualMonthlyExpense}
                helper="Solo movimientos confirmados"
              />
              <ExcludedMonthCard
                href="/transactions?filtro=excluidos"
                totals={excludedMonthTotals}
              />
            </section>

            <section className="rounded-lg border border-line bg-white shadow-xs">
              <div className="grid gap-3 border-b border-line px-4 py-3 sm:grid-cols-[1fr_auto] sm:items-center sm:px-5">
                <div>
                  <h2 className="text-lg font-semibold text-ink">
                    Objetivos de ahorro
                  </h2>
                  <p className="mt-1 text-sm text-muted">
                    {goalBuckets.length} partidas con objetivo configurado
                  </p>
                </div>
                <Link className="nav-link" href="/savings">
                  Ver todas las partidas
                </Link>
              </div>
              {dashboardGoalBuckets.length > 0 ? (
                <ul className="divide-y divide-line">
                  {dashboardGoalBuckets.map((bucket) => (
                    <li key={bucket.id}>
                      <SavingsGoalProgress
                        bucket={{
                          currentAmount: bucket.currentAmountNumber,
                          name: bucket.name,
                          targetAmount: bucket.targetAmountNumber
                        }}
                        className="px-4 py-4 sm:px-5"
                        compact
                        href={`/savings/${bucket.id}`}
                        showName
                      />
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="px-4 py-8 text-sm text-muted sm:px-5">
                  Todavía no hay objetivos configurados en las partidas.
                </div>
              )}
            </section>

            <section className="grid gap-4 xl:grid-cols-2">
              <CategoryBreakdownPanel
                emptyText="No hay gastos personales este mes."
                items={expenseCategories}
                month={currentMonth}
                tone="expense"
                title="Gastos del mes por categoría"
                year={currentYear}
              />
              <CategoryBreakdownPanel
                emptyText="No hay ingresos personales este mes."
                items={incomeCategories}
                month={currentMonth}
                tone="income"
                title="Ingresos del mes por categoría"
                year={currentYear}
              />
            </section>

            <section className="grid gap-4 xl:grid-cols-2">
              <DistributionPanel
                emptyText="No hay cuentas."
                items={accounts.map((account) => ({
                  href: `/accounts/${account.id}`,
                  id: account.id,
                  label: account.name,
                  value: toMoneyNumber(account.currentBalance),
                  detail: [
                    account.includeInAvailableMoney ? "Disponible" : null,
                    account.includeInNetWorth ? "Patrimonio" : null
                  ]
                    .filter(Boolean)
                    .join(" · ")
                }))}
                title="Distribución por cuentas"
              />
              <SavingsBucketsGoalPanel
                buckets={savingsBuckets.map((bucket) => ({
                  currentAmount: toMoneyNumber(bucket.currentAmount),
                  href: `/savings/${bucket.id}`,
                  id: bucket.id,
                  name: bucket.name,
                  targetAmount:
                    bucket.targetAmount == null
                      ? null
                      : toMoneyNumber(bucket.targetAmount)
                }))}
              />
            </section>
          </section>

          <aside className="order-1 grid gap-6 lg:order-2">
            {defaultAccountId ? (
              <QuickTransactionForm
                accounts={accounts.map(({ id, name }) => ({ id, name }))}
                action={createQuickTransaction}
                categories={categories}
                defaultAccountId={defaultAccountId}
                reimbursements={reimbursementOptions}
                savingsBuckets={manualSavingsBuckets.map(({ id, name }) => ({
                  id,
                  name
                }))}
                templates={quickTemplateOptions}
                today={getTodayInputValue()}
              />
            ) : (
              <section className="rounded-lg border border-line bg-white p-4 text-sm text-muted">
                Ejecuta el seed inicial para crear las cuentas y categorías base.
              </section>
            )}
          </aside>
        </div>
      </div>
    </main>
  );
}

function getTodayInputValue(): string {
  return formatDateInputValue(new Date());
}

function SavingsBucketsGoalPanel({
  buckets
}: {
  buckets: Array<{
    currentAmount: number;
    href: string;
    id: string;
    name: string;
    targetAmount: number | null;
  }>;
}) {
  return (
    <section className="rounded-lg border border-line bg-white shadow-xs">
      <div className="border-b border-line px-4 py-3 sm:px-5">
        <h2 className="text-lg font-semibold text-ink">
          Progreso por partidas de ahorro
        </h2>
      </div>
      {buckets.length > 0 ? (
        <ul className="divide-y divide-line">
          {buckets.map((bucket) => (
            <li key={bucket.id}>
              <SavingsGoalProgress
                bucket={{
                  currentAmount: bucket.currentAmount,
                  name: bucket.name,
                  targetAmount: bucket.targetAmount
                }}
                className="px-4 py-4 sm:px-5"
                compact
                href={bucket.href}
                showName
              />
            </li>
          ))}
        </ul>
      ) : (
        <div className="px-4 py-8 text-sm text-muted sm:px-5">
          No hay partidas de ahorro.
        </div>
      )}
    </section>
  );
}

function capitalize(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}
