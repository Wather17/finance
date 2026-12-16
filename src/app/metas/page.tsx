import { getDb } from "@/lib/db";
import { getGoalsOverview } from "@/lib/goals-repository";
import { GoalsWorkspace } from "@/components/goals/GoalsWorkspace";

export const dynamic = "force-dynamic";

export default function MetasPage() {
  const overview = getGoalsOverview(getDb());

  return <GoalsWorkspace initialData={overview} />;
}
