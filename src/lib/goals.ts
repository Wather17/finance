import {
  getTodayCivilDate,
  isValidCivilDate,
  parseAmountToCents,
  parseDecimalInput,
  type ValidationResult,
} from "@/lib/expenses";

export const GOAL_KINDS = ["emergency_fund", "custom"] as const;
export type GoalKind = (typeof GOAL_KINDS)[number];

export const GOAL_TARGET_MODES = [
  "fixed_amount",
  "months_of_fixed_expenses",
] as const;
export type GoalTargetMode = (typeof GOAL_TARGET_MODES)[number];

export const GOAL_TRANSACTION_TYPES = ["deposit", "withdraw"] as const;
export type GoalTransactionType = (typeof GOAL_TRANSACTION_TYPES)[number];

export interface GoalRecord {
  id: number;
  name: string;
  kind: GoalKind;
  target_mode: GoalTargetMode;
  target_amount_cents: number | null;
  target_months: number | null;
  monthly_contribution_cents: number | null;
  created_at: string;
  updated_at: string;
}

export interface GoalTransactionRecord {
  id: number;
  goal_id: number;
  type: GoalTransactionType;
  amount_cents: number;
  occurred_on: string;
  note: string;
  created_at: string;
}

export interface GoalWithDerived extends GoalRecord {
  current_balance_cents: number;
  effective_target_cents: number;
  progress_percent: number;
  months_covered: number | null;
  remaining_to_target_cents: number;
  estimated_months_to_target: number | null;
}

export interface GoalsSummary {
  goals_count: number;
  emergency_fund_count: number;
  total_balance_cents: number;
  emergency_fund_balance_cents: number;
  emergency_fund_target_cents: number;
  emergency_fund_progress_percent: number;
  emergency_fund_months_covered: number | null;
  monthly_fixed_total_brl_cents: number;
  total_planned_monthly_contribution_cents: number;
  emergency_fund_planned_contribution_cents: number;
  emergency_fund_estimated_months: number | null;
}

export interface CreateGoalInput {
  name: string;
  kind: GoalKind;
  target_mode: GoalTargetMode;
  target_amount_cents: number | null;
  target_months: number | null;
  monthly_contribution_cents: number | null;
}

export interface UpdateGoalInput {
  name?: string;
  kind?: GoalKind;
  target_mode?: GoalTargetMode;
  target_amount_cents?: number | null;
  target_months?: number | null;
  monthly_contribution_cents?: number | null;
}

