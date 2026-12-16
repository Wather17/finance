"use client";

import Link from "next/link";
import { useCallback, useState } from "react";
import { formatCurrencyCents } from "@/lib/expenses";
import {
  formatMonthsDurationPtBr,
  formatMonthsPtBr,
  type GoalTransactionRecord,
  type GoalTransactionType,
  type GoalWithDerived,
} from "@/lib/goals";
import { GoalTransactionForm } from "@/components/goals/GoalTransactionForm";
import { GoalTransactionsHistory } from "@/components/goals/GoalTransactionsHistory";

interface GoalCardProps {
  goal: GoalWithDerived;
  monthlyFixedTotalBrlCents: number;
  busy: boolean;
  onEdit: (goal: GoalWithDerived) => void;
  onDelete: (id: number) => Promise<void>;
  onRefreshOverview: () => Promise<void>;
}

export function GoalCard({
  goal,
  monthlyFixedTotalBrlCents,
  busy,
  onEdit,
  onDelete,
  onRefreshOverview,
}: GoalCardProps) {
  const [txFormType, setTxFormType] = useState<GoalTransactionType | null>(
    null,
  );
  const [historyOpen, setHistoryOpen] = useState(false);
  const [transactions, setTransactions] = useState<GoalTransactionRecord[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const loadHistory = useCallback(async () => {
    setLoadingHistory(true);
    setHistoryError(null);
    try {
      const response = await fetch(`/api/goals/${goal.id}/transactions`, {
        cache: "no-store",
      });
      const body = (await response.json()) as {
        items?: GoalTransactionRecord[];
        error?: string;
      };
      if (!response.ok) {
        setHistoryError(body.error || "Falha ao carregar histórico.");
        return;
      }
      setTransactions(body.items ?? []);
    } catch {
      setHistoryError("Erro de rede ao carregar histórico.");
    } finally {
      setLoadingHistory(false);
    }
  }, [goal.id]);

  async function handleToggleHistory() {
    if (historyOpen) {
      setHistoryOpen(false);
      return;
    }
    setHistoryOpen(true);
    await loadHistory();
  }

  async function handleTransactionSaved() {
    setTxFormType(null);
    await onRefreshOverview();
    if (historyOpen) {
      await loadHistory();
    }
  }

  async function handleDeleteTransaction(txId: number) {
    setHistoryError(null);
    try {
      const response = await fetch(
        `/api/goals/${goal.id}/transactions/${txId}`,
        { method: "DELETE" },
      );
      const body = (await response.json()) as { error?: string };
      if (!response.ok) {
        setHistoryError(body.error || "Não foi possível remover o lançamento.");
        return;
      }
      await Promise.all([onRefreshOverview(), loadHistory()]);
    } catch {
      setHistoryError("Erro de rede ao remover lançamento.");
    }
  }

  const isEmergency = goal.kind === "emergency_fund";
  const isMonthsTarget = goal.target_mode === "months_of_fixed_expenses";
  const barWidth = Math.min(100, Math.max(0, goal.progress_percent));
  const missingFixedExpensesForTarget =
    isMonthsTarget && monthlyFixedTotalBrlCents === 0;

  return (
    <article
      data-testid={`goal-card-${goal.id}`}
      className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-base font-semibold text-slate-900">
              {goal.name}
            </h3>
            <span
              className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                isEmergency
                  ? "bg-emerald-50 text-emerald-700"
                  : "bg-slate-100 text-slate-700"
              }`}
            >
              {isEmergency ? "Reserva de Emergência" : "Caixinha"}
            </span>
            <span className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-600">
              {isMonthsTarget && goal.target_months !== null
                ? `Meta: ${formatMonthsPtBr(goal.target_months)} meses de custo fixo`
                : "Meta em valor fixo"}
            </span>
          </div>

          <div className="flex flex-wrap items-baseline gap-x-5 gap-y-1 text-sm">
            <span>
              Saldo atual:{" "}
              <strong
                data-testid={`goal-balance-${goal.id}`}
                className="text-lg font-bold text-slate-900"
              >
                {formatCurrencyCents(goal.current_balance_cents, "BRL")}
              </strong>
            </span>

            {missingFixedExpensesForTarget ? (
              <span className="text-xs text-amber-700">
                Meta efetiva indisponível (custo fixo mensal = R$ 0,00 ·{" "}
                <Link href="/despesas" className="underline hover:text-amber-900">
                  cadastrar despesas
                </Link>
                )
              </span>
            ) : (
              <span className="text-xs text-slate-600">
                Meta efetiva:{" "}
                <strong className="font-semibold text-slate-900">
                  {formatCurrencyCents(goal.effective_target_cents, "BRL")}
                </strong>
              </span>
            )}

            {goal.months_covered !== null ? (
              <span className="text-xs text-slate-600">
                Cobertura atual:{" "}
                <strong className="font-semibold text-emerald-700">
                  {formatMonthsPtBr(goal.months_covered)} meses
                </strong>{" "}
                de custo fixo
              </span>
            ) : (
              <span className="text-xs text-slate-500">
                Cobertura em meses aguarda cadastro de despesas fixas
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              setTxFormType((prev) => (prev === "deposit" ? null : "deposit"))
            }
            className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
          >
            + Aporte
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={() =>
              setTxFormType((prev) => (prev === "withdraw" ? null : "withdraw"))
            }
            className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-800 hover:bg-amber-100 disabled:opacity-50"
          >
            - Resgate
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={handleToggleHistory}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            {historyOpen ? "Ocultar extrato" : "Extrato"}
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={() => {
              setConfirmDelete(false);
              onEdit(goal);
            }}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            Editar
          </button>

          {confirmDelete ? (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  await onDelete(goal.id);
                  setConfirmDelete(false);
                }}
                className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-rose-700 disabled:opacity-50"
              >
                Confirmar exclusão
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => setConfirmDelete(false)}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
              >
                Não
              </button>
            </div>
          ) : (
            <button
              type="button"
              disabled={busy}
              onClick={() => setConfirmDelete(true)}
              className="rounded-lg border border-rose-200 bg-white px-3 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50 disabled:opacity-50"
            >
              Excluir
            </button>
          )}
        </div>
      </div>

      <div className="mt-4">
        <div className="flex items-center justify-between text-xs text-slate-600 mb-1.5">
          <span>Progresso da meta</span>
          <span className="font-semibold text-slate-900">
            {goal.effective_target_cents > 0
              ? `${goal.progress_percent.toFixed(1).replace(".", ",")}%`
              : "—"}
          </span>
        </div>
        <div
          role="progressbar"
          aria-label={`Progresso de ${goal.name}`}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.min(100, Math.round(goal.progress_percent))}
          className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100"
        >
          <div
            className={`h-full rounded-full transition-all ${
              isEmergency ? "bg-emerald-600" : "bg-slate-800"
            }`}
            style={{ width: `${barWidth}%` }}
          />
        </div>

        <p
          data-testid={`goal-projection-${goal.id}`}
          className="mt-2 text-xs text-slate-600"
        >
          {goal.monthly_contribution_cents !== null ? (
            goal.effective_target_cents <= 0 ? (
              <>
                Aporte planejado:{" "}
                <strong className="font-semibold text-slate-800">
                  {formatCurrencyCents(goal.monthly_contribution_cents, "BRL")}/mês
                </strong>{" "}
                · projeção aguarda definição do custo fixo mensal
              </>
            ) : goal.estimated_months_to_target === 0 ? (
              <>
                Aporte planejado:{" "}
                <strong className="font-semibold text-slate-800">
                  {formatCurrencyCents(goal.monthly_contribution_cents, "BRL")}/mês
                </strong>{" "}
                ·{" "}
                <strong className="font-semibold text-emerald-700">
                  Meta atingida
                </strong>
              </>
            ) : goal.estimated_months_to_target !== null ? (
              <>
                Com{" "}
                <strong className="font-semibold text-slate-800">
                  {formatCurrencyCents(goal.monthly_contribution_cents, "BRL")}/mês
                </strong>
                ,{" "}
                {goal.estimated_months_to_target === 1
                  ? "falta"
                  : "faltam"}{" "}
                <strong className="font-semibold text-emerald-700">
                  {formatMonthsDurationPtBr(goal.estimated_months_to_target)}
                </strong>{" "}
                para atingir a meta (restam{" "}
                {formatCurrencyCents(goal.remaining_to_target_cents, "BRL")})
              </>
            ) : null
          ) : goal.estimated_months_to_target === 0 ? (
            <>
              <strong className="font-semibold text-emerald-700">
                Meta atingida
              </strong>{" "}
              · sem aporte mensal planejado
            </>
          ) : (
            "Sem aporte mensal planejado"
          )}
        </p>
      </div>

      {txFormType ? (
        <GoalTransactionForm
          key={`${goal.id}-${txFormType}`}
          goalId={goal.id}
          goalName={goal.name}
          currentBalanceCents={goal.current_balance_cents}
          initialType={txFormType}
          onCancel={() => setTxFormType(null)}
          onSaved={handleTransactionSaved}
        />
      ) : null}

      {historyOpen ? (
        <GoalTransactionsHistory
          goalId={goal.id}
          items={transactions}
          loading={loadingHistory}
          error={historyError}
          onDeleteTransaction={handleDeleteTransaction}
        />
      ) : null}
    </article>
  );
}
