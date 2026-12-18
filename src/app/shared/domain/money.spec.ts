import { toDecimalAmount, toMinorUnits } from './money';

describe('Exact monetary representation', () => {
  it.each(['0.00', '0.01', '-0.01', '1000.00', '9007199254740993.01'])(
    'should preserve every decimal digit of %s', (amount) => {
      expect(toDecimalAmount(toMinorUnits(amount))).toBe(amount);
    },
  );

  it('should add cents without floating point rounding', () => {
    expect(toDecimalAmount(toMinorUnits('0.10') + toMinorUnits('0.20'))).toBe('0.30');
  });

  it.each(['1000', '1.001', '1,00', 'NaN', 'Infinity', ''])(
    'should reject a non-contract amount %s', (amount) => {
      expect(() => toMinorUnits(amount)).toThrow(RangeError);
    },
  );
});
