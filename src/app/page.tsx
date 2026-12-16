import { EmergencyFundBlock } from "@/components/dashboard/EmergencyFundBlock";
import { FixedCostBlock } from "@/components/dashboard/FixedCostBlock";
import { GoalsOverviewBlock } from "@/components/dashboard/GoalsOverviewBlock";
import { NetIncomeBlock } from "@/components/dashboard/NetIncomeBlock";
import { UpcomingDueBlock } from "@/components/dashboard/UpcomingDueBlock";
import { getDashboardSummary } from "@/lib/dashboard-repository";
import { getDb } from "@/lib/db";
import { formatCivilDateBr } from "@/lib/expenses";

export const dynamic = "force-dynamic";

export default function HomePage() {
  const summary = getDashboardSummary(getDb());

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Resumo Financeiro
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Visão consolidada do seu custo fixo mensal, próximos vencimentos e
            cobertura da reserva de emergência.
          </p>
        </div>
        <p className="text-xs text-slate-500">
          Referência: {formatCivilDateBr(summary.reference_date)}
        </p>
      </div>

      <NetIncomeBlock incomeSummary={summary.income_summary} />

      <div className="grid gap-4 lg:grid-cols-2">
        <FixedCostBlock
          fixedCosts={summary.fixed_costs}
          exchangeRates={summary.exchange_rates}
          hasForeignCurrencyExpenses={summary.has_foreign_currency_expenses}
        />

        <EmergencyFundBlock emergencyFund={summary.emergency_fund} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <UpcomingDueBlock
          items={summary.upcoming_due_expenses}
          activeExpensesCount={summary.fixed_costs.active_count}
        />

        <GoalsOverviewBlock
          items={summary.goals.items}
          totalBalanceCents={summary.goals.total_balance_cents}
        />
      </div>
    </div>
  );
}
