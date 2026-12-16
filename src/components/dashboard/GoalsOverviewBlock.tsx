import Link from "next/link";
import { formatCurrencyCents } from "@/lib/expenses";
import {
  formatMonthsDurationPtBr,
  formatMonthsPtBr,
  type GoalWithDerived,
} from "@/lib/goals";

interface GoalsOverviewBlockProps {
  items: GoalWithDerived[];
  totalBalanceCents: number;
}

export function GoalsOverviewBlock({
  items,
  totalBalanceCents,
}: GoalsOverviewBlockProps) {
  return (
    <section
      aria-labelledby="dashboard-goals-heading"
      className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2
            id="dashboard-goals-heading"
            className="text-base font-semibold text-slate-900"
          >
            Resumo das caixinhas
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Total acumulado:{" "}
            <strong className="font-semibold text-slate-800">
              {formatCurrencyCents(totalBalanceCents, "BRL")}
            </strong>
          </p>
        </div>

        <Link
          href="/metas"
          className="shrink-0 text-xs font-medium text-emerald-700 hover:underline"
        >
          Aportes e resgates →
        </Link>
      </div>

      {items.length === 0 ? (
        <div className="mt-4 rounded-lg border border-dashed border-slate-200 bg-slate-50 p-4 text-xs text-slate-600">
          Nenhuma caixinha cadastrada ainda.{" "}
          <Link
            href="/metas"
            className="font-semibold text-emerald-700 underline"
          >
            Crie sua primeira caixinha em /metas
          </Link>{" "}
          para organizar reserva de emergência e objetivos financeiros.
        </div>
      ) : (
        <ul className="mt-4 space-y-3">
          {items.map((goal) => {
            const isEmergency = goal.kind === "emergency_fund";
            const barWidth = Math.min(100, Math.max(0, goal.progress_percent));

            return (
              <li
                key={goal.id}
                data-testid={`dashboard-goal-${goal.id}`}
                className="rounded-lg border border-slate-200 p-3.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-slate-900">
                      {goal.name}
                    </span>
                    <span
                      className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium ${
                        isEmergency
                          ? "bg-emerald-50 text-emerald-700"
                          : "bg-slate-100 text-slate-700"
                      }`}
                    >
                      {isEmergency ? "Reserva" : "Caixinha"}
                    </span>
                  </div>

                  <span className="text-sm font-bold text-slate-900">
                    {formatCurrencyCents(goal.current_balance_cents, "BRL")}
                  </span>
                </div>

                <div className="mt-2">
                  <div className="mb-1 flex items-center justify-between text-xs text-slate-500">
                    <span>
                      {goal.effective_target_cents > 0
                        ? `Meta: ${formatCurrencyCents(
                            goal.effective_target_cents,
                            "BRL",
                          )}`
                        : "Meta em meses aguarda custo fixo"}
                      {goal.months_covered !== null
                        ? ` · ${formatMonthsPtBr(goal.months_covered)} meses`
                        : ""}
                    </span>
                    <span className="font-medium text-slate-700">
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
                    aria-valuenow={Math.min(
                      100,
                      Math.round(goal.progress_percent),
                    )}
                    className="h-2 w-full overflow-hidden rounded-full bg-slate-100"
                  >
                    <div
                      className={`h-full rounded-full ${
                        isEmergency ? "bg-emerald-600" : "bg-slate-800"
                      }`}
                      style={{ width: `${barWidth}%` }}
                    />
                  </div>

                  <p className="mt-1.5 text-xs text-slate-600">
                    {goal.monthly_contribution_cents !== null ? (
                      goal.effective_target_cents <= 0 ? (
                        <>
                          Aporte:{" "}
                          <strong className="font-medium text-slate-800">
                            {formatCurrencyCents(
                              goal.monthly_contribution_cents,
                              "BRL",
                            )}
                            /mês
                          </strong>{" "}
                          · projeção aguarda custo fixo
                        </>
                      ) : goal.estimated_months_to_target === 0 ? (
                        <>
                          Aporte:{" "}
                          <strong className="font-medium text-slate-800">
                            {formatCurrencyCents(
                              goal.monthly_contribution_cents,
                              "BRL",
                            )}
                            /mês
                          </strong>{" "}
                          ·{" "}
                          <strong className="font-medium text-emerald-700">
                            Meta atingida
                          </strong>
                        </>
                      ) : goal.estimated_months_to_target !== null ? (
                        <>
                          Com{" "}
                          <strong className="font-medium text-slate-800">
                            {formatCurrencyCents(
                              goal.monthly_contribution_cents,
                              "BRL",
                            )}
                            /mês
                          </strong>
                          ,{" "}
                          {goal.estimated_months_to_target === 1
                            ? "falta"
                            : "faltam"}{" "}
                          <strong className="font-medium text-emerald-700">
                            {formatMonthsDurationPtBr(
                              goal.estimated_months_to_target,
                            )}
                          </strong>{" "}
                          para atingir a meta
                        </>
                      ) : null
                    ) : goal.estimated_months_to_target === 0 ? (
                      <>
                        <strong className="font-medium text-emerald-700">
                          Meta atingida
                        </strong>{" "}
                        · sem aporte planejado
                      </>
                    ) : (
                      "Sem aporte mensal planejado"
                    )}
                  </p>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
