import Link from "next/link";
import type { EmergencyFundDashboardBlock } from "@/lib/dashboard";
import { formatCurrencyCents } from "@/lib/expenses";
import {
  formatMonthsDurationPtBr,
  formatMonthsPtBr,
} from "@/lib/goals";

interface EmergencyFundBlockProps {
  emergencyFund: EmergencyFundDashboardBlock;
}

export function EmergencyFundBlock({ emergencyFund }: EmergencyFundBlockProps) {
  const barWidth = Math.min(100, Math.max(0, emergencyFund.progress_percent));

  return (
    <section
      aria-labelledby="dashboard-emergency-heading"
      className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs flex flex-col justify-between"
    >
      <div>
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
              Termômetro da reserva de emergência
            </p>
            <h2
              id="dashboard-emergency-heading"
              data-testid="dashboard-emergency-balance"
              className="mt-2 text-3xl font-bold tracking-tight text-slate-900"
            >
              {formatCurrencyCents(emergencyFund.total_balance_cents, "BRL")}
            </h2>
          </div>

          <Link
            href="/metas"
            className="shrink-0 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
          >
            Aportar →
          </Link>
        </div>

        {emergencyFund.count === 0 ? (
          <div className="mt-4 rounded-lg border border-dashed border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
            Nenhuma caixinha de Reserva de Emergência cadastrada ainda.{" "}
            <Link
              href="/metas"
              className="font-semibold text-emerald-700 underline"
            >
              Criar reserva em /metas
            </Link>{" "}
            para acompanhar quantos meses do seu custo fixo já estão cobertos.
          </div>
        ) : (
          <div className="mt-3 space-y-3">
            {emergencyFund.months_covered !== null ? (
              <p className="text-sm text-slate-700">
                Cobertura atual:{" "}
                <strong
                  data-testid="dashboard-emergency-months"
                  className="font-bold text-emerald-700"
                >
                  {formatMonthsPtBr(emergencyFund.months_covered)} meses
                </strong>{" "}
                de custo fixo
              </p>
            ) : (
              <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                Cobertura em meses aguarda despesas fixas ativas.{" "}
                <Link href="/despesas" className="font-semibold underline">
                  Cadastrar em /despesas
                </Link>
                .
              </p>
            )}

            <div>
              <div className="mb-1.5 flex items-center justify-between text-xs text-slate-600">
                <span>
                  {emergencyFund.total_target_cents > 0
                    ? `Meta consolidada: ${formatCurrencyCents(
                        emergencyFund.total_target_cents,
                        "BRL",
                      )}`
                    : "Meta em meses aguarda custo fixo ativo"}
                </span>
                <span className="font-semibold text-slate-900">
                  {emergencyFund.total_target_cents > 0
                    ? `${emergencyFund.progress_percent
                        .toFixed(1)
                        .replace(".", ",")}%`
                    : "—"}
                </span>
              </div>
              <div
                role="progressbar"
                aria-label="Progresso da reserva de emergência"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.min(
                  100,
                  Math.round(emergencyFund.progress_percent),
                )}
                className="h-3 w-full overflow-hidden rounded-full bg-slate-100"
              >
                <div
                  className="h-full rounded-full bg-emerald-600 transition-all"
                  style={{ width: `${barWidth}%` }}
                />
              </div>
              <p className="mt-1.5 text-xs text-slate-500">
                {emergencyFund.count}{" "}
                {emergencyFund.count === 1
                  ? "caixinha de reserva consolidada"
                  : "caixinhas de reserva consolidadas"}
              </p>

              <p
                data-testid="dashboard-emergency-projection"
                className="mt-2 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-700"
              >
                {emergencyFund.total_target_cents <= 0 ? (
                  emergencyFund.planned_monthly_contribution_cents > 0 ? (
                    <>
                      Aporte planejado:{" "}
                      <strong className="font-semibold text-slate-900">
                        {formatCurrencyCents(
                          emergencyFund.planned_monthly_contribution_cents,
                          "BRL",
                        )}
                        /mês
                      </strong>{" "}
                      · projeção aguarda custo fixo ativo
                    </>
                  ) : (
                    "Sem aporte mensal planejado"
                  )
                ) : emergencyFund.estimated_months_to_target === 0 ? (
                  <>
                    <strong className="font-semibold text-emerald-700">
                      Meta atingida
                    </strong>
                    {emergencyFund.planned_monthly_contribution_cents > 0
                      ? ` · aporte planejado: ${formatCurrencyCents(
                          emergencyFund.planned_monthly_contribution_cents,
                          "BRL",
                        )}/mês`
                      : ""}
                  </>
                ) : emergencyFund.estimated_months_to_target !== null ? (
                  <>
                    Com{" "}
                    <strong className="font-semibold text-slate-900">
                      {formatCurrencyCents(
                        emergencyFund.planned_monthly_contribution_cents,
                        "BRL",
                      )}
                      /mês
                    </strong>
                    ,{" "}
                    {emergencyFund.estimated_months_to_target === 1
                      ? "falta"
                      : "faltam"}{" "}
                    <strong className="font-semibold text-emerald-700">
                      {formatMonthsDurationPtBr(
                        emergencyFund.estimated_months_to_target,
                      )}
                    </strong>{" "}
                    para atingir a meta (faltam{" "}
                    {formatCurrencyCents(
                      emergencyFund.remaining_to_target_cents,
                      "BRL",
                    )}
                    )
                  </>
                ) : (
                  <>
                    Faltam{" "}
                    <strong className="font-semibold text-slate-900">
                      {formatCurrencyCents(
                        emergencyFund.remaining_to_target_cents,
                        "BRL",
                      )}
                    </strong>{" "}
                    · sem aporte mensal planejado
                  </>
                )}
              </p>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
