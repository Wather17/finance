import Link from "next/link";
import {
  formatCurrencyCents,
  SUPPORTED_CURRENCIES,
  type ExchangeRates,
  type FixedExpensesSummary,
} from "@/lib/expenses";

interface FixedCostBlockProps {
  fixedCosts: FixedExpensesSummary;
  exchangeRates: ExchangeRates;
  hasForeignCurrencyExpenses: boolean;
}

export function FixedCostBlock({
  fixedCosts,
  exchangeRates,
  hasForeignCurrencyExpenses,
}: FixedCostBlockProps) {
  return (
    <section
      aria-labelledby="dashboard-fixed-cost-heading"
      className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs flex flex-col justify-between"
    >
      <div>
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
              Custo fixo comprometido
            </p>
            <h2
              id="dashboard-fixed-cost-heading"
              data-testid="dashboard-monthly-brl"
              className="mt-2 text-3xl font-bold tracking-tight text-slate-900"
            >
              {formatCurrencyCents(fixedCosts.total_monthly_brl_cents, "BRL")}
              <span className="ml-1.5 text-sm font-normal text-slate-500">
                / mês
              </span>
            </h2>
          </div>

          <Link
            href="/despesas"
            className="shrink-0 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
          >
            Gerenciar →
          </Link>
        </div>

        <p className="mt-2 text-sm text-slate-600">
          Equivalente anual:{" "}
          <strong
            data-testid="dashboard-annual-brl"
            className="font-semibold text-slate-900"
          >
            {formatCurrencyCents(fixedCosts.total_annual_brl_cents, "BRL")}
          </strong>
        </p>

        <p className="mt-1 text-xs text-slate-500">
          {fixedCosts.active_count}{" "}
          {fixedCosts.active_count === 1 ? "despesa ativa" : "despesas ativas"}
          {fixedCosts.paused_count > 0
            ? ` · ${fixedCosts.paused_count} ${
                fixedCosts.paused_count === 1 ? "pausada" : "pausadas"
              } (fora do total)`
            : ""}
        </p>

        {fixedCosts.active_count === 0 ? (
          <div className="mt-4 rounded-lg border border-dashed border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
            Nenhuma despesa fixa ativa cadastrada ainda.{" "}
            <Link
              href="/despesas"
              className="font-semibold text-emerald-700 underline"
            >
              Cadastrar despesas fixas
            </Link>{" "}
            para acompanhar seu custo mensal e vencimentos.
          </div>
        ) : hasForeignCurrencyExpenses ? (
          <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-medium text-slate-500">
              <span>Breakdown por moeda ativa</span>
              <span>
                USD {exchangeRates.USD.toFixed(2).replace(".", ",")} · EUR{" "}
                {exchangeRates.EUR.toFixed(2).replace(".", ",")}
              </span>
            </div>
            <dl className="mt-2 space-y-1 text-xs">
              {SUPPORTED_CURRENCIES.map((currency) => {
                const subtotal = fixedCosts.subtotals_by_currency[currency];
                if (subtotal.active_count === 0) {
                  return null;
                }
                return (
                  <div
                    key={currency}
                    className="flex items-baseline justify-between gap-2"
                  >
                    <dt className="font-medium text-slate-700">
                      {currency} ({subtotal.active_count})
                    </dt>
                    <dd className="text-right font-semibold text-slate-900">
                      {formatCurrencyCents(
                        subtotal.monthly_original_cents,
                        currency,
                      )}
                      {currency !== "BRL" ? (
                        <span className="ml-1.5 font-normal text-slate-500">
                          ({formatCurrencyCents(subtotal.monthly_brl_cents, "BRL")})
                        </span>
                      ) : null}
                    </dd>
                  </div>
                );
              })}
            </dl>
          </div>
        ) : null}
      </div>
    </section>
  );
}
