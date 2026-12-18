const MINOR_UNITS_PER_UNIT = 100n;
const DECIMAL_AMOUNT = /^-?\d+\.\d{2}$/;

export function toMinorUnits(amount: string): bigint {
  if (!DECIMAL_AMOUNT.test(amount)) {
    throw new RangeError('Amounts must have exactly two decimal places.');
  }

  const negative = amount.startsWith('-');
  const [units, fraction] = amount.replace('-', '').split('.');
  const value = BigInt(units) * MINOR_UNITS_PER_UNIT + BigInt(fraction);
  return negative ? -value : value;
}

export function toDecimalAmount(amount: bigint): string {
  const absolute = amount < 0n ? -amount : amount;
  const units = absolute / MINOR_UNITS_PER_UNIT;
  const fraction = (absolute % MINOR_UNITS_PER_UNIT).toString().padStart(2, '0');
  return `${amount < 0n ? '-' : ''}${units}.${fraction}`;
}
