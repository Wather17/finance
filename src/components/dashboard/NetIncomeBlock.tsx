"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import {
  formatCentsAsInput,
  formatCurrencyCents,
  parseAmountToCents,
} from "@/lib/expenses";
import type { IncomeSummary } from "@/lib/income";

function parseIncomeInputToCents(raw: string): number | null {
  const trimmed = raw.trim().replace(/\s+/g, "");
  if (!trimmed) {
    return null;
  }
  if (/^0+(?:[.,]0+)?$/.test(trimmed)) {
    return 0;
  }
  return parseAmountToCents(trimmed);
}

interface NetIncomeBlockProps {
  incomeSummary: IncomeSummary;
}

export function NetIncomeBlock({ incomeSummary }: NetIncomeBlockProps) {
  const router = useRouter();
  const isConfigured = incomeSummary.monthly_net_income_cents !== null;

  const [editing, setEditing] = useState(false);
  const [inputValue, setInputValue] = useState(() =>
    incomeSummary.monthly_net_income_cents !== null
      ? formatCentsAsInput(incomeSummary.monthly_net_income_cents)
      : "",
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const showForm = !isConfigured || editing;

  function handleStartEdit() {
    setError(null);
    setInputValue(
      incomeSummary.monthly_net_income_cents !== null
        ? formatCentsAsInput(incomeSummary.monthly_net_income_cents)
        : "",
    );
    setEditing(true);
  }

  function handleCancelEdit() {
    setError(null);
    setEditing(false);
  }

  async function submitIncome(cents: number | null) {
    setError(null);
    setSaving(true);
    try {
      const response = await fetch("/api/settings/income", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ monthly_net_income_cents: cents }),
      });

      const body = (await response.json()) as {
        error?: string;
        details?: Record<string, string>;
      };

      if (!response.ok) {
        const detailsMsg = body.details
          ? Object.values(body.details).join(" ")
          : null;
        setError(
          detailsMsg ||
            body.error ||
            "Não foi possível salvar a renda líquida mensal.",
        );
        return;
      }

      setEditing(false);
      setInputValue(cents !== null ? formatCentsAsInput(cents) : "");
      router.refresh();
    } catch {
      setError("Erro de rede ao salvar renda líquida mensal.");
    } finally {
      setSaving(false);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsedCents = parseIncomeInputToCents(inputValue);
    if (parsedCents === null) {
      setError(
        isConfigured
          ? "Informe um valor válido em reais (ex.: 5.500,00 ou 0,00) ou clique em Limpar."
          : "Informe sua renda líquida mensal em reais (ex.: 5.500,00 ou 0,00).",
      );
      return;
    }
    await submitIncome(parsedCents);
  }

  async function handleClear() {
    await submitIncome(null);
  }

  const remainingAfterFixed = incomeSummary.remaining_after_fixed_cents;
  const freeToSpend = incomeSummary.free_to_spend_cents;
  const hasNegativeRemaining =
    remainingAfterFixed !== null && remainingAfterFixed < 0;
  const hasNegativeFree = freeToSpend !== null && freeToSpend < 0;

  return (
    <section
      aria-labelledby="dashboard-income-heading"
      className={`rounded-xl border p-5 shadow-xs ${
        hasNegativeFree
          ? "border-rose-200 bg-rose-50/40"
          : "border-slate-200 bg-white"
      }`}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
            Renda líquida mensal e margem livre
          </p>

          {isConfigured && freeToSpend !== null ? (
            <div className="mt-2 flex flex-wrap items-baseline gap-2.5">
              <h2
                id="dashboard-income-heading"
                data-testid="dashboard-free-to-spend"
                className={`text-3xl font-bold tracking-tight ${
                  hasNegativeFree
                    ? "text-rose-700"
                    : freeToSpend > 0
                      ? "text-emerald-700"
                      : "text-slate-900"
                }`}
              >
                {formatCurrencyCents(freeToSpend, "BRL")}
              </h2>
              <span className="text-sm font-medium text-slate-600">
                livre para gastar no mês
              </span>
              {hasNegativeFree ? (
                <span className="rounded-full bg-rose-100 px-2.5 py-0.5 text-xs font-semibold text-rose-800">
                  Margem negativa
                </span>
              ) : null}
            </div>
          ) : (
            <h2
              id="dashboard-income-heading"
              className="mt-2 text-lg font-semibold text-slate-900"
            >
              Informe sua renda líquida mensal
            </h2>
          )}
        </div>

        {isConfigured ? (
          <div className="flex shrink-0 items-center gap-2">
            {!editing ? (
              <button
                type="button"
                onClick={handleStartEdit}
                className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100"
              >
                Editar renda
              </button>
            ) : null}
            <button
              type="button"
              onClick={handleClear}
              disabled={saving}
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-60"
            >
              Limpar
            </button>
          </div>
        ) : null}
      </div>

      {!isConfigured ? (
        <div className="mt-3 rounded-lg border border-dashed border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
          Nenhuma renda líquida configurada ainda. Cadastre quanto você recebe
          líquido por mês (BRL) para calcular automaticamente a sobra após os{" "}
          <strong className="font-semibold text-slate-900">
            {formatCurrencyCents(incomeSummary.fixed_costs_brl_cents, "BRL")}
          </strong>{" "}
          de custos fixos e quanto fica livre para gastar.
        </div>
      ) : (
        <dl className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3">
            <dt className="text-[11px] font-medium uppercase tracking-wide text-slate-500">
              Renda líquida mensal
            </dt>
            <dd
              data-testid="dashboard-net-income"
              className="mt-1 text-base font-semibold text-slate-900"
            >
              {formatCurrencyCents(
                incomeSummary.monthly_net_income_cents!,
                "BRL",
              )}
            </dd>
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3">
            <dt className="text-[11px] font-medium uppercase tracking-wide text-slate-500">
              Custos fixos comprometidos
            </dt>
            <dd
              data-testid="dashboard-income-fixed-costs"
              className="mt-1 text-base font-semibold text-slate-900"
            >
              {formatCurrencyCents(incomeSummary.fixed_costs_brl_cents, "BRL")}
            </dd>
          </div>

          <div
            className={`rounded-lg border p-3 ${
              hasNegativeRemaining
                ? "border-rose-300 bg-rose-50"
                : "border-slate-200 bg-slate-50/70"
            }`}
          >
            <dt className="text-[11px] font-medium uppercase tracking-wide text-slate-500">
              Sobra após custos fixos
            </dt>
            <dd
              data-testid="dashboard-remaining-after-fixed"
              className={`mt-1 text-base font-semibold ${
                hasNegativeRemaining ? "text-rose-700" : "text-slate-900"
              }`}
            >
              {formatCurrencyCents(remainingAfterFixed!, "BRL")}
            </dd>
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3">
            <dt className="text-[11px] font-medium uppercase tracking-wide text-slate-500">
              Aportes planejados
            </dt>
            <dd
              data-testid="dashboard-planned-contributions"
              className="mt-1 text-base font-semibold text-slate-900"
            >
              {formatCurrencyCents(
                incomeSummary.planned_contributions_cents,
                "BRL",
              )}
            </dd>
          </div>

          <div
            className={`rounded-lg border p-3 ${
              hasNegativeFree
                ? "border-rose-300 bg-rose-50"
                : "border-emerald-200 bg-emerald-50/60"
            }`}
          >
            <dt className="text-[11px] font-medium uppercase tracking-wide text-slate-500">
              Livre para gastar no mês
            </dt>
            <dd
              data-testid="dashboard-free-to-spend-card"
              className={`mt-1 text-base font-bold ${
                hasNegativeFree
                  ? "text-rose-700"
                  : freeToSpend! > 0
                    ? "text-emerald-700"
                    : "text-slate-900"
              }`}
            >
              {formatCurrencyCents(freeToSpend!, "BRL")}
            </dd>
          </div>
        </dl>
      )}

      {showForm ? (
        <form
          onSubmit={handleSubmit}
          className="mt-4 flex flex-col gap-2.5 sm:flex-row sm:items-end"
        >
          <div className="flex-1 sm:max-w-xs">
            <label
              htmlFor="monthly-net-income"
              className="block text-xs font-medium text-slate-700"
            >
              Renda líquida mensal (R$)
            </label>
            <input
              id="monthly-net-income"
              name="monthly_net_income"
              type="text"
              inputMode="decimal"
              value={inputValue}
              onChange={(event) => setInputValue(event.target.value)}
              placeholder="5.500,00"
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900"
            />
          </div>

          <div className="flex items-center gap-2">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center justify-center rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {saving
                ? "Salvando..."
                : isConfigured
                  ? "Atualizar renda"
                  : "Salvar renda"}
            </button>

            {isConfigured ? (
              <button
                type="button"
                onClick={handleCancelEdit}
                disabled={saving}
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-60"
              >
                Cancelar
              </button>
            ) : null}
          </div>
        </form>
      ) : null}

      {error ? (
        <p role="alert" className="mt-2.5 text-xs font-medium text-rose-600">
          {error}
        </p>
      ) : null}
    </section>
  );
}
