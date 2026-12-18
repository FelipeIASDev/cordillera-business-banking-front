import { FieldError } from '../app/core/http/banking-api.contracts';
import { DESTINATION_BANK_CODES } from '../app/features/transfers/domain/transfer';
import { TransferRequest } from '../app/features/transfers/infrastructure/transfer.contracts';
import { toMinorUnits } from '../app/shared/domain/money';

const MINIMUM_TRANSFER_CENTS = 100_000n;
const MAXIMUM_DESCRIPTION_LENGTH = 40;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface FieldRule {
  readonly field: keyof TransferRequest;
  readonly accepts: (value: unknown, input: Record<string, unknown>) => boolean;
  readonly message: string;
}

function matches(value: unknown, pattern: RegExp): value is string {
  return typeof value === 'string' && pattern.test(value);
}

function validHolderId(value: unknown, input: Record<string, unknown>): boolean {
  switch (input['tipoIdTitular']) {
    case 'CC': return matches(value, /^\d{6,10}$/);
    case 'NIT': return matches(value, /^\d{9}-\d$/);
    case 'CE': return matches(value, /^[a-z0-9]{6,12}$/i);
    default: return false;
  }
}

const rules: readonly FieldRule[] = [
  {
    field: 'cuentaOrigenId',
    accepts: (value) => typeof value === 'string' && value.trim().length > 0,
    message: 'Seleccione una cuenta de origen.',
  },
  {
    field: 'bancoDestino',
    accepts: (value) => DESTINATION_BANK_CODES.some((code) => code === value),
    message: 'Seleccione un banco permitido.',
  },
  {
    field: 'tipoCuentaDestino',
    accepts: (value) => value === 'AHORROS' || value === 'CORRIENTE',
    message: 'Seleccione un tipo de cuenta permitido.',
  },
  {
    field: 'numeroCuentaDestino',
    accepts: (value) => matches(value, /^\d{6,17}$/),
    message: 'La cuenta destino debe contener entre 6 y 17 digitos.',
  },
  {
    field: 'tipoIdTitular',
    accepts: (value) => value === 'CC' || value === 'NIT' || value === 'CE',
    message: 'Seleccione CC, NIT o CE.',
  },
  {
    field: 'numeroIdTitular', accepts: validHolderId,
    message: 'La identificacion no cumple el formato del tipo seleccionado.',
  },
  {
    field: 'valor',
    accepts: (value) => matches(value, /^\d+\.00$/) && toMinorUnits(value) >= MINIMUM_TRANSFER_CENTS,
    message: 'El valor debe ser al menos 1000 pesos sin centavos, en formato decimal de dos posiciones.',
  },
  {
    field: 'descripcion',
    accepts: (value) => typeof value === 'string' && Array.from(value).length <= MAXIMUM_DESCRIPTION_LENGTH,
    message: 'La descripcion debe ser texto de hasta 40 caracteres.',
  },
  {
    field: 'claveDinamica', accepts: (value) => matches(value, /^\d{6}$/),
    message: 'La clave dinamica debe contener 6 digitos.',
  },
];

export function transferErrors(input: unknown): FieldError[] {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) {
    return rules.map((rule) => ({ campo: rule.field, mensaje: rule.message }));
  }
  const fields: Record<string, unknown> = Object.fromEntries(Object.entries(input));
  const errors: FieldError[] = rules
    .filter((rule) => !rule.accepts(fields[rule.field], fields))
    .map((rule) => ({ campo: rule.field, mensaje: rule.message }));
  for (const field of Object.keys(fields)) {
    if (!rules.some((rule) => rule.field === field)) {
      errors.push({ campo: field, mensaje: 'El campo no pertenece al contrato.' });
    }
  }
  return errors;
}

export function isTransferRequest(input: unknown): input is TransferRequest {
  return transferErrors(input).length === 0;
}

export function isIdempotencyKey(value: string | null): value is string {
  return value !== null && UUID_PATTERN.test(value);
}
