export const SUPPORTED_CURRENCIES = ["BRL", "USD", "EUR"] as const;
export type Currency = (typeof SUPPORTED_CURRENCIES)[number];

export const BILLING_CYCLES = [
  "weekly",
  "monthly",
  "quarterly",
  "annual",
] as const;
export type BillingCycle = (typeof BILLING_CYCLES)[number];

export const EXPENSE_STATUSES = ["active", "paused"] as const;
export type ExpenseStatus = (typeof EXPENSE_STATUSES)[number];

export interface ExchangeRates {
  USD: number;
  EUR: number;
}

export const DEFAULT_EXCHANGE_RATES: ExchangeRates = {
  USD: 5.8,
  EUR: 6.2,
};

export interface FixedExpenseRecord {
  id: number;
  name: string;
  amount_cents: number;
  currency: Currency;
  billing_cycle: BillingCycle;
  due_day: number | null;
  next_due_date: string | null;
  status: ExpenseStatus;
  notes: string;
  created_at: string;
  updated_at: string;
}

export interface FixedExpenseWithDerived extends FixedExpenseRecord {
  monthly_equivalent_cents: number;
  monthly_brl_cents: number;
  computed_next_due_date: string;
}

export interface CurrencySubtotal {
  currency: Currency;
  active_count: number;
  monthly_original_cents: number;
  monthly_brl_cents: number;
}

export interface FixedExpensesSummary {
  active_count: number;
  paused_count: number;
  total_monthly_brl_cents: number;
  total_annual_brl_cents: number;
  subtotals_by_currency: Record<Currency, CurrencySubtotal>;
}

export interface CreateFixedExpenseInput {
  name: string;
  amount_cents: number;
  currency: Currency;
  billing_cycle: BillingCycle;
  due_day: number | null;
  next_due_date: string | null;
  status: ExpenseStatus;
  notes: string;
}

export type UpdateFixedExpenseInput = Partial<CreateFixedExpenseInput>;

export type ValidationResult<T> =
  | { ok: true; data: T }
  | { ok: false; errors: Record<string, string> };

interface CivilDate {
  year: number;
  month: number;
  day: number;
}

const MS_PER_DAY = 86_400_000;
const CIVIL_DATE_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;

export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function daysInMonth(year: number, month: number): number {
  const days = [
    31,
    isLeapYear(year) ? 29 : 28,
    31,
    30,
    31,
    30,
    31,
    31,
    30,
    31,
    30,
    31,
  ];
  return days[month - 1] ?? 31;
}

