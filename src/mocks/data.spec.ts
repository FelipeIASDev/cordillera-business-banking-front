import { generateBankingData } from './data';
import { toMinorUnits } from '../app/shared/domain/money';

describe('Synthetic banking data', () => {
  it('should generate the same complete dataset on every run', () => {
    const first = generateBankingData();
    const second = generateBankingData();
    expect(first).toEqual(second);
  });

  it('should generate unique, ordered movements in the account currency', () => {
    const data = generateBankingData();
    expect(data.movements.get('CTA-0077')).toHaveLength(50_000);
    for (const account of data.accounts) {
      const movements = data.movements.get(account.id);
      expect(movements).toBeDefined();
      if (!movements) {
        throw new Error('The generated account must have a movement collection.');
      }
      expect(new Set(movements.map((item) => item.id)).size).toBe(movements.length);
      expect(new Set(movements.map((item) => item.moneda))).toEqual(new Set([account.moneda]));
      const timestamps = movements.map((item) => item.fechaHora);
      expect(timestamps).toEqual([...timestamps].sort().reverse());
      expect(movements.every((item) =>
        item.fechaContable >= '2026-10-01' && item.fechaContable <= '2026-10-31',
      )).toBe(true);
    }
  });
});

describe('Synthetic movement balances', () => {
  it('should reconcile each balance with the previous entry without floating point arithmetic', () => {
    const data = generateBankingData();
    for (const account of data.accounts) {
      const movements = data.movements.get(account.id);
      if (!movements) {
        throw new Error('The generated account must have a movement collection.');
      }
      expect(movements[0].saldo).toBe(account.saldoContable);
      const reconciles = movements.slice(0, -1).every((movement, index) => {
        const amount = toMinorUnits(movement.valor);
        const previousBalance = toMinorUnits(movements[index + 1].saldo);
        const delta = movement.naturaleza === 'C' ? amount : -amount;
        return amount > 0n && toMinorUnits(movement.saldo) === previousBalance + delta;
      });
      expect(reconciles).toBe(true);
    }
  });
});
