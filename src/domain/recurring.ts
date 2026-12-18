import type {
  FinancialObligation,
  RecurringObligation,
  SharedBusinessData,
} from "../types/data";

/**
 * Recurring financial obligations. A RecurringObligation is a template; each
 * occurrence is generated into the existing `financialObligations` list (which
 * Cash Flow Radar already consumes) exactly once, keyed by `recurringSourceId`
 * + `occurrenceKey`. No separate cash-schedule copy is created.
 */

const DAY_MS = 24 * 60 * 60 * 1000;

function parseDate(date: string): number {
  return Date.parse(`${date}T00:00:00.000Z`);
}

function formatDate(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

function addMonths(date: string, months: number): string {
  const [year, month, day] = date.split("-").map(Number);
  const targetMonthIndex = month - 1 + months;
  const targetYear = year + Math.floor(targetMonthIndex / 12);
  const normalizedMonth = ((targetMonthIndex % 12) + 12) % 12;
  const daysInMonth = new Date(
    Date.UTC(targetYear, normalizedMonth + 1, 0),
  ).getUTCDate();
  const clampedDay = Math.min(day, daysInMonth);
  return `${String(targetYear).padStart(4, "0")}-${String(normalizedMonth + 1).padStart(2, "0")}-${String(clampedDay).padStart(2, "0")}`;
}

/** Returns the next due date after `date` for the given frequency. */
export function advanceRecurringDate(
  date: string,
  recurring: Pick<RecurringObligation, "frequency" | "customIntervalDays">,
): string {
  switch (recurring.frequency) {
    case "weekly":
      return formatDate(parseDate(date) + 7 * DAY_MS);
    case "monthly":
      return addMonths(date, 1);
    case "quarterly":
      return addMonths(date, 3);
    case "yearly":
      return addMonths(date, 12);
    case "custom":
      return formatDate(
        parseDate(date) +
          Math.max(1, Math.round(recurring.customIntervalDays ?? 30)) * DAY_MS,
      );
    default:
      return formatDate(parseDate(date) + 30 * DAY_MS);
  }
}

/** Maps a recurring category to the existing FinancialObligation kind. */
export function obligationKindForCategory(
  category: RecurringObligation["category"],
): FinancialObligation["kind"] {
  switch (category) {
    case "rent":
      return "rent";
    case "salaries":
      return "salary";
    case "utilities":
      return "utility";
    case "subscription":
      return "other_payable";
    case "restocking":
      return "supplier";
    case "advertising":
      return "other_payable";
    default:
      return "other_payable";
  }
}

export function occurrenceKey(recurringId: string, dueDate: string): string {
  return `${recurringId}:${dueDate}`;
}

export interface GeneratedOccurrence {
  obligation: FinancialObligation;
  created: boolean;
}

/**
 * Generates missing occurrences for a recurring template up to `upToDate`
 * (inclusive). It is idempotent: an occurrence already present for a
 * `recurringSourceId` + `occurrenceKey` is never created again.
 * It also advances the template's `nextDueDate` past generated dates.
 */
export function generateOccurrences(
  recurring: RecurringObligation,
  existingObligations: FinancialObligation[],
  upToDate: string,
): { created: FinancialObligation[]; nextDueDate: string } {
  if (recurring.status !== "active")
    return { created: [], nextDueDate: recurring.nextDueDate };
  const existingKeys = new Set(
    existingObligations
      .filter(
        (obligation) =>
          obligation.recurringSourceId === recurring.id &&
          obligation.occurrenceKey,
      )
      .map((obligation) => obligation.occurrenceKey as string),
  );
  const created: FinancialObligation[] = [];
  let cursor = recurring.nextDueDate;
  let guard = 0;
  while (cursor <= upToDate && guard < 400) {
    guard += 1;
    if (recurring.endDate && cursor > recurring.endDate) break;
    const key = occurrenceKey(recurring.id, cursor);
    if (!existingKeys.has(key)) {
      existingKeys.add(key);
      created.push({
        id: `recurring-occurrence-${recurring.id}-${cursor}`,
        name: recurring.name,
        amountMinor: recurring.amountMinor,
        currency: recurring.currency,
        dueDate: cursor,
        kind: obligationKindForCategory(recurring.category),
        status: "planned",
        certainty: "expected",
        sourceKey: recurring.id,
        recurringSourceId: recurring.id,
        occurrenceKey: key,
        category: recurring.category,
        payee: recurring.payee,
        notes: recurring.notes,
      });
    }
    const next = advanceRecurringDate(cursor, recurring);
    if (next <= cursor) break; // safety against non-advancing dates
    cursor = next;
  }
  return { created, nextDueDate: cursor };
}

/** Generates occurrences for all active recurring templates in a snapshot (returns new obligations to append). */
export function generateAllOccurrences(
  data: SharedBusinessData,
  upToDate: string,
): { created: FinancialObligation[]; updatedRecurring: RecurringObligation[] } {
  const created: FinancialObligation[] = [];
  const updatedRecurring: RecurringObligation[] = [];
  for (const recurring of data.recurringObligations) {
    const result = generateOccurrences(
      recurring,
      [...data.financialObligations, ...created],
      upToDate,
    );
    created.push(...result.created);
    if (result.nextDueDate !== recurring.nextDueDate)
      updatedRecurring.push({ ...recurring, nextDueDate: result.nextDueDate });
  }
  return { created, updatedRecurring };
}
