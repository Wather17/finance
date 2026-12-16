export default function DespesasPage() {
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
      <span className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700">
        Em breve · Issue #2
      </span>
      <h1 className="mt-3 text-2xl font-bold tracking-tight text-slate-900">
        Despesas Fixas
      </h1>
      <p className="mt-2 max-w-2xl text-sm text-slate-600">
        Aqui ficarão o cadastro de despesas fixas e assinaturas, taxas de
        câmbio (USD/EUR para BRL), próximos vencimentos e custo mensal
        consolidado.
      </p>
    </section>
  );
}