export function parseCivilDate(value: string): CivilDate | null {
  const match = CIVIL_DATE_REGEX.exec(value.trim());
  if (!match) {
    return null;
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  if (month < 1 || month > 12) {
    return null;
  }

  const maxDay = daysInMonth(year, month);
  if (day < 1 || day > maxDay) {
    return null;
  }

  return { year, month, day };
}

export function isValidCivilDate(value: string): boolean {
  return parseCivilDate(value) !== null;
}

function formatCivilDate(date: CivilDate): string {
  const y = String(date.year).padStart(4, "0");
  const m = String(date.month).padStart(2, "0");
  const d = String(date.day).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function compareCivilDates(a: CivilDate, b: CivilDate): number {
  if (a.year !== b.year) return a.year - b.year;
  if (a.month !== b.month) return a.month - b.month;
  return a.day - b.day;
}

function toEpochDay(date: CivilDate): number {
  return Math.floor(Date.UTC(date.year, date.month - 1, date.day) / MS_PER_DAY);
}

function fromEpochDay(epochDay: number): CivilDate {
  const d = new Date(epochDay * MS_PER_DAY);
  return {
    year: d.getUTCFullYear(),
    month: d.getUTCMonth() + 1,
    day: d.getUTCDate(),
  };
}

export function getTodayCivilDate(now: Date = new Date()): string {
  return formatCivilDate({
    year: now.getFullYear(),
    month: now.getMonth() + 1,
    day: now.getDate(),
  });
}

export function normalizeReferenceDate(referenceDate?: string | Date): CivilDate {
  if (referenceDate === undefined) {
    return parseCivilDate(getTodayCivilDate())!;
  }

  if (referenceDate instanceof Date) {
    if (Number.isNaN(referenceDate.getTime())) {
      throw new Error("Data de referência inválida");
    }
    return {
      year: referenceDate.getFullYear(),
      month: referenceDate.getMonth() + 1,
      day: referenceDate.getDate(),
    };
  }

  const parsed = parseCivilDate(referenceDate);
  if (!parsed) {
    throw new Error(`Data de referência inválida: ${referenceDate}`);
  }
  return parsed;
}

export function diffCivilDays(fromDateStr: string, toDateStr: string): number {
  const from = parseCivilDate(fromDateStr);
  const to = parseCivilDate(toDateStr);
  if (!from || !to) {
    throw new Error("Datas civis inválidas para cálculo de diferença");
  }
  return toEpochDay(to) - toEpochDay(from);
}

export function formatCivilDateBr(dateStr: string): string {
  const parsed = parseCivilDate(dateStr);
  if (!parsed) {
    return dateStr;
  }
  const d = String(parsed.day).padStart(2, "0");
  const m = String(parsed.month).padStart(2, "0");
  return `${d}/${m}/${parsed.year}`;
}

/**
 * Converts a fixed expense amount in cents to its monthly equivalent in cents
 * in the expense's original currency.
 */
export function getMonthlyEquivalentCents(
  amountCents: number,
  billingCycle: BillingCycle,
): number {
  if (!Number.isFinite(amountCents) || amountCents < 0) {
    throw new Error("amountCents deve ser um número não negativo");
  }

  switch (billingCycle) {
    case "monthly":
      return Math.round(amountCents);
    case "annual":
      return Math.round(amountCents / 12);
    case "quarterly":
      return Math.round(amountCents / 3);
    case "weekly":
      return Math.round((amountCents * 52) / 12);
  }
}

/**
 * Converts an integer cent amount from a supported currency to BRL cents,
 * rounding to the nearest integer cent.
 */
export function convertToBrlCents(
  amountCents: number,
  currency: Currency,
  rates: ExchangeRates,
): number {
  if (currency === "BRL") {
    return Math.round(amountCents);
  }
  const rate = currency === "USD" ? rates.USD : rates.EUR;
  return Math.round(amountCents * rate);
}

/**
 * Computes the next occurrence date (`YYYY-MM-DD`) on or after `referenceDate`,
 * clamping days that do not exist in shorter months (e.g., day 31 in Feb -> 28/29).
 */
export function getNextDueDate(
  expense: Pick<FixedExpenseRecord, "billing_cycle" | "due_day" | "next_due_date">,
  referenceDate: string | Date = getTodayCivilDate(),
): string {
  const ref = normalizeReferenceDate(referenceDate);

  if (expense.billing_cycle === "monthly") {
    const parsedFromDate = expense.next_due_date
      ? parseCivilDate(expense.next_due_date)
      : null;
    const targetDay = expense.due_day ?? parsedFromDate?.day ?? 1;
    const clampedCurrent: CivilDate = {
      year: ref.year,
      month: ref.month,
      day: Math.min(targetDay, daysInMonth(ref.year, ref.month)),
    };

    if (compareCivilDates(clampedCurrent, ref) >= 0) {
      return formatCivilDate(clampedCurrent);
    }

    const nextMonth = ref.month === 12 ? 1 : ref.month + 1;
    const nextYear = ref.month === 12 ? ref.year + 1 : ref.year;
    return formatCivilDate({
      year: nextYear,
      month: nextMonth,
      day: Math.min(targetDay, daysInMonth(nextYear, nextMonth)),
    });
  }

  const anchorFromNext = expense.next_due_date
    ? parseCivilDate(expense.next_due_date)
    : null;
  const anchor: CivilDate = anchorFromNext ?? {
    year: ref.year,
    month: ref.month,
    day: Math.min(expense.due_day ?? ref.day, daysInMonth(ref.year, ref.month)),
  };

  if (expense.billing_cycle === "weekly") {
    if (compareCivilDates(anchor, ref) >= 0) {
      return formatCivilDate(anchor);
    }
    const anchorEpoch = toEpochDay(anchor);
    const refEpoch = toEpochDay(ref);
    const weeksToAdd = Math.ceil((refEpoch - anchorEpoch) / 7);
    return formatCivilDate(fromEpochDay(anchorEpoch + weeksToAdd * 7));
  }

  if (expense.billing_cycle === "quarterly") {
    const monthsDiff =
      (ref.year - anchor.year) * 12 + (ref.month - anchor.month);
    let steps = monthsDiff > 0 ? Math.floor(monthsDiff / 3) : 0;

    while (true) {
      const totalMonths = anchor.month - 1 + steps * 3;
      const year = anchor.year + Math.floor(totalMonths / 12);
      const month = (totalMonths % 12) + 1;
      const candidate: CivilDate = {
        year,
        month,
        day: Math.min(anchor.day, daysInMonth(year, month)),
      };
      if (compareCivilDates(candidate, ref) >= 0) {
        return formatCivilDate(candidate);
      }
      steps += 1;
    }
  }

  // annual
  let year = Math.max(anchor.year, ref.year);
  while (true) {
    const candidate: CivilDate = {
      year,
      month: anchor.month,
      day: Math.min(anchor.day, daysInMonth(year, anchor.month)),
    };
    if (compareCivilDates(candidate, ref) >= 0) {
      return formatCivilDate(candidate);
    }
    year += 1;
  }
}

export function enrichFixedExpense(
  expense: FixedExpenseRecord,
  rates: ExchangeRates,
  referenceDate: string | Date = getTodayCivilDate(),
): FixedExpenseWithDerived {
  const monthlyEquivalentCents = getMonthlyEquivalentCents(
    expense.amount_cents,
    expense.billing_cycle,
  );
  const monthlyBrlCents = convertToBrlCents(
    monthlyEquivalentCents,
    expense.currency,
    rates,
  );

  return {
    ...expense,
    monthly_equivalent_cents: monthlyEquivalentCents,
    monthly_brl_cents: monthlyBrlCents,
    computed_next_due_date: getNextDueDate(expense, referenceDate),
  };
}

export function summarizeFixedExpenses(
  expenses: FixedExpenseRecord[],
  rates: ExchangeRates,
): FixedExpensesSummary {
  const subtotals: Record<Currency, CurrencySubtotal> = {
    BRL: {
      currency: "BRL",
      active_count: 0,
      monthly_original_cents: 0,
      monthly_brl_cents: 0,
    },
    USD: {
      currency: "USD",
      active_count: 0,
      monthly_original_cents: 0,
      monthly_brl_cents: 0,
    },
    EUR: {
      currency: "EUR",
      active_count: 0,
      monthly_original_cents: 0,
      monthly_brl_cents: 0,
    },
  };

  let activeCount = 0;
  let pausedCount = 0;
  let totalMonthlyBrlCents = 0;

  for (const expense of expenses) {
    if (expense.status === "paused") {
      pausedCount += 1;
      continue;
    }

    activeCount += 1;
    const monthlyOrigCents = getMonthlyEquivalentCents(
      expense.amount_cents,
      expense.billing_cycle,
    );
    const monthlyBrlCents = convertToBrlCents(
      monthlyOrigCents,
      expense.currency,
      rates,
    );

    totalMonthlyBrlCents += monthlyBrlCents;
    const bucket = subtotals[expense.currency];
    bucket.active_count += 1;
    bucket.monthly_original_cents += monthlyOrigCents;
    bucket.monthly_brl_cents += monthlyBrlCents;
  }

  return {
    active_count: activeCount,
    paused_count: pausedCount,
    total_monthly_brl_cents: totalMonthlyBrlCents,
    total_annual_brl_cents: totalMonthlyBrlCents * 12,
    subtotals_by_currency: subtotals,
  };
}

export function parseDecimalInput(raw: string | number): number | null {
  if (typeof raw === "number") {
    return Number.isFinite(raw) && raw > 0 ? raw : null;
  }

  if (typeof raw !== "string") {
    return null;
  }

  const trimmed = raw.trim().replace(/\s+/g, "");
  if (!trimmed || !/^[0-9.,]+$/.test(trimmed)) {
    return null;
  }

  let normalized = trimmed;
  const hasDot = trimmed.includes(".");
  const hasComma = trimmed.includes(",");

  if (hasDot && hasComma) {
    const lastDot = trimmed.lastIndexOf(".");
    const lastComma = trimmed.lastIndexOf(",");
    if (lastComma > lastDot) {
      normalized = trimmed.replace(/\./g, "").replace(",", ".");
    } else {
      normalized = trimmed.replace(/,/g, "");
    }
  } else if (hasComma) {
    if (trimmed.indexOf(",") !== trimmed.lastIndexOf(",")) {
      return null;
    }
    normalized = trimmed.replace(",", ".");
  } else if (hasDot) {
    const dotParts = trimmed.split(".");
    if (dotParts.length > 2) {
      const allThousandGroups = dotParts
        .slice(1)
        .every((part) => part.length === 3);
      if (!allThousandGroups) {
        return null;
      }
      normalized = dotParts.join("");
    }
  }

  if (!/^\d+(\.\d+)?$/.test(normalized)) {
    return null;
  }

  const parsed = Number(normalized);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

export function parseAmountToCents(raw: string | number): number | null {
  const decimal = parseDecimalInput(raw);
  if (decimal === null) {
    return null;
  }
  const cents = Math.round(decimal * 100);
  return Number.isSafeInteger(cents) && cents > 0 ? cents : null;
}

export function formatCurrencyCents(
  cents: number,
  currency: Currency = "BRL",
): string {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(cents / 100);
}

export function formatCentsAsInput(cents: number): string {
  return (cents / 100).toFixed(2).replace(".", ",");
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isCurrency(value: unknown): value is Currency {
  return (
    typeof value === "string" &&
    (SUPPORTED_CURRENCIES as readonly string[]).includes(value)
  );
}

function isBillingCycle(value: unknown): value is BillingCycle {
  return (
    typeof value === "string" &&
    (BILLING_CYCLES as readonly string[]).includes(value)
  );
}

function isExpenseStatus(value: unknown): value is ExpenseStatus {
  return (
    typeof value === "string" &&
    (EXPENSE_STATUSES as readonly string[]).includes(value)
  );
}

function resolveAmountCents(
  body: Record<string, unknown>,
  errors: Record<string, string>,
): number | null {
  if (body.amount_cents !== undefined) {
    if (
      typeof body.amount_cents !== "number" ||
      !Number.isSafeInteger(body.amount_cents) ||
      body.amount_cents <= 0
    ) {
      errors.amount_cents =
        "amount_cents deve ser um inteiro positivo em centavos.";
      return null;
    }
    return body.amount_cents;
  }

  if (body.amount !== undefined) {
    const parsed =
      typeof body.amount === "number" || typeof body.amount === "string"
        ? parseAmountToCents(body.amount)
        : null;
    if (parsed === null) {
      errors.amount = "Valor deve ser um número positivo.";
      return null;
    }
    return parsed;
  }

  errors.amount_cents = "Informe o valor positivo da despesa.";
  return null;
}

function parseDueDayField(
  raw: unknown,
  errors: Record<string, string>,
): number | null {
  if (raw === undefined || raw === null || raw === "") {
    return null;
  }
  if (
    typeof raw !== "number" ||
    !Number.isInteger(raw) ||
    raw < 1 ||
    raw > 31
  ) {
    errors.due_day = "due_day deve ser um número inteiro entre 1 e 31.";
    return null;
  }
  return raw;
}

function parseNextDueDateField(
  raw: unknown,
  errors: Record<string, string>,
): string | null {
  if (raw === undefined || raw === null || raw === "") {
    return null;
  }
  if (typeof raw !== "string" || !isValidCivilDate(raw)) {
    errors.next_due_date =
      "next_due_date deve estar no formato válido YYYY-MM-DD.";
    return null;
  }
  return raw.trim();
}

function validateScheduleFields(
  billingCycle: BillingCycle,
  dueDay: number | null,
  nextDueDate: string | null,
  errors: Record<string, string>,
): void {
  if (billingCycle === "monthly") {
    if (dueDay === null && !errors.due_day) {
      errors.due_day =
        "due_day (1 a 31) é obrigatório para despesas mensais.";
    }
    return;
  }

  if (dueDay === null && nextDueDate === null && !errors.due_day && !errors.next_due_date) {
    errors.next_due_date =
      "Informe next_due_date (YYYY-MM-DD) ou due_day para ciclos não mensais.";
  }
}

export function validateCreateFixedExpense(
  input: unknown,
): ValidationResult<CreateFixedExpenseInput> {
  if (!isRecord(input)) {
    return {
      ok: false,
      errors: { body: "Payload JSON deve ser um objeto." },
    };
  }

  const errors: Record<string, string> = {};

  const rawName = input.name;
  const name = typeof rawName === "string" ? rawName.trim() : "";
  if (!name) {
    errors.name = "Nome é obrigatório.";
  } else if (name.length > 120) {
    errors.name = "Nome deve ter no máximo 120 caracteres.";
  }

  const amountCents = resolveAmountCents(input, errors);

  if (!isCurrency(input.currency)) {
    errors.currency = "Moeda deve ser BRL, USD ou EUR.";
  }

  if (!isBillingCycle(input.billing_cycle)) {
    errors.billing_cycle =
      "billing_cycle deve ser weekly, monthly, quarterly ou annual.";
  }

  const dueDay = parseDueDayField(input.due_day, errors);
  const nextDueDate = parseNextDueDateField(input.next_due_date, errors);

  if (isBillingCycle(input.billing_cycle)) {
    validateScheduleFields(input.billing_cycle, dueDay, nextDueDate, errors);
  }

  let status: ExpenseStatus = "active";
  if (input.status !== undefined) {
    if (!isExpenseStatus(input.status)) {
      errors.status = "status deve ser active ou paused.";
    } else {
      status = input.status;
    }
  }

  let notes = "";
  if (input.notes !== undefined && input.notes !== null) {
    if (typeof input.notes !== "string") {
      errors.notes = "notes deve ser texto.";
    } else {
      notes = input.notes.trim();
      if (notes.length > 500) {
        errors.notes = "notes deve ter no máximo 500 caracteres.";
      }
    }
  }

  if (Object.keys(errors).length > 0 || amountCents === null) {
    return { ok: false, errors };
  }

  return {
    ok: true,
    data: {
      name,
      amount_cents: amountCents,
      currency: input.currency as Currency,
      billing_cycle: input.billing_cycle as BillingCycle,
      due_day: dueDay,
      next_due_date: nextDueDate,
      status,
      notes,
    },
  };
}

export function validatePatchFixedExpense(
  input: unknown,
  existing: FixedExpenseRecord,
): ValidationResult<UpdateFixedExpenseInput> {
  if (!isRecord(input)) {
    return {
      ok: false,
      errors: { body: "Payload JSON deve ser um objeto." },
    };
  }

  const errors: Record<string, string> = {};
  const patch: UpdateFixedExpenseInput = {};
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

  if (input.amount_cents !== undefined || input.amount !== undefined) {
    hasChanges = true;
    const amountCents = resolveAmountCents(input, errors);
    if (amountCents !== null) {
      patch.amount_cents = amountCents;
    }
  }

  if (input.currency !== undefined) {
    hasChanges = true;
    if (!isCurrency(input.currency)) {
      errors.currency = "Moeda deve ser BRL, USD ou EUR.";
    } else {
      patch.currency = input.currency;
    }
  }

  if (input.billing_cycle !== undefined) {
    hasChanges = true;
    if (!isBillingCycle(input.billing_cycle)) {
      errors.billing_cycle =
        "billing_cycle deve ser weekly, monthly, quarterly ou annual.";
    } else {
      patch.billing_cycle = input.billing_cycle;
    }
  }

  if (input.due_day !== undefined) {
    hasChanges = true;
    patch.due_day = parseDueDayField(input.due_day, errors);
  }

  if (input.next_due_date !== undefined) {
    hasChanges = true;
    patch.next_due_date = parseNextDueDateField(input.next_due_date, errors);
  }

  if (input.status !== undefined) {
    hasChanges = true;
    if (!isExpenseStatus(input.status)) {
      errors.status = "status deve ser active ou paused.";
    } else {
      patch.status = input.status;
    }
  }

  if (input.notes !== undefined) {
    hasChanges = true;
    if (input.notes === null) {
      patch.notes = "";
    } else if (typeof input.notes !== "string") {
      errors.notes = "notes deve ser texto.";
    } else {
      const trimmed = input.notes.trim();
      if (trimmed.length > 500) {
        errors.notes = "notes deve ter no máximo 500 caracteres.";
      } else {
        patch.notes = trimmed;
      }
    }
  }

  if (!hasChanges) {
    errors.body = "Nenhum campo válido informado para atualização.";
  }

  const effectiveCycle = patch.billing_cycle ?? existing.billing_cycle;
  const effectiveDueDay =
    patch.due_day !== undefined ? patch.due_day : existing.due_day;
  const effectiveNextDueDate =
    patch.next_due_date !== undefined
      ? patch.next_due_date
      : existing.next_due_date;

  validateScheduleFields(
    effectiveCycle,
    effectiveDueDay,
    effectiveNextDueDate,
    errors,
  );

  if (Object.keys(errors).length > 0) {
    return { ok: false, errors };
  }

  return { ok: true, data: patch };
}