export interface CreateGoalTransactionInput {
  type: GoalTransactionType;
  amount_cents: number;
  occurred_on: string;
  note: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isGoalKind(value: unknown): value is GoalKind {
  return (
    typeof value === "string" &&
    (GOAL_KINDS as readonly string[]).includes(value)
  );
}

function isGoalTargetMode(value: unknown): value is GoalTargetMode {
  return (
    typeof value === "string" &&
    (GOAL_TARGET_MODES as readonly string[]).includes(value)
  );
}

function isGoalTransactionType(value: unknown): value is GoalTransactionType {
  return (
    typeof value === "string" &&
    (GOAL_TRANSACTION_TYPES as readonly string[]).includes(value)
  );
}

function resolvePositiveCents(
  body: Record<string, unknown>,
  centsKey: string,
  amountKey: string,
  errors: Record<string, string>,
  requiredMessage: string,
): number | null {
  if (body[centsKey] !== undefined && body[centsKey] !== null) {
    const raw = body[centsKey];
    if (typeof raw !== "number" || !Number.isSafeInteger(raw) || raw <= 0) {
      errors[centsKey] = `${centsKey} deve ser um inteiro positivo em centavos.`;
      return null;
    }
    return raw;
  }

  if (body[amountKey] !== undefined && body[amountKey] !== null) {
    const raw = body[amountKey];
    const parsed =
      typeof raw === "number" || typeof raw === "string"
        ? parseAmountToCents(raw)
        : null;
    if (parsed === null) {
      errors[amountKey] = "Valor deve ser um número positivo.";
      return null;
    }
    return parsed;
  }

  errors[centsKey] = requiredMessage;
  return null;
}

function resolveOptionalPositiveCents(
  body: Record<string, unknown>,
  centsKey: string,
  amountKey: string,
  errors: Record<string, string>,
): number | null {
  if (body[centsKey] !== undefined) {
    const raw = body[centsKey];
    if (raw === null) {
      return null;
    }
    if (typeof raw !== "number" || !Number.isSafeInteger(raw) || raw <= 0) {
      errors[centsKey] =
        `${centsKey} deve ser um inteiro positivo em centavos ou null.`;
      return null;
    }
    return raw;
  }

  if (body[amountKey] !== undefined) {
    const raw = body[amountKey];
    if (raw === null || (typeof raw === "string" && raw.trim() === "")) {
      return null;
    }
    const parsed =
      typeof raw === "number" || typeof raw === "string"
        ? parseAmountToCents(raw)
        : null;
    if (parsed === null) {
      errors[amountKey] =
        "Aporte mensal planejado deve ser um número positivo ou vazio.";
      return null;
    }
    return parsed;
  }

  return null;
}

function resolvePositiveMonths(
  raw: unknown,
  errors: Record<string, string>,
): number | null {
  if (raw === undefined || raw === null || raw === "") {
    errors.target_months =
      "target_months (> 0) é obrigatório para meta em meses de custo fixo.";
    return null;
  }

  const parsed =
    typeof raw === "number" || typeof raw === "string"
      ? parseDecimalInput(raw)
      : null;

  if (parsed === null || parsed > 1200) {
    errors.target_months =
      "target_months deve ser um número positivo (até 1200 meses).";
    return null;
  }

  return Math.round(parsed * 100) / 100;
}

/**
 * Computes current goal balance in cents exclusively from deposit minus withdraw transactions.
 */
export function computeGoalBalanceCents(
  transactions: ReadonlyArray<Pick<GoalTransactionRecord, "type" | "amount_cents">>,
): number {
  let balance = 0;
  for (const tx of transactions) {
    if (tx.type === "deposit") {
      balance += tx.amount_cents;
    } else {
      balance -= tx.amount_cents;
    }
  }
  return balance;
}

/**
 * Computes the effective BRL target in cents for a goal given the current monthly fixed expenses total.
 */
export function computeEffectiveTargetCents(
  goal: Pick<GoalRecord, "target_mode" | "target_amount_cents" | "target_months">,
  monthlyFixedTotalBrlCents: number,
): number {
  if (goal.target_mode === "fixed_amount") {
    return goal.target_amount_cents ?? 0;
  }

  if (monthlyFixedTotalBrlCents <= 0 || goal.target_months === null) {
    return 0;
  }

  return Math.round(goal.target_months * monthlyFixedTotalBrlCents);
}

/**
 * Computes percentage progress toward an effective target, avoiding division by zero.
 */
export function computeProgressPercent(
  currentBalanceCents: number,
  effectiveTargetCents: number,
): number {
  if (effectiveTargetCents <= 0 || currentBalanceCents <= 0) {
    return 0;
  }
  return Math.round((currentBalanceCents / effectiveTargetCents) * 1000) / 10;
}

/**
 * Computes how many months of fixed expenses the balance covers, or null when fixed expenses are zero.
 */
export function computeMonthsCovered(
  currentBalanceCents: number,
  monthlyFixedTotalBrlCents: number,
): number | null {
  if (monthlyFixedTotalBrlCents <= 0) {
    return null;
  }
  return Math.round((currentBalanceCents / monthlyFixedTotalBrlCents) * 10) / 10;
}

/**
 * Computes remaining amount in cents to reach the effective target (never negative).
 */
export function computeRemainingToTargetCents(
  currentBalanceCents: number,
  effectiveTargetCents: number,
): number {
  if (effectiveTargetCents <= 0) {
    return 0;
  }
  return Math.max(0, effectiveTargetCents - currentBalanceCents);
}

/**
 * Computes estimated integer months to reach the target using Math.ceil.
 * Returns null if effectiveTargetCents <= 0 or no positive monthly contribution is defined,
 * and 0 if currentBalanceCents >= effectiveTargetCents.
 */
export function computeEstimatedMonthsToTarget(
  currentBalanceCents: number,
  effectiveTargetCents: number,
  monthlyContributionCents: number | null,
): number | null {
  if (effectiveTargetCents <= 0) {
    return null;
  }
  if (currentBalanceCents >= effectiveTargetCents) {
    return 0;
  }
  if (monthlyContributionCents === null || monthlyContributionCents <= 0) {
    return null;
  }
  return Math.ceil(
    (effectiveTargetCents - currentBalanceCents) / monthlyContributionCents,
  );
}

export function enrichGoal(
  goal: GoalRecord,
  currentBalanceCents: number,
  monthlyFixedTotalBrlCents: number,
): GoalWithDerived {
  const effectiveTargetCents = computeEffectiveTargetCents(
    goal,
    monthlyFixedTotalBrlCents,
  );
  const progressPercent = computeProgressPercent(
    currentBalanceCents,
    effectiveTargetCents,
  );
  const monthsCovered = computeMonthsCovered(
    currentBalanceCents,
    monthlyFixedTotalBrlCents,
  );
  const monthlyContributionCents = goal.monthly_contribution_cents ?? null;
  const remainingToTargetCents = computeRemainingToTargetCents(
    currentBalanceCents,
    effectiveTargetCents,
  );
  const estimatedMonthsToTarget = computeEstimatedMonthsToTarget(
    currentBalanceCents,
    effectiveTargetCents,
    monthlyContributionCents,
  );

  return {
    ...goal,
    monthly_contribution_cents: monthlyContributionCents,
    current_balance_cents: currentBalanceCents,
    effective_target_cents: effectiveTargetCents,
    progress_percent: progressPercent,
    months_covered: monthsCovered,
    remaining_to_target_cents: remainingToTargetCents,
    estimated_months_to_target: estimatedMonthsToTarget,
  };
}

export function summarizeGoals(
  goals: ReadonlyArray<GoalWithDerived>,
  monthlyFixedTotalBrlCents: number,
): GoalsSummary {
  let totalBalanceCents = 0;
  let emergencyFundCount = 0;
  let emergencyFundBalanceCents = 0;
  let emergencyFundTargetCents = 0;
  let totalPlannedMonthlyContributionCents = 0;
  let emergencyFundPlannedContributionCents = 0;

  for (const goal of goals) {
    totalBalanceCents += goal.current_balance_cents;
    const plannedContribution = goal.monthly_contribution_cents ?? 0;
    totalPlannedMonthlyContributionCents += plannedContribution;
    if (goal.kind === "emergency_fund") {
      emergencyFundCount += 1;
      emergencyFundBalanceCents += goal.current_balance_cents;
      emergencyFundTargetCents += goal.effective_target_cents;
      emergencyFundPlannedContributionCents += plannedContribution;
    }
  }

  return {
    goals_count: goals.length,
    emergency_fund_count: emergencyFundCount,
    total_balance_cents: totalBalanceCents,
    emergency_fund_balance_cents: emergencyFundBalanceCents,
    emergency_fund_target_cents: emergencyFundTargetCents,
    emergency_fund_progress_percent: computeProgressPercent(
      emergencyFundBalanceCents,
      emergencyFundTargetCents,
    ),
    emergency_fund_months_covered:
      emergencyFundCount > 0
        ? computeMonthsCovered(
            emergencyFundBalanceCents,
            monthlyFixedTotalBrlCents,
          )
        : null,
    monthly_fixed_total_brl_cents: monthlyFixedTotalBrlCents,
    total_planned_monthly_contribution_cents:
      totalPlannedMonthlyContributionCents,
    emergency_fund_planned_contribution_cents:
      emergencyFundPlannedContributionCents,
    emergency_fund_estimated_months:
      emergencyFundCount > 0
        ? computeEstimatedMonthsToTarget(
            emergencyFundBalanceCents,
            emergencyFundTargetCents,
            emergencyFundPlannedContributionCents > 0
              ? emergencyFundPlannedContributionCents
              : null,
          )
        : null,
  };
}

export function formatMonthsDurationPtBr(months: number): string {
  return `${months} ${months === 1 ? "mês" : "meses"}`;
}

export function formatMonthsPtBr(months: number): string {
  return months.toFixed(1).replace(".", ",");
}

export function formatMonthsAsInput(months: number): string {
  return String(months).replace(".", ",");
}

export function validateCreateGoal(
  input: unknown,
): ValidationResult<CreateGoalInput> {
  if (!isRecord(input)) {
    return {
      ok: false,
      errors: { body: "Payload JSON deve ser um objeto." },
    };
  }

  const errors: Record<string, string> = {};

  const name = typeof input.name === "string" ? input.name.trim() : "";
  if (!name) {
    errors.name = "Nome da caixinha é obrigatório.";
  } else if (name.length > 120) {
    errors.name = "Nome deve ter no máximo 120 caracteres.";
  }

  if (!isGoalKind(input.kind)) {
    errors.kind = "kind deve ser emergency_fund ou custom.";
  }

  if (!isGoalTargetMode(input.target_mode)) {
    errors.target_mode =
      "target_mode deve ser fixed_amount ou months_of_fixed_expenses.";
  }

  let targetAmountCents: number | null = null;
  let targetMonths: number | null = null;

  if (input.target_mode === "fixed_amount") {
    targetAmountCents = resolvePositiveCents(
      input,
      "target_amount_cents",
      "target_amount",
      errors,
      "target_amount_cents (> 0) é obrigatório para meta em valor fixo.",
    );
  } else if (input.target_mode === "months_of_fixed_expenses") {
    targetMonths = resolvePositiveMonths(input.target_months, errors);
  }

  const monthlyContributionCents = resolveOptionalPositiveCents(
    input,
    "monthly_contribution_cents",
    "monthly_contribution",
    errors,
  );

  if (Object.keys(errors).length > 0) {
    return { ok: false, errors };
  }

  return {
    ok: true,
    data: {
      name,
      kind: input.kind as GoalKind,
      target_mode: input.target_mode as GoalTargetMode,
      target_amount_cents: targetAmountCents,
      target_months: targetMonths,
      monthly_contribution_cents: monthlyContributionCents,
    },
  };
}

export function validatePatchGoal(
  input: unknown,
  existing: GoalRecord,
): ValidationResult<UpdateGoalInput> {
  if (!isRecord(input)) {
    return {
      ok: false,
      errors: { body: "Payload JSON deve ser um objeto." },
    };
  }

  const errors: Record<string, string> = {};
  const patch: UpdateGoalInput = {};
  let hasChanges = false;

  if (input.name !== undefined) {
    hasChanges = true;
    const name = typeof input.name === "string" ? input.name.trim() : "";
    if (!name) {
      errors.name = "Nome não pode ser vazio.";
    } else if (name.length > 120) {
      errors.name = "Nome deve ter no máximo 120 caracteres.";
    } else {
      patch.name = name;
    }
  }

  if (input.kind !== undefined) {
    hasChanges = true;
    if (!isGoalKind(input.kind)) {
      errors.kind = "kind deve ser emergency_fund ou custom.";
    } else {
      patch.kind = input.kind;
    }
  }

  if (input.target_mode !== undefined) {
    hasChanges = true;
    if (!isGoalTargetMode(input.target_mode)) {
      errors.target_mode =
        "target_mode deve ser fixed_amount ou months_of_fixed_expenses.";
    } else {
      patch.target_mode = input.target_mode;
    }
  }

  const effectiveMode = patch.target_mode ?? existing.target_mode;

  const hasAmountInput =
    input.target_amount_cents !== undefined || input.target_amount !== undefined;
  const hasNonNullAmountInput =
    (input.target_amount_cents !== undefined &&
      input.target_amount_cents !== null) ||
    (input.target_amount !== undefined && input.target_amount !== null);
  const hasMonthsInput = input.target_months !== undefined;
  const hasMonthlyContributionInput =
    input.monthly_contribution_cents !== undefined ||
    input.monthly_contribution !== undefined;

  if (hasAmountInput || hasMonthsInput || hasMonthlyContributionInput) {
    hasChanges = true;
  }

  if (hasMonthlyContributionInput) {
    patch.monthly_contribution_cents = resolveOptionalPositiveCents(
      input,
      "monthly_contribution_cents",
      "monthly_contribution",
      errors,
    );
  }

  if (!hasChanges) {
    errors.body = "Nenhum campo válido informado para atualização.";
    return { ok: false, errors };
  }

  if (effectiveMode === "fixed_amount") {
    if (hasNonNullAmountInput) {
      const parsed = resolvePositiveCents(
        input,
        "target_amount_cents",
        "target_amount",
        errors,
        "target_amount_cents (> 0) é obrigatório para meta em valor fixo.",
      );
      if (parsed !== null) {
        patch.target_amount_cents = parsed;
      }
    } else if (existing.target_amount_cents !== null && !hasAmountInput) {
      patch.target_amount_cents = existing.target_amount_cents;
    } else {
      errors.target_amount_cents =
        "target_amount_cents (> 0) é obrigatório para meta em valor fixo.";
    }
    patch.target_months = null;
  } else {
    if (hasMonthsInput && input.target_months !== null) {
      const parsed = resolvePositiveMonths(input.target_months, errors);
      if (parsed !== null) {
        patch.target_months = parsed;
      }
    } else if (existing.target_months !== null && !hasMonthsInput) {
      patch.target_months = existing.target_months;
    } else {
      errors.target_months =
        "target_months (> 0) é obrigatório para meta em meses de custo fixo.";
    }
    patch.target_amount_cents = null;
  }

  if (Object.keys(errors).length > 0) {
    return { ok: false, errors };
  }

  return { ok: true, data: patch };
}

export function validateCreateGoalTransaction(
  input: unknown,
  defaultOccurredOn: string = getTodayCivilDate(),
): ValidationResult<CreateGoalTransactionInput> {
  if (!isRecord(input)) {
    return {
      ok: false,
      errors: { body: "Payload JSON deve ser um objeto." },
    };
  }

  const errors: Record<string, string> = {};

  if (!isGoalTransactionType(input.type)) {
    errors.type = "type deve ser deposit ou withdraw.";
  }

  const amountCents = resolvePositiveCents(
    input,
    "amount_cents",
    "amount",
    errors,
    "Informe o valor positivo da movimentação.",
  );

  let occurredOn = defaultOccurredOn;
  if (
    input.occurred_on !== undefined &&
    input.occurred_on !== null &&
    input.occurred_on !== ""
  ) {
    if (
      typeof input.occurred_on !== "string" ||
      !isValidCivilDate(input.occurred_on)
    ) {
      errors.occurred_on =
        "occurred_on deve estar no formato válido YYYY-MM-DD.";
    } else {
      occurredOn = input.occurred_on.trim();
    }
  }

  let note = "";
  if (input.note !== undefined && input.note !== null) {
    if (typeof input.note !== "string") {
      errors.note = "note deve ser texto.";
    } else {
      note = input.note.trim();
      if (note.length > 500) {
        errors.note = "note deve ter no máximo 500 caracteres.";
      }
    }
  }

  if (Object.keys(errors).length > 0 || amountCents === null) {
    return { ok: false, errors };
  }

  return {
    ok: true,
    data: {
      type: input.type as GoalTransactionType,
      amount_cents: amountCents,
      occurred_on: occurredOn,
      note,
    },
  };
}
