import Link from "next/link";

export default function HomePage() {
  return (
    <section className="space-y-6">
      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
        <span className="inline-flex items-center rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700">
          Base inicial pronta
        </span>
        <h1 className="mt-3 text-2xl font-bold tracking-tight text-slate-900">
          Resumo Financeiro
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-slate-600">
          Este painel consolidará seus custos fixos mensais, cobertura da
          reserva de emergência e progresso das caixinhas na Issue #4.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Link
          href="/despesas"
          className="group rounded-xl border border-slate-200 bg-white p-5 shadow-xs transition hover:border-slate-300"
        >
          <h2 className="text-base font-semibold text-slate-900 group-hover:text-emerald-700">
            Despesas Fixas
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Assinaturas, contas recorrentes e conversão para BRL (em
            construção na Issue #2).
          </p>
        </Link>

        <Link
          href="/metas"
          className="group rounded-xl border border-slate-200 bg-white p-5 shadow-xs transition hover:border-slate-300"
        >
          <h2 className="text-base font-semibold text-slate-900 group-hover:text-emerald-700">
            Reserva e Caixinhas
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Metas financeiras, reserva de emergência e aportes/resgates (em
            construção na Issue #3).
          </p>
        </Link>
      </div>
    </section>
  );
}
