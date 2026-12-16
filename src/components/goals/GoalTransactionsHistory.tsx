"use client";

import { useState } from "react";
import { formatCivilDateBr, formatCurrencyCents } from "@/lib/expenses";
import type { GoalTransactionRecord } from "@/lib/goals";

interface GoalTransactionsHistoryProps {
  goalId: number;
  items: GoalTransactionRecord[];
  loading: boolean;
  error: string | null;
  onDeleteTransaction: (txId: number) => Promise<void>;
}

export function GoalTransactionsHistory({
  goalId,
  items,
  loading,
  error,
  onDeleteTransaction,
}: GoalTransactionsHistoryProps) {
  const [confirmTxId, setConfirmTxId] = useState<number | null>(null);
  const [deletingTxId, setDeletingTxId] = useState<number | null>(null);

  return (
    <div
      data-testid={`goal-history-${goalId}`}
      className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-4"
    >
      <div className="flex items-center justify-between">
        <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-600">
          Histórico de lançamentos
        </h4>
        <span className="text-xs text-slate-500">
          {items.length} {items.length === 1 ? "registro" : "registros"}
        </span>
      </div>

      {error ? (
        <p
          role="alert"
          className="mt-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700"
        >
          {error}
        </p>
      ) : null}

      {loading ? (
        <p className="mt-3 text-xs text-slate-500">Carregando histórico...</p>
      ) : items.length === 0 ? (
        <p className="mt-3 text-xs text-slate-500">
          Nenhum aporte ou resgate registrado nesta caixinha ainda.
        </p>
      ) : (
        <ul className="mt-3 divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
          {items.map((tx) => {
            const isDeposit = tx.type === "deposit";
            const isConfirming = confirmTxId === tx.id;
            const isBusy = deletingTxId === tx.id;

            return (
              <li
                key={tx.id}
                data-testid={`goal-tx-${tx.id}`}
                className="flex flex-col gap-2 px-3 py-2.5 text-xs sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium ${
                      isDeposit
                        ? "bg-emerald-50 text-emerald-700"
                        : "bg-amber-100 text-amber-800"
                    }`}
                  >
                    {isDeposit ? "Aporte" : "Resgate"}
                  </span>
                  <span className="font-semibold text-slate-900">
                    {isDeposit ? "+" : "-"}{" "}
                    {formatCurrencyCents(tx.amount_cents, "BRL")}
                  </span>
                  <span className="text-slate-500">
                    em {formatCivilDateBr(tx.occurred_on)}
                  </span>
                  {tx.note ? (
                    <span className="text-slate-600">· {tx.note}</span>
                  ) : null}
                </div>

                <div className="flex items-center gap-1.5">
                  {isConfirming ? (
                    <>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={async () => {
                          setDeletingTxId(tx.id);
                          try {
                            await onDeleteTransaction(tx.id);
                            setConfirmTxId(null);
                          } finally {
                            setDeletingTxId(null);
                          }
                        }}
                        className="rounded-md bg-rose-600 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-rose-700 disabled:opacity-50"
                      >
                        {isBusy ? "Removendo..." : "Confirmar"}
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => setConfirmTxId(null)}
                        className="rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-50"
                      >
                        Não
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => setConfirmTxId(tx.id)}
                      className="rounded-md border border-rose-200 bg-white px-2.5 py-1 text-[11px] font-medium text-rose-700 hover:bg-rose-50 disabled:opacity-50"
                    >
                      Remover
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
