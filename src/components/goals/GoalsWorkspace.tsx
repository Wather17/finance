"use client";

import Link from "next/link";
import { useCallback, useState } from "react";
import { formatCurrencyCents } from "@/lib/expenses";
import {
  formatMonthsDurationPtBr,
  formatMonthsPtBr,
  type GoalWithDerived,
} from "@/lib/goals";
import type { GoalsOverview } from "@/lib/goals-repository";
import { GoalCard } from "@/components/goals/GoalCard";
import { GoalForm } from "@/components/goals/GoalForm";

interface GoalsWorkspaceProps {
  initialData: GoalsOverview;
}

export function GoalsWorkspace({ initialData }: GoalsWorkspaceProps) {
  const [overview, setOverview] = useState<GoalsOverview>(initialData);
  const [formOpen, setFormOpen] = useState(false);
  const [editingGoal, setEditingGoal] = useState<GoalWithDerived | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const refreshOverview = useCallback(async () => {
    const response = await fetch("/api/goals", { cache: "no-store" });
    if (!response.ok) {
      throw new Error("Falha ao atualizar lista de caixinhas.");
    }
    const fresh = (await response.json()) as GoalsOverview;
    setOverview(fresh);
  }, []);

  function handleOpenCreate() {
    setActionError(null);
    setEditingGoal(null);
    setFormOpen(true);
  }

  function handleOpenEdit(goal: GoalWithDerived) {
    setActionError(null);
    setEditingGoal(goal);
    setFormOpen(true);
  }

  async function handleSavedForm() {
    await refreshOverview();
    setFormOpen(false);
    setEditingGoal(null);
  }

  async function handleDelete(id: number) {
    setActionError(null);
    setBusyId(id);
    try {
      const response = await fetch(`/api/goals/${id}`, { method: "DELETE" });
      if (!response.ok) {
        const body = (await response.json()) as { error?: string };
        setActionError(body.error || "Não foi possível excluir a caixinha.");
        return;
      }
      if (editingGoal?.id === id) {
        setFormOpen(false);
        setEditingGoal(null);
      }
      await refreshOverview();
    } catch {
      setActionError("Erro de rede ao excluir caixinha.");
    } finally {
      setBusyId(null);
    }
  }

  const { summary, items, monthly_fixed_total_brl_cents } = overview;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Reserva e Caixinhas
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Acompanhe sua reserva de emergência em meses de custo fixo e suas
            caixinhas financeiras com histórico de aportes e resgates.
          </p>
        </div>

        <button
          type="button"
          onClick={handleOpenCreate}
          className="inline-flex items-center justify-center rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white shadow-xs transition hover:bg-emerald-700"
        >
          + Nova caixinha
        </button>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
            Total acumulado nas caixinhas
          </p>
          <p
            data-testid="goals-total-balance"
            className="mt-2 text-2xl font-bold tracking-tight text-slate-900"
          >
            {formatCurrencyCents(summary.total_balance_cents, "BRL")}
          </p>
          <p className="mt-1.5 text-xs text-slate-500">
            {summary.goals_count}{" "}
            {summary.goals_count === 1
              ? "caixinha cadastrada"
              : "caixinhas cadastradas"}
            {summary.total_planned_monthly_contribution_cents > 0
              ? ` · Aportes planejados: ${formatCurrencyCents(
                  summary.total_planned_monthly_contribution_cents,
                  "BRL",
                )}/mês`
              : ""}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
            Reserva de Emergência
          </p>
          <p
            data-testid="goals-emergency-balance"
            className="mt-2 text-2xl font-bold tracking-tight text-slate-900"
          >
            {formatCurrencyCents(summary.emergency_fund_balance_cents, "BRL")}
          </p>
          <p className="mt-1.5 text-xs text-slate-500">
            {summary.emergency_fund_count === 0 ? (
              "Nenhuma reserva de emergência criada ainda"
            ) : summary.emergency_fund_months_covered !== null ? (
              <>
                Cobre{" "}
                <strong className="font-semibold text-emerald-700">
                  {formatMonthsPtBr(summary.emergency_fund_months_covered)} meses
                </strong>{" "}
                do custo fixo atual
                {summary.emergency_fund_estimated_months === 0
                  ? " · Meta atingida"
                  : summary.emergency_fund_estimated_months !== null
                    ? ` · faltam ${formatMonthsDurationPtBr(
                        summary.emergency_fund_estimated_months,
                      )}`
                    : ""}
              </>
            ) : (
              "Cadastre despesas fixas para calcular a cobertura em meses"
            )}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs sm:col-span-2 lg:col-span-1">
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
            Custo fixo mensal de referência
          </p>
          <p
            data-testid="goals-monthly-fixed-ref"
            className="mt-2 text-2xl font-bold tracking-tight text-slate-900"
          >
            {formatCurrencyCents(monthly_fixed_total_brl_cents, "BRL")}
          </p>
          <p className="mt-1.5 text-xs text-slate-500">
            <Link
              href="/despesas"
              className="font-medium text-emerald-700 hover:underline"
            >
              Ajustar despesas fixas →
            </Link>
          </p>
        </div>
      </div>

      {monthly_fixed_total_brl_cents === 0 ? (
        <div
          role="status"
          className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900"
        >
          Seu custo fixo mensal ativo está em{" "}
          <strong>R$ 0,00</strong>. Caixinhas configuradas em{" "}
          <em>Meses de custo fixo</em> exibem meta efetiva R$ 0,00 e cobertura
          indisponível até que você{" "}
          <Link href="/despesas" className="font-semibold underline">
            cadastre despesas fixas em /despesas
          </Link>
          .
        </div>
      ) : null}

      {actionError ? (
        <div
          role="alert"
          className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700"
        >
          {actionError}
        </div>
      ) : null}

      {formOpen ? (
        <GoalForm
          key={editingGoal ? `edit-${editingGoal.id}` : "create"}
          editingGoal={editingGoal}
          monthlyFixedTotalBrlCents={monthly_fixed_total_brl_cents}
          onCancel={() => {
            setFormOpen(false);
            setEditingGoal(null);
          }}
          onSaved={handleSavedForm}
        />
      ) : null}

      {items.length === 0 ? (
        <section className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center shadow-xs">
          <h2 className="text-base font-semibold text-slate-900">
            Nenhuma caixinha cadastrada
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-slate-600">
            Crie sua Reserva de Emergência (por exemplo, 6 meses de custo fixo)
            ou outras caixinhas com valor-alvo fixo e registre seus aportes.
          </p>
          <button
            type="button"
            onClick={handleOpenCreate}
            className="mt-4 inline-flex items-center rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-slate-800"
          >
            Criar primeira caixinha
          </button>
        </section>
      ) : (
        <section aria-label="Lista de caixinhas" className="space-y-4">
          {items.map((goal) => (
            <GoalCard
              key={goal.id}
              goal={goal}
              monthlyFixedTotalBrlCents={monthly_fixed_total_brl_cents}
              busy={busyId === goal.id}
              onEdit={handleOpenEdit}
              onDelete={handleDelete}
              onRefreshOverview={refreshOverview}
            />
          ))}
        </section>
      )}
    </div>
  );
}
