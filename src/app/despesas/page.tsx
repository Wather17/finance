import { getDb } from "@/lib/db";
import { getFixedExpensesOverview } from "@/lib/expenses-repository";
import { ExpensesWorkspace } from "@/components/expenses/ExpensesWorkspace";

export const dynamic = "force-dynamic";

export default function DespesasPage() {
  const overview = getFixedExpensesOverview(getDb());

  return <ExpensesWorkspace initialData={overview} />;
}
