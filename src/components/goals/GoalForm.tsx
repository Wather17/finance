"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import {
  formatCentsAsInput,
  formatCurrencyCents,
  parseAmountToCents,
  parseDecimalInput,
} from "@/lib/expenses";
import {
  formatMonthsAsInput,
  formatMonthsPtBr,
  type GoalKind,
  type GoalTargetMode,
  type GoalWithDerived,
} from "@/lib/goals";

interface GoalFormProps {
  editingGoal: GoalWithDerived | null;
  monthlyFixedTotalBrlCents: number;
  onCancel: () => void;
  onSaved: () => Promise<void>;
}

export function GoalForm({
  editingGoal,
  monthlyFixedTotalBrlCents,
  onCancel,
  onSaved,
}: GoalFormProps) {
  const isEditing = editingGoal !== null;

  const [name, setName] = useState(editingGoal?.name ?? "");
  const [kind, setKind] = useState<GoalKind>(
    editingGoal?.kind ?? "emergency_fund",
  );
  const [targetMode, setTargetMode] = useState<GoalTargetMode>(
    editingGoal?.target_mode ?? "months_of_fixed_expenses",
  );
  const [targetAmountInput, setTargetAmountInput] = useState(
    editingGoal?.target_amount_cents
      ? formatCentsAsInput(editingGoal.target_amount_cents)
      : "",
  );
  const [targetMonthsInput, setTargetMonthsInput] = useState(
    editingGoal?.target_months
      ? formatMonthsAsInput(editingGoal.target_months)
      : "6",
  );
  const [monthlyContributionInput, setMonthlyContributionInput] = useState(
    editingGoal?.monthly_contribution_cents
      ? formatCentsAsInput(editingGoal.monthly_contribution_cents)
      : "",
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const parsedMonthsPreview = parseDecimalInput(targetMonthsInput);
  const effectivePreviewCents =
    targetMode === "months_of_fixed_expenses" &&
    parsedMonthsPreview !== null &&
    monthlyFixedTotalBrlCents > 0
      ? Math.round(parsedMonthsPreview * monthlyFixedTotalBrlCents)
      : null;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    const trimmedName = name.trim();
    if (!trimmedName) {
      setError("Informe o nome da caixinha.");
      return;
    }

    const trimmedContribution = monthlyContributionInput.trim();
    let monthlyContributionCents: number | null = null;
    if (trimmedContribution !== "") {
      monthlyContributionCents = parseAmountToCents(trimmedContribution);
      if (monthlyContributionCents === null) {
        setError(
          "Informe um aporte mensal planejado positivo em reais (ex.: 150,00) ou deixe em branco.",
        );
        return;
      }
    }

    let payload: Record<string, unknown>;

    if (targetMode === "fixed_amount") {
      const targetAmountCents = parseAmountToCents(targetAmountInput);
      if (targetAmountCents === null) {
        setError("Informe um valor-alvo positivo em reais (ex.: 15000,00).");
        return;
      }
      payload = {
        name: trimmedName,
        kind,
        target_mode: targetMode,
        target_amount_cents: targetAmountCents,
        monthly_contribution_cents: monthlyContributionCents,
      };
    } else {
      const targetMonths = parseDecimalInput(targetMonthsInput);
      if (targetMonths === null || targetMonths > 1200) {
        setError("Informe uma meta de meses positiva (ex.: 6 ou 3,5).");
        return;
      }
      payload = {
        name: trimmedName,
        kind,
        target_mode: targetMode,
        target_months: Math.round(targetMonths * 100) / 100,
        monthly_contribution_cents: monthlyContributionCents,
      };
    }

    setSubmitting(true);
    try {
      const endpoint = isEditing
        ? `/api/goals/${editingGoal.id}`
        : "/api/goals";
      const method = isEditing ? "PATCH" : "POST";

      const response = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = (await response.json()) as {
        error?: string;
        details?: Record<string, string>;
      };

      if (!response.ok) {
        const detailMessage = data.details
          ? Object.values(data.details).join(" ")
          : null;
        setError(detailMessage || data.error || "Falha ao salvar caixinha.");
        return;
      }

      await onSaved();
    } catch {
      setError("Erro de rede ao salvar caixinha.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section
      aria-labelledby="goal-form-heading"
      className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
    >
      <div className="flex items-center justify-between border-b border-slate-200 pb-3">
        <h2
          id="goal-form-heading"
          className="text-base font-semibold text-slate-900"
        >
          {isEditing ? `Editar caixinha: ${editingGoal.name}` : "Nova caixinha"}
        </h2>
        <button
          type="button"
          onClick={onCancel}
          className="text-xs font-medium text-slate-500 hover:text-slate-800"
        >
          Cancelar
        </button>
      </div>

      <form onSubmit={handleSubmit} className="mt-4 space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="goal-name"
              className="block text-xs font-medium text-slate-700"
            >
              Nome da caixinha *
            </label>
            <input
              id="goal-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex.: Reserva de Emergência, Troca de Notebook"
              maxLength={120}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
            />
          </div>

          <div>
            <label
              htmlFor="goal-kind"
              className="block text-xs font-medium text-slate-700"
            >
              Tipo *
            </label>
            <select
              id="goal-kind"
              value={kind}
              onChange={(e) => setKind(e.target.value as GoalKind)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
            >
              <option value="emergency_fund">Reserva de Emergência</option>
              <option value="custom">Caixinha / Meta Geral</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="goal-target-mode"
              className="block text-xs font-medium text-slate-700"
            >
              Modo da meta *
            </label>
            <select
              id="goal-target-mode"
              value={targetMode}
              onChange={(e) => setTargetMode(e.target.value as GoalTargetMode)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
            >
              <option value="months_of_fixed_expenses">
                Meses de custo fixo
              </option>
              <option value="fixed_amount">Valor fixo em R$</option>
            </select>
          </div>

          {targetMode === "fixed_amount" ? (
            <div>
              <label
                htmlFor="goal-target-amount"
                className="block text-xs font-medium text-slate-700"
              >
                Valor-alvo (R$) *
              </label>
              <input
                id="goal-target-amount"
                type="text"
                inputMode="decimal"
                value={targetAmountInput}
                onChange={(e) => setTargetAmountInput(e.target.value)}
                placeholder="Ex.: 15000,00"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
              />
            </div>
          ) : (
            <div>
              <label
                htmlFor="goal-target-months"
                className="block text-xs font-medium text-slate-700"
              >
                Meses de custo fixo *
              </label>
              <input
                id="goal-target-months"
                type="text"
                inputMode="decimal"
                value={targetMonthsInput}
                onChange={(e) => setTargetMonthsInput(e.target.value)}
                placeholder="Ex.: 6 ou 3,5"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
              />
              {monthlyFixedTotalBrlCents > 0 && effectivePreviewCents !== null ? (
                <p className="mt-1 text-xs text-slate-500">
                  Meta efetiva atual ({formatMonthsPtBr(parsedMonthsPreview!)} meses):{" "}
                  <strong className="font-medium text-slate-800">
                    {formatCurrencyCents(effectivePreviewCents, "BRL")}
                  </strong>
                </p>
              ) : monthlyFixedTotalBrlCents === 0 ? (
                <p className="mt-1 text-xs text-amber-700">
                  Custo fixo mensal está em R$ 0,00.{" "}
                  <Link href="/despesas" className="underline hover:text-amber-900">
                    Cadastre despesas fixas
                  </Link>{" "}
                  para calcular a meta em reais automaticamente.
                </p>
              ) : null}
            </div>
          )}

          <div className="sm:col-span-2">
            <label
              htmlFor="goal-monthly-contribution"
              className="block text-xs font-medium text-slate-700"
            >
              Aporte mensal planejado (R$ / mês)
            </label>
            <input
              id="goal-monthly-contribution"
              type="text"
              inputMode="decimal"
              value={monthlyContributionInput}
              onChange={(e) => setMonthlyContributionInput(e.target.value)}
              placeholder="Ex.: 150,00 (opcional — deixe em branco se não houver)"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
            />
            <p className="mt-1 text-xs text-slate-500">
              Opcional. Usado para projetar em quantos meses a meta será
              atingida e deduzido da margem livre no painel principal.
            </p>
          </div>
        </div>

        {error ? (
          <p
            role="alert"
            className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700"
          >
            {error}
          </p>
        ) : null}

        <div className="flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
          >
            {submitting
              ? "Salvando..."
              : isEditing
                ? "Salvar alterações"
                : "Criar caixinha"}
          </button>
        </div>
      </form>
    </section>
  );
}
