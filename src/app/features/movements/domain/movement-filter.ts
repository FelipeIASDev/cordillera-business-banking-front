export const MAX_ACCOUNTING_DAYS = 92;
export const MIN_SEARCH_CHARACTERS = 3;

const MILLISECONDS_PER_DAY = 86_400_000;

export type DateRangeError = 'required' | 'invalid' | 'order' | 'too-long';

function isAccountingDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function validateDateRange(from: string, to: string): DateRangeError | null {
  if (!from || !to) {
    return 'required';
  }
  if (!isAccountingDate(from) || !isAccountingDate(to)) {
    return 'invalid';
  }
  const days = (Date.parse(to) - Date.parse(from)) / MILLISECONDS_PER_DAY + 1;
  if (days < 1) {
    return 'order';
  }
  return days > MAX_ACCOUNTING_DAYS ? 'too-long' : null;
}

export function isValidSearch(query: string): boolean {
  return query.length === 0 || Array.from(query).length >= MIN_SEARCH_CHARACTERS;
}
