"use client";

import { useState, type FormEvent } from "react";
import {
  formatCurrencyCents,
  getTodayCivilDate,
  parseAmountToCents,
} from "@/lib/expenses";
import type { GoalTransactionType } from "@/lib/goals";

interface GoalTransactionFormProps {
  goalId: number;
  goalName: string;
  currentBalanceCents: number;
  initialType: GoalTransactionType;
  onCancel: () => void;
  onSaved: () => Promise<void>;
}

export function GoalTransactionForm({
  goalId,
  goalName,
  currentBalanceCents,
  initialType,
  onCancel,
  onSaved,
}: GoalTransactionFormProps) {
  const [type, setType] = useState<GoalTransactionType>(initialType);
  const [amountInput, setAmountInput] = useState("");
  const [occurredOn, setOccurredOn] = useState(getTodayCivilDate());
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    const amountCents = parseAmountToCents(amountInput);
    if (amountCents === null) {
      setError("Informe um valor positivo válido (ex.: 250,00).");
      return;
    }

    if (!occurredOn) {
      setError("Informe a data da movimentação.");
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch(`/api/goals/${goalId}/transactions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type,
          amount_cents: amountCents,
          occurred_on: occurredOn,
          note: note.trim(),
        }),
      });

      const data = (await response.json()) as {
        error?: string;
        details?: Record<string, string>;
      };

      if (!response.ok) {
        const detailMessage = data.details
          ? Object.values(data.details).join(" ")
          : null;
        setError(
          detailMessage || data.error || "Falha ao registrar movimentação.",
        );
        return;
      }

      await onSaved();
    } catch {
      setError("Erro de rede ao registrar movimentação.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-semibold text-slate-800">
          Movimentação em {goalName} · Saldo atual:{" "}
          {formatCurrencyCents(currentBalanceCents, "BRL")}
        </p>
        <button
          type="button"
          onClick={onCancel}
          className="text-xs font-medium text-slate-500 hover:text-slate-800"
        >
          Fechar
        </button>
      </div>

      <div className="grid gap-3 sm:grid-cols-4">
        <div>
          <label
            htmlFor={`tx-type-${goalId}`}
            className="block text-xs font-medium text-slate-700"
          >
            Tipo *
          </label>
          <select
            id={`tx-type-${goalId}`}
            value={type}
            onChange={(e) => setType(e.target.value as GoalTransactionType)}
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
          >
            <option value="deposit">Aporte (+)</option>
            <option value="withdraw">Resgate (-)</option>
          </select>
        </div>

        <div>
          <label
            htmlFor={`tx-amount-${goalId}`}
            className="block text-xs font-medium text-slate-700"
          >
            Valor (R$) *
          </label>
          <input
            id={`tx-amount-${goalId}`}
            type="text"
            inputMode="decimal"
            value={amountInput}
            onChange={(e) => setAmountInput(e.target.value)}
            placeholder="Ex.: 500,00"
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
          />
        </div>

        <div>
          <label
            htmlFor={`tx-date-${goalId}`}
            className="block text-xs font-medium text-slate-700"
          >
            Data *
          </label>
          <input
            id={`tx-date-${goalId}`}
            type="date"
            value={occurredOn}
            onChange={(e) => setOccurredOn(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
          />
        </div>

        <div>
          <label
            htmlFor={`tx-note-${goalId}`}
            className="block text-xs font-medium text-slate-700"
          >
            Nota (opcional)
          </label>
          <input
            id={`tx-note-${goalId}`}
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={500}
            placeholder="Ex.: Salário mês"
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
          />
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

      <div className="flex items-center justify-end gap-2">
        <button
          type="button"
          onClick={onCancel}
          className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
        >
          Cancelar
        </button>
        <button
          type="submit"
          disabled={submitting}
          className={`rounded-lg px-3.5 py-1.5 text-xs font-medium text-white disabled:opacity-50 ${
            type === "deposit"
              ? "bg-emerald-600 hover:bg-emerald-700"
              : "bg-amber-600 hover:bg-amber-700"
          }`}
        >
          {submitting
            ? "Registrando..."
            : type === "deposit"
              ? "Registrar aporte"
              : "Registrar resgate"}
        </button>
      </div>
    </form>
  );
}
