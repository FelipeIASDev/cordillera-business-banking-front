import { Movement } from '../app/features/movements/domain/movement';
import { MovementPage, MovementSummary } from '../app/features/movements/infrastructure/movement.contracts';
import { toDecimalAmount, toMinorUnits } from '../app/shared/domain/money';
import { BankingData } from './data';
import {
  decodeCursor, encodeCursor, filterKey, InvalidFilterError, MovementFilter, parseMovementFilter,
} from './movement-query';

interface Selection {
  readonly key: string;
  readonly items: readonly Movement[];
  readonly summary: MovementSummary;
}

function selectMovements(source: readonly Movement[], filter: MovementFilter, key: string): Selection {
  const items = source.filter((movement) =>
    movement.fechaContable >= filter.desde && movement.fechaContable <= filter.hasta &&
    (movement.descripcion.toLowerCase().includes(filter.q) ||
      movement.referencia.toLowerCase().includes(filter.q)),
  );
  let credits = 0n;
  let debits = 0n;
  for (const movement of items) {
    const amount = toMinorUnits(movement.valor);
    if (movement.naturaleza === 'C') {
      credits += amount;
    } else {
      debits += amount;
    }
  }
  return {
    key, items,
    summary: {
      cantidad: items.length, totalCreditos: toDecimalAmount(credits), totalDebitos: toDecimalAmount(debits),
    },
  };
}

export class MovementCatalog {
  private selection?: Selection;

  constructor(private readonly data: BankingData) {}

  query(accountId: string, params: URLSearchParams): MovementPage {
    const filter = parseMovementFilter(params);
    const source = this.data.movements.get(accountId);
    if (!source) {
      throw new InvalidFilterError('La cuenta no es valida.');
    }
    const key = filterKey(accountId, filter);
    const lastId = filter.cursor === null ? null : decodeCursor(filter.cursor, key);
    if (this.selection?.key !== key) {
      this.selection = selectMovements(source, filter, key);
    }
    const { items, summary } = this.selection;
    const previousIndex = lastId === null ? -1 : items.findIndex((item) => item.id === lastId);
    if (lastId !== null && previousIndex === -1) {
      throw new InvalidFilterError('El cursor no pertenece a los resultados.');
    }
    const start = previousIndex + 1;
    const page = items.slice(start, start + filter.limite);
    const last = page.at(-1);
    return {
      items: page,
      resumen: summary,
      siguienteCursor: last && start + page.length < items.length ? encodeCursor(key, last.id) : null,
    };
  }
}
