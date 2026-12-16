"use client";

import { useCallback, useState } from "react";
import type { FixedExpenseWithDerived } from "@/lib/expenses";
import type { FixedExpensesOverview } from "@/lib/expenses-repository";
import { ExchangeRatesPanel } from "@/components/expenses/ExchangeRatesPanel";
import { ExpenseForm } from "@/components/expenses/ExpenseForm";
import { ExpensesList } from "@/components/expenses/ExpensesList";
import { ExpensesSummaryCards } from "@/components/expenses/ExpensesSummaryCards";

interface ExpensesWorkspaceProps {
  initialData: FixedExpensesOverview;
}

export function ExpensesWorkspace({ initialData }: ExpensesWorkspaceProps) {
  const [overview, setOverview] = useState<FixedExpensesOverview>(initialData);
  const [formOpen, setFormOpen] = useState(false);
  const [editingExpense, setEditingExpense] =
    useState<FixedExpenseWithDerived | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const refreshOverview = useCallback(async () => {
    const response = await fetch("/api/fixed-expenses", { cache: "no-store" });
    if (!response.ok) {
      throw new Error("Falha ao atualizar lista de despesas.");
    }
    const fresh = (await response.json()) as FixedExpensesOverview;
    setOverview(fresh);
  }, []);

  function handleOpenCreate() {
    setActionError(null);
    setEditingExpense(null);
    setFormOpen(true);
  }

  function handleOpenEdit(expense: FixedExpenseWithDerived) {
    setActionError(null);
    setEditingExpense(expense);
    setFormOpen(true);
  }

  function handleCancelForm() {
    setFormOpen(false);
    setEditingExpense(null);
  }

  async function handleSavedForm() {
    await refreshOverview();
    setFormOpen(false);
    setEditingExpense(null);
  }

  async function handleToggleStatus(expense: FixedExpenseWithDerived) {
    setActionError(null);
    setBusyId(expense.id);
    const nextStatus = expense.status === "active" ? "paused" : "active";

    try {
      const response = await fetch(`/api/fixed-expenses/${expense.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });

      if (!response.ok) {
        const body = (await response.json()) as { error?: string };
        setActionError(
          body.error || "Não foi possível alterar o status da despesa.",
        );
        return;
      }

      await refreshOverview();
    } catch {
      setActionError("Erro de rede ao atualizar status.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete(id: number) {
    setActionError(null);
    setBusyId(id);

    try {
      const response = await fetch(`/api/fixed-expenses/${id}`, {
        method: "DELETE",
      });

      if (!response.ok) {
        const body = (await response.json()) as { error?: string };
        setActionError(body.error || "Não foi possível excluir a despesa.");
        return;
      }

      if (editingExpense?.id === id) {
        setFormOpen(false);
        setEditingExpense(null);
      }
      await refreshOverview();
    } catch {
      setActionError("Erro de rede ao excluir despesa.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Despesas Fixas e Assinaturas
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Gerencie contas recorrentes em BRL, USD ou EUR e acompanhe o custo
            mensal consolidado.
          </p>
        </div>

        <button
          type="button"
          onClick={handleOpenCreate}
          className="inline-flex items-center justify-center rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white shadow-xs transition hover:bg-emerald-700"
        >
          + Nova despesa
        </button>
      </div>

      <ExpensesSummaryCards
        summary={overview.summary}
        exchangeRates={overview.exchange_rates}
      />

      <ExchangeRatesPanel
        exchangeRates={overview.exchange_rates}
        onRatesUpdated={refreshOverview}
      />

      {actionError ? (
        <div
          role="alert"
          className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700"
        >
          {actionError}
        </div>
      ) : null}

      {formOpen ? (
        <ExpenseForm
          key={editingExpense ? `edit-${editingExpense.id}` : "create"}
          editingExpense={editingExpense}
          onCancel={handleCancelForm}
          onSaved={handleSavedForm}
        />
      ) : null}

      <ExpensesList
        items={overview.items}
        busyId={busyId}
        onCreateClick={handleOpenCreate}
        onEdit={handleOpenEdit}
        onToggleStatus={handleToggleStatus}
        onDelete={handleDelete}
      />
    </div>
  );
}
