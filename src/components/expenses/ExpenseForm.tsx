"use client";

import { useState, type FormEvent } from "react";
import {
  BILLING_CYCLES,
  formatCentsAsInput,
  getTodayCivilDate,
  parseAmountToCents,
  SUPPORTED_CURRENCIES,
  type BillingCycle,
  type Currency,
  type FixedExpenseWithDerived,
} from "@/lib/expenses";

interface ExpenseFormProps {
  editingExpense: FixedExpenseWithDerived | null;
  onCancel: () => void;
  onSaved: () => Promise<void>;
}

const CYCLE_LABELS: Record<BillingCycle, string> = {
  weekly: "Semanal",
  monthly: "Mensal",
  quarterly: "Trimestral",
  annual: "Anual",
};

export function ExpenseForm({
  editingExpense,
  onCancel,
  onSaved,
}: ExpenseFormProps) {
  const isEditing = editingExpense !== null;

  const [name, setName] = useState(editingExpense?.name ?? "");
  const [amountInput, setAmountInput] = useState(
    editingExpense ? formatCentsAsInput(editingExpense.amount_cents) : "",
  );
  const [currency, setCurrency] = useState<Currency>(
    editingExpense?.currency ?? "BRL",
  );
  const [billingCycle, setBillingCycle] = useState<BillingCycle>(
    editingExpense?.billing_cycle ?? "monthly",
  );
  const [dueDay, setDueDay] = useState(
    editingExpense?.due_day !== null && editingExpense?.due_day !== undefined
      ? String(editingExpense.due_day)
      : "10",
  );
  const [nextDueDate, setNextDueDate] = useState(
    editingExpense?.next_due_date ?? getTodayCivilDate(),
  );
  const [notes, setNotes] = useState(editingExpense?.notes ?? "");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    const trimmedName = name.trim();
    if (!trimmedName) {
      setError("Informe o nome da despesa ou assinatura.");
      return;
    }

    const amountCents = parseAmountToCents(amountInput);
    if (amountCents === null) {
      setError("Informe um valor positivo válido (ex.: 49,90).");
      return;
    }

    let parsedDueDay: number | null = null;
    let parsedNextDueDate: string | null = null;

    if (billingCycle === "monthly") {
      const dayNumber = Number(dueDay);
      if (!Number.isInteger(dayNumber) || dayNumber < 1 || dayNumber > 31) {
        setError("Informe um dia de vencimento entre 1 e 31.");
        return;
      }
      parsedDueDay = dayNumber;
      parsedNextDueDate = null;
    } else {
      if (!nextDueDate) {
        setError("Informe a próxima data de vencimento.");
        return;
      }
      parsedNextDueDate = nextDueDate;
      parsedDueDay = null;
    }

    setSubmitting(true);
    try {
      const endpoint = isEditing
        ? `/api/fixed-expenses/${editingExpense.id}`
        : "/api/fixed-expenses";
      const method = isEditing ? "PATCH" : "POST";

      const response = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: trimmedName,
          amount_cents: amountCents,
          currency,
          billing_cycle: billingCycle,
          due_day: parsedDueDay,
          next_due_date: parsedNextDueDate,
          notes: notes.trim(),
        }),
      });

      const data = (await response.json()) as {
        error?: string;
        details?: Record<string, string>;
      };

      if (!response.ok) {
        const detailsMsg = data.details
          ? Object.values(data.details).join(" ")
          : null;
        setError(detailsMsg || data.error || "Erro ao salvar despesa fixa.");
        return;
      }

      await onSaved();
    } catch {
      setError("Erro de rede ao salvar despesa fixa.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section
      aria-labelledby="expense-form-heading"
      className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
    >
      <div className="flex items-center justify-between gap-2">
        <h2
          id="expense-form-heading"
          className="text-base font-semibold text-slate-900"
        >
          {isEditing ? `Editar: ${editingExpense.name}` : "Nova despesa fixa"}
        </h2>
        <button
          type="button"
          onClick={onCancel}
          className="rounded-lg px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900"
        >
          Cancelar
        </button>
      </div>

      <form onSubmit={handleSubmit} className="mt-4 space-y-4">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="sm:col-span-2">
            <label
              htmlFor="expense-name"
              className="block text-xs font-medium text-slate-700"
            >
              Nome *
            </label>
            <input
              id="expense-name"
              name="name"
              type="text"
              required
              maxLength={120}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex.: Aluguel, ChatGPT Plus, Internet"
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900"
            />
          </div>

          <div>
            <label
              htmlFor="expense-amount"
              className="block text-xs font-medium text-slate-700"
            >
              Valor *
            </label>
            <input
              id="expense-amount"
              name="amount"
              type="text"
              inputMode="decimal"
              required
              value={amountInput}
              onChange={(e) => setAmountInput(e.target.value)}
              placeholder="49,90"
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900"
            />
          </div>

          <div>
            <label
              htmlFor="expense-currency"
              className="block text-xs font-medium text-slate-700"
            >
              Moeda *
            </label>
            <select
              id="expense-currency"
              name="currency"
              value={currency}
              onChange={(e) => setCurrency(e.target.value as Currency)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900"
            >
              {SUPPORTED_CURRENCIES.map((code) => (
                <option key={code} value={code}>
                  {code}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <label
              htmlFor="expense-cycle"
              className="block text-xs font-medium text-slate-700"
            >
              Recorrência *
            </label>
            <select
              id="expense-cycle"
              name="billing_cycle"
              value={billingCycle}
              onChange={(e) => setBillingCycle(e.target.value as BillingCycle)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900"
            >
              {BILLING_CYCLES.map((cycle) => (
                <option key={cycle} value={cycle}>
                  {CYCLE_LABELS[cycle]}
                </option>
              ))}
            </select>
          </div>

          {billingCycle === "monthly" ? (
            <div>
              <label
                htmlFor="expense-due-day"
                className="block text-xs font-medium text-slate-700"
              >
                Dia do vencimento (1 a 31) *
              </label>
              <input
                id="expense-due-day"
                name="due_day"
                type="number"
                min={1}
                max={31}
                required
                value={dueDay}
                onChange={(e) => setDueDay(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900"
              />
              <p className="mt-1 text-[11px] text-slate-500">
                Ajustado automaticamente em meses mais curtos (ex.: dia 31 em
                fev).
              </p>
            </div>
          ) : (
            <div>
              <label
                htmlFor="expense-next-due-date"
                className="block text-xs font-medium text-slate-700"
              >
                Próxima data de vencimento *
              </label>
              <input
                id="expense-next-due-date"
                name="next_due_date"
                type="date"
                required
                value={nextDueDate}
                onChange={(e) => setNextDueDate(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900"
              />
            </div>
          )}

          <div className="sm:col-span-2 lg:col-span-1">
            <label
              htmlFor="expense-notes"
              className="block text-xs font-medium text-slate-700"
            >
              Observações (opcional)
            </label>
            <input
              id="expense-notes"
              name="notes"
              type="text"
              maxLength={500}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ex.: Cartão final 1234"
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900"
            />
          </div>
        </div>

        {error ? (
          <p role="alert" className="text-xs font-medium text-rose-600">
            {error}
          </p>
        ) : null}

        <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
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
            className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting
              ? "Salvando..."
              : isEditing
                ? "Salvar alterações"
                : "Adicionar despesa"}
          </button>
        </div>
      </form>
    </section>
  );
}
