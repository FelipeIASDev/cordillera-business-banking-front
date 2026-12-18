export const DEFAULT_PAGE_SIZE = 50;
export const MAXIMUM_PAGE_SIZE = 200;
const MAXIMUM_ACCOUNTING_DAYS = 92;
const MILLISECONDS_PER_DAY = 86_400_000;
const MINIMUM_SEARCH_LENGTH = 3;
const CURSOR_VERSION = 1;
const BASE64_BLOCK_SIZE = 4;

export class InvalidFilterError extends Error {
  override readonly name = 'InvalidFilterError';
}

export interface MovementFilter {
  readonly desde: string;
  readonly hasta: string;
  readonly q: string;
  readonly limite: number;
  readonly cursor: string | null;
}

function accountingDate(value: string | null): string {
  if (value === null || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new InvalidFilterError('Las fechas son obligatorias y deben usar AAAA-MM-DD.');
  }
  const date = new Date(`${value}T00:00:00Z`);
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
    throw new InvalidFilterError('La fecha contable no es valida.');
  }
  return value;
}

function pageSize(value: string | null): number {
  if (value === null) {
    return DEFAULT_PAGE_SIZE;
  }
  if (!/^[1-9]\d*$/.test(value) || Number(value) > MAXIMUM_PAGE_SIZE) {
    throw new InvalidFilterError('El limite debe ser un entero entre 1 y 200.');
  }
  return Number(value);
}

export function parseMovementFilter(params: URLSearchParams): MovementFilter {
  const desde = accountingDate(params.get('desde'));
  const hasta = accountingDate(params.get('hasta'));
  const days = (Date.parse(hasta) - Date.parse(desde)) / MILLISECONDS_PER_DAY + 1;
  if (days < 1 || days > MAXIMUM_ACCOUNTING_DAYS) {
    throw new InvalidFilterError('El rango debe incluir entre 1 y 92 fechas contables.');
  }
  const q = params.get('q') ?? '';
  if (q.length > 0 && Array.from(q).length < MINIMUM_SEARCH_LENGTH) {
    throw new InvalidFilterError('La busqueda debe contener al menos 3 caracteres.');
  }
  return { desde, hasta, q: q.toLowerCase(), limite: pageSize(params.get('limite')), cursor: params.get('cursor') };
}

export function filterKey(accountId: string, filter: MovementFilter): string {
  return JSON.stringify([accountId, filter.desde, filter.hasta, filter.q, filter.limite]);
}

export function encodeCursor(key: string, lastId: string): string {
  const payload = JSON.stringify({ version: CURSOR_VERSION, filter: encodeURIComponent(key), after: lastId });
  return btoa(payload).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function parseCursor(cursor: string): unknown {
  if (!/^[a-z0-9_-]+$/i.test(cursor) || cursor.length % BASE64_BLOCK_SIZE === 1) {
    throw new InvalidFilterError('El cursor no es valido.');
  }
  try {
    return JSON.parse(atob(cursor.replace(/-/g, '+').replace(/_/g, '/')));
  } catch (error: unknown) {
    if (error instanceof SyntaxError) {
      throw new InvalidFilterError('El cursor no es valido.');
    }
    throw error;
  }
}

export function decodeCursor(cursor: string, key: string): string {
  const payload = parseCursor(cursor);
  if (
    typeof payload !== 'object' || payload === null ||
    !('version' in payload) || payload.version !== CURSOR_VERSION ||
    !('filter' in payload) || payload.filter !== encodeURIComponent(key) ||
    !('after' in payload) || typeof payload.after !== 'string'
  ) {
    throw new InvalidFilterError('El cursor no corresponde a esta consulta.');
  }
  return payload.after;
}
