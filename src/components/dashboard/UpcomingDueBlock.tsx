import Link from "next/link";
import type { UpcomingDueExpense } from "@/lib/dashboard";
import { formatCivilDateBr, formatCurrencyCents } from "@/lib/expenses";

interface UpcomingDueBlockProps {
  items: UpcomingDueExpense[];
  activeExpensesCount: number;
}

function getDueBadgeLabel(daysUntilDue: number): string {
  if (daysUntilDue === 0) return "Hoje";
  if (daysUntilDue === 1) return "Amanhã";
  return `Em ${daysUntilDue} dias`;
}

export function UpcomingDueBlock({
  items,
  activeExpensesCount,
}: UpcomingDueBlockProps) {
  return (
    <section
      aria-labelledby="dashboard-upcoming-heading"
      className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2
            id="dashboard-upcoming-heading"
            className="text-base font-semibold text-slate-900"
          >
            Próximos vencimentos (30 dias)
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Vencimentos nos próximos 7 dias ficam destacados para ação rápida.
          </p>
        </div>

        <Link
          href="/despesas"
          className="shrink-0 text-xs font-medium text-emerald-700 hover:underline"
        >
          Ver despesas →
        </Link>
      </div>

      {items.length === 0 ? (
        <div className="mt-4 rounded-lg border border-dashed border-slate-200 bg-slate-50 p-4 text-xs text-slate-600">
          {activeExpensesCount === 0 ? (
            <>
              Nenhuma despesa fixa ativa cadastrada.{" "}
              <Link
                href="/despesas"
                className="font-semibold text-emerald-700 underline"
              >
                Adicione sua primeira despesa
              </Link>{" "}
              para visualizar os vencimentos dos próximos 30 dias.
            </>
          ) : (
            "Nenhuma despesa ativa vence nos próximos 30 dias."
          )}
        </div>
      ) : (
        <ul className="mt-4 divide-y divide-slate-200">
          {items.map((item) => (
            <li
              key={item.id}
              data-testid={`upcoming-due-${item.id}`}
              className={`flex flex-col gap-2 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between ${
                item.is_urgent
                  ? "-mx-2 rounded-lg bg-amber-50/80 px-2"
                  : ""
              }`}
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-medium text-slate-900">
                    {item.name}
                  </span>
                  <span
                    className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                      item.is_urgent
                        ? "bg-amber-200/80 text-amber-900"
                        : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    {getDueBadgeLabel(item.days_until_due)}
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-slate-500">
                  Vence em {formatCivilDateBr(item.due_date)}
                </p>
              </div>

              <div className="text-left sm:text-right">
                <p className="text-sm font-semibold text-slate-900">
                  {formatCurrencyCents(item.amount_cents, item.currency)}
                </p>
                {item.currency !== "BRL" ? (
                  <p className="text-[11px] text-slate-500">
                    ~ {formatCurrencyCents(item.monthly_brl_cents, "BRL")}/mês
                  </p>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
