"use client";

import {
  formatCurrencyCents,
  SUPPORTED_CURRENCIES,
  type ExchangeRates,
  type FixedExpensesSummary,
} from "@/lib/expenses";

interface ExpensesSummaryCardsProps {
  summary: FixedExpensesSummary;
  exchangeRates: ExchangeRates;
}

export function ExpensesSummaryCards({
  summary,
  exchangeRates,
}: ExpensesSummaryCardsProps) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
        <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
          Total mensal comprometido
        </p>
        <p
          data-testid="summary-monthly-brl"
          className="mt-2 text-2xl font-bold tracking-tight text-slate-900"
        >
          {formatCurrencyCents(summary.total_monthly_brl_cents, "BRL")}
        </p>
        <p className="mt-1.5 text-xs text-slate-500">
          {summary.active_count}{" "}
          {summary.active_count === 1 ? "despesa ativa" : "despesas ativas"}
          {summary.paused_count > 0
            ? ` · ${summary.paused_count} ${
                summary.paused_count === 1 ? "pausada" : "pausadas"
              }`
            : ""}
        </p>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
        <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
          Total anual equivalente
        </p>
        <p
          data-testid="summary-annual-brl"
          className="mt-2 text-2xl font-bold tracking-tight text-slate-900"
        >
          {formatCurrencyCents(summary.total_annual_brl_cents, "BRL")}
        </p>
        <p className="mt-1.5 text-xs text-slate-500">
          Projeção de 12 meses das despesas ativas em BRL
        </p>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs sm:col-span-2 lg:col-span-1">
        <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
          Subtotais ativos por moeda
        </p>
        <dl className="mt-2.5 space-y-1.5 text-sm">
          {SUPPORTED_CURRENCIES.map((currency) => {
            const subtotal = summary.subtotals_by_currency[currency];
            const rateHint =
              currency === "USD"
                ? `câmbio ${exchangeRates.USD.toFixed(2).replace(".", ",")}`
                : currency === "EUR"
                  ? `câmbio ${exchangeRates.EUR.toFixed(2).replace(".", ",")}`
                  : null;

            return (
              <div
                key={currency}
                className="flex items-baseline justify-between gap-2"
              >
                <dt className="text-xs font-medium text-slate-600">
                  {currency}
                  {rateHint ? (
                    <span className="ml-1 font-normal text-slate-400">
                      ({rateHint})
                    </span>
                  ) : null}
                </dt>
                <dd className="text-right font-semibold text-slate-900">
                  {formatCurrencyCents(
                    subtotal.monthly_original_cents,
                    currency,
                  )}
                  {currency !== "BRL" && subtotal.monthly_original_cents > 0 ? (
                    <span className="ml-1.5 text-xs font-normal text-slate-500">
                      ({formatCurrencyCents(subtotal.monthly_brl_cents, "BRL")})
                    </span>
                  ) : null}
                </dd>
              </div>
            );
          })}
        </dl>
      </div>
    </div>
  );
}
