import { Movement } from '../app/features/movements/domain/movement';
import { Account } from '../app/shared/domain/account';
import { toDecimalAmount, toMinorUnits } from '../app/shared/domain/money';

const OCTOBER_START = Date.UTC(2026, 9, 1);
const MILLISECONDS_PER_DAY = 86_400_000;
const OCTOBER_DURATION = 31 * MILLISECONDS_PER_DAY;
const COLOMBIA_UTC_OFFSET = 5 * 60 * 60 * 1000;
const CREDIT_DESCRIPTIONS = ['ABONO PSE COMERCIAL <CEDRO>', 'RECAUDO CLIENTE', 'ABONO CORRESPONSAL'];
const DEBIT_DESCRIPTIONS = ['PAGO PROVEEDOR', 'NOMINA EMPLEADOS', 'COMISION RECAUDO'];
const AMOUNT_SEQUENCE_FACTOR = 7919;
const COP_MINIMUM_UNITS = 1000;
const COP_AMOUNT_SPREAD = 49_000;
const USD_MINIMUM_CENTS = 100;
const USD_AMOUNT_SPREAD = 50_000;
const CENTS_PER_UNIT = 100n;
const DEBIT_FREQUENCY = 3;

const accountSeeds: readonly { account: Account; count: number }[] = [
  {
    account: {
      id: 'CTA-0042', alias: 'Operativa', tipo: 'CORRIENTE', numeroEnmascarado: 'XXXX4417',
      moneda: 'COP', saldoDisponible: '184350000.00', saldoContable: '186100000.00',
      topeDiarioRestante: '50000000.00', permiteTransferenciaTerceros: true,
    },
    count: 3140,
  },
  {
    account: {
      id: 'CTA-0077', alias: 'Recaudo', tipo: 'AHORROS', numeroEnmascarado: 'XXXX0981',
      moneda: 'COP', saldoDisponible: '912744300.00', saldoContable: '912744300.00',
      topeDiarioRestante: '20000000.00', permiteTransferenciaTerceros: true,
    },
    count: 50_000,
  },
  {
    account: {
      id: 'CTA-0105', alias: 'Compensacion USD', tipo: 'COMPENSACION', numeroEnmascarado: 'XXXX7730',
      moneda: 'USD', saldoDisponible: '48210.55', saldoContable: '48210.55',
      topeDiarioRestante: '0.00', permiteTransferenciaTerceros: false,
    },
    count: 2,
  },
];

export interface BankingData {
  readonly accounts: readonly Account[];
  readonly movements: ReadonlyMap<string, readonly Movement[]>;
}

function movementAmount(index: number, currency: string): bigint {
  const sequence = index * AMOUNT_SEQUENCE_FACTOR;
  return currency === 'COP'
    ? BigInt(COP_MINIMUM_UNITS + sequence % COP_AMOUNT_SPREAD) * CENTS_PER_UNIT
    : BigInt(USD_MINIMUM_CENTS + sequence % USD_AMOUNT_SPREAD);
}

function generateMovements(account: Account, count: number): readonly Movement[] {
  const movements: Movement[] = [];
  let balance = toMinorUnits(account.saldoContable);
  for (let index = count - 1; index >= 0; index--) {
    const accountingTime = OCTOBER_START + Math.floor(index * OCTOBER_DURATION / count);
    const nature = index % DEBIT_FREQUENCY === 0 ? 'D' : 'C';
    const descriptions = nature === 'C' ? CREDIT_DESCRIPTIONS : DEBIT_DESCRIPTIONS;
    const descriptionIndex = Math.floor(index / DEBIT_FREQUENCY) % descriptions.length;
    const amount = movementAmount(index, account.moneda);
    const sequence = (index + 1).toString().padStart(6, '0');
    movements.push({
      id: `MOV-${account.id.slice(4)}-${sequence}`,
      fechaContable: new Date(accountingTime).toISOString().slice(0, 10),
      fechaHora: new Date(accountingTime + COLOMBIA_UTC_OFFSET).toISOString(),
      descripcion: `${descriptions[descriptionIndex]} FACTURA ${sequence}`,
      referencia: `REF-${account.id}-${sequence}`,
      naturaleza: nature,
      valor: toDecimalAmount(amount),
      moneda: account.moneda,
      saldo: toDecimalAmount(balance),
    });
    balance += nature === 'C' ? -amount : amount;
  }
  return movements;
}

export function generateBankingData(): BankingData {
  return {
    accounts: accountSeeds.map(({ account }) => account),
    movements: new Map(accountSeeds.map(({ account, count }) => [
      account.id, generateMovements(account, count),
    ])),
  };
}
