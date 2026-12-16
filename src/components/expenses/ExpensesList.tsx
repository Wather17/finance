"use client";

import { useState } from "react";
import {
  diffCivilDays,
  formatCivilDateBr,
  formatCurrencyCents,
  getTodayCivilDate,
  type BillingCycle,
  type FixedExpenseWithDerived,
} from "@/lib/expenses";

interface ExpensesListProps {
  items: FixedExpenseWithDerived[];
  busyId: number | null;
  onCreateClick: () => void;
  onEdit: (expense: FixedExpenseWithDerived) => void;
  onToggleStatus: (expense: FixedExpenseWithDerived) => Promise<void>;
  onDelete: (id: number) => Promise<void>;
}

const CYCLE_SHORT: Record<BillingCycle, string> = {
  weekly: "semana",
  monthly: "mês",
  quarterly: "trimestre",
  annual: "ano",
};

const CYCLE_BADGE: Record<BillingCycle, string> = {
  weekly: "Semanal",
  monthly: "Mensal",
  quarterly: "Trimestral",
  annual: "Anual",
};

function getRelativeDueLabel(nextDueDate: string, today: string): string {
  const days = diffCivilDays(today, nextDueDate);
  if (days <= 0) return "Hoje";
  if (days === 1) return "Amanhã";
  return `Em ${days} dias`;
}

export function ExpensesList({
  items,
  busyId,
  onCreateClick,
  onEdit,
  onToggleStatus,
  onDelete,
}: ExpensesListProps) {
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const today = getTodayCivilDate();

  if (items.length === 0) {
    return (
      <section className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center shadow-xs">
        <h2 className="text-base font-semibold text-slate-900">
          Nenhuma despesa fixa cadastrada
        </h2>
        <p className="mx-auto mt-2 max-w-md text-sm text-slate-600">
          Cadastre aluguel, internet, energia e assinaturas em BRL, USD ou EUR
          para acompanhar seu custo mensal comprometido e próximos vencimentos.
        </p>
        <button
          type="button"
          onClick={onCreateClick}
          className="mt-4 inline-flex items-center rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-slate-800"
        >
          Cadastrar primeira despesa
        </button>
      </section>
    );
  }

  return (
    <section
      aria-labelledby="expenses-list-heading"
      className="rounded-xl border border-slate-200 bg-white shadow-xs"
    >
      <div className="border-b border-slate-200 px-5 py-4">
        <h2
          id="expenses-list-heading"
          className="text-base font-semibold text-slate-900"
        >
          Despesas fixas e assinaturas
        </h2>
      </div>

      <ul className="divide-y divide-slate-200">
        {items.map((item) => {
          const isPaused = item.status === "paused";
          const isBusy = busyId === item.id;
          const isConfirmingDelete = confirmDeleteId === item.id;
          const dueLabel = getRelativeDueLabel(
            item.computed_next_due_date,
            today,
          );

          return (
            <li
              key={item.id}
              data-testid={`expense-row-${item.id}`}
              className={`flex flex-col gap-4 p-5 transition-colors sm:flex-row sm:items-center sm:justify-between ${
                isPaused ? "bg-slate-50/80" : "bg-white"
              }`}
            >
              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <h3
                    className={`text-sm font-semibold ${
                      isPaused
                        ? "text-slate-500 line-through"
                        : "text-slate-900"
                    }`}
                  >
                    {item.name}
                  </h3>

                  <span
                    className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium ${
                      isPaused
                        ? "bg-amber-100 text-amber-800"
                        : "bg-emerald-50 text-emerald-700"
                    }`}
                  >
                    {isPaused ? "Pausada" : "Ativa"}
                  </span>

                  <span className="inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                    {CYCLE_BADGE[item.billing_cycle]}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                  <span>
                    Original:{" "}
                    <strong className="font-medium text-slate-900">
                      {formatCurrencyCents(item.amount_cents, item.currency)} /{" "}
                      {CYCLE_SHORT[item.billing_cycle]}
                    </strong>
                  </span>

                  <span>
                    Equivalente mensal:{" "}
                    <strong className="font-medium text-slate-900">
                      {formatCurrencyCents(item.monthly_brl_cents, "BRL")}
                    </strong>
                    {isPaused ? (
                      <span className="ml-1 text-amber-700">
                        (fora do total)
                      </span>
                    ) : null}
                  </span>

                  <span>
                    Próx. vencimento:{" "}
                    <strong className="font-medium text-slate-900">
                      {formatCivilDateBr(item.computed_next_due_date)}
                    </strong>{" "}
                    <span className="text-slate-500">({dueLabel})</span>
                  </span>
                </div>

                {item.notes ? (
                  <p className="text-xs text-slate-500">{item.notes}</p>
                ) : null}
              </div>

              <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => onToggleStatus(item)}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                >
                  {isPaused ? "Reativar" : "Pausar"}
                </button>

                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => {
                    setConfirmDeleteId(null);
                    onEdit(item);
                  }}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                >
                  Editar
                </button>

                {isConfirmingDelete ? (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={async () => {
                        await onDelete(item.id);
                        setConfirmDeleteId(null);
                      }}
                      className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-rose-700 disabled:opacity-50"
                    >
                      Confirmar exclusão
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => setConfirmDeleteId(null)}
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
                    >
                      Não
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => setConfirmDeleteId(item.id)}
                    className="rounded-lg border border-rose-200 bg-white px-3 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50 disabled:opacity-50"
                  >
                    Excluir
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
