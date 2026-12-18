import { setupServer } from 'msw/node';
import { Account } from '../app/shared/domain/account';
import { toMinorUnits } from '../app/shared/domain/money';
import { MovementPage } from '../app/features/movements/infrastructure/movement.contracts';
import { TransferRequest } from '../app/features/transfers/infrastructure/transfer.contracts';
import { createBankingHandlers } from './handlers';
import { BankingSimulation } from './simulation';

const ORIGIN = 'http://localhost';
const START_TIME = Date.UTC(2026, 9, 31, 12);
const WINDOW_MS = 1000;
const FULL_DATASET_TIMEOUT_MS = 20_000;
const KEY = 'eb304e99-9acd-4cd0-9917-8921a20648ac';
const OTHER_KEY = '008732fe-5179-44b8-8c73-b55885ca3fa1';
const validTransfer: TransferRequest = {
  cuentaOrigenId: 'CTA-0042', bancoDestino: '014', tipoCuentaDestino: 'AHORROS',
  numeroCuentaDestino: '0001234567', tipoIdTitular: 'CC', numeroIdTitular: '12345678',
  valor: '1000.00', descripcion: 'Pago de prueba', claveDinamica: '123456',
};
let now = START_TIME;
const simulation = new BankingSimulation(() => now);
const server = setupServer(...createBankingHandlers(simulation, ORIGIN));
const handlerErrors: unknown[] = [];

beforeAll(() => {
  server.events.on('unhandledException', ({ error }) => handlerErrors.push(error));
  server.listen({ onUnhandledRequest: 'error' });
});
beforeEach(() => {
  now = START_TIME;
  simulation.reset();
  handlerErrors.length = 0;
});
afterEach(() => {
  server.resetHandlers();
  expect(handlerErrors).toEqual([]);
});
afterAll(() => server.close());

function movements(params: Record<string, string | undefined> = {}, account = 'CTA-0077'): Promise<Response> {
  const query = new URLSearchParams({ desde: '2026-10-01', hasta: '2026-10-31' });
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined) {
      query.set(key, value);
    }
  }
  return fetch(`${ORIGIN}/v1/cuentas/${account}/movimientos?${query}`);
}

async function page(params: Record<string, string> = {}): Promise<MovementPage> {
  const response = await movements(params);
  expect(response.status).toBe(200);
  return response.json();
}

function transfer(body: unknown = validTransfer, key = KEY, csrf = simulation.csrfToken): Promise<Response> {
  return fetch(`${ORIGIN}/v1/transferencias`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf, 'Idempotency-Key': key },
    body: JSON.stringify(body),
  });
}

async function accounts(): Promise<Account[]> {
  const response = await fetch(`${ORIGIN}/v1/cuentas`);
  expect(response.status).toBe(200);
  return response.json();
}

describe('Account contracts', () => {
  it('should return the three account kinds with masked numbers and decimal strings', async () => {
    const response = await fetch(`${ORIGIN}/v1/cuentas`);
    expect(response.headers.get('Content-Type')).toContain('application/json');
    const result: Account[] = await response.json();
    expect(result).toHaveLength(3);
    expect(result.map((account) => account.tipo)).toEqual(['CORRIENTE', 'AHORROS', 'COMPENSACION']);
    for (const account of result) {
      expect(Object.keys(account).sort()).toEqual([
        'alias', 'id', 'moneda', 'numeroEnmascarado', 'permiteTransferenciaTerceros',
        'saldoContable', 'saldoDisponible', 'tipo', 'topeDiarioRestante',
      ].sort());
      expect(account.numeroEnmascarado).toMatch(/^XXXX\d{4}$/);
      for (const amount of [account.saldoDisponible, account.saldoContable, account.topeDiarioRestante]) {
        expect(amount).toMatch(/^\d+\.\d{2}$/);
      }
    }
    expect(result[2]).toMatchObject({ moneda: 'USD', permiteTransferenciaTerceros: false });
  });
});

describe('Movement filters', () => {
  it('should use accounting dates rather than UTC transaction dates', async () => {
    const result = await page({ desde: '2026-10-31' });
    expect(result.items.every((item) => item.fechaContable === '2026-10-31')).toBe(true);
    expect(result.items[0].fechaHora).toMatch(/^2026-11-01/);
  });

  it.each(['nomina', 'pago proveedor', '<CEDRO>'])('should search literal descriptions for %s', async (q) => {
    const result = await page({ q });
    expect(result.resumen.cantidad).toBeGreaterThan(0);
    expect(result.items.every((item) => item.descripcion.toLowerCase().includes(q.toLowerCase()))).toBe(true);
  });

  it('should search references without changing their original text', async () => {
    const result = await page({ q: 'ref-cta-0077-000001' });
    expect(result.resumen.cantidad).toBe(1);
    expect(result.items[0].referencia).toBe('REF-CTA-0077-000001');
  });

  it.each(['[a-z]', 'no matching reference'])('should not interpret %s as an expression', async (q) => {
    expect(await page({ q })).toEqual({
      items: [], resumen: { cantidad: 0, totalCreditos: '0.00', totalDebitos: '0.00' }, siguienteCursor: null,
    });
  });

  it('should allow exactly 92 inclusive accounting dates', async () => {
    expect((await movements({ desde: '2026-08-01' })).status).toBe(200);
  });
});

describe('Movement filter errors', () => {
  it.each([
    { desde: '' }, { hasta: '' }, { desde: '2026-02-30' }, { desde: '2026-10-32' },
    { desde: '2026-7-01' }, { desde: '2026-11-01' }, { desde: '2026-07-31' },
    { q: 'a' }, { q: 'ab' }, { limite: '0' }, { limite: '-1' }, { limite: '201' },
    { limite: '1.5' }, { limite: 'abc' }, { cursor: 'not-a-cursor' }, { cursor: '' },
    { cursor: '%%%' }, { cursor: 'a' },
  ])('should reject an invalid filter %j', async (params) => {
    const response = await movements(params);
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ codigo: 'FILTRO_INVALIDO', detalle: expect.any(String) });
  });

  it('should reject missing dates and unknown accounts', async () => {
    expect((await fetch(`${ORIGIN}/v1/cuentas/CTA-0077/movimientos`)).status).toBe(400);
    expect((await movements({}, 'unknown')).status).toBe(400);
  });
});

describe('Movement pagination', () => {
  it('should default to 50 items and support both the maximum and smaller pages', async () => {
    expect((await page()).items).toHaveLength(50);
    expect((await page({ limite: '200' })).items).toHaveLength(200);
    expect((await page({ limite: '3' })).items).toHaveLength(3);
  });

  it('should preserve the full summary and stable order between pages', async () => {
    const first = await page({ q: 'proveedor' });
    const second = await page({ q: 'PROVEEDOR', cursor: first.siguienteCursor ?? '' });
    expect(second.resumen).toEqual(first.resumen);
    expect(first.resumen.cantidad).toBeGreaterThan(first.items.length);
    const ids = [...first.items, ...second.items].map((item) => item.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(Date.parse(first.items[first.items.length - 1].fechaHora)).toBeGreaterThan(Date.parse(second.items[0].fechaHora));
  });

  it.each([{ q: 'nomina' }, { hasta: '2026-10-30' }, { limite: '200' }])(
    'should reject a cursor reused with another filter %j', async (change) => {
      const first = await page();
      const response = await movements({ cursor: first.siguienteCursor ?? '', ...change });
      expect(response.status).toBe(400);
    },
  );

  it('should reject a cursor from a different account', async () => {
    const first = await page();
    expect((await movements({ cursor: first.siguienteCursor ?? '' }, 'CTA-0042')).status).toBe(400);
  });

  it('should return no cursor for the final USD page', async () => {
    const response = await movements({}, 'CTA-0105');
    const result: MovementPage = await response.json();
    expect(result.items).toHaveLength(2);
    expect(result.items.every((item) => item.moneda === 'USD')).toBe(true);
    expect(result.siguienteCursor).toBeNull();
  });
});

describe('Full collection traversal', () => {
  it('should return all 50000 unique movements and a complete monetary summary', async () => {
    const ids = new Set<string>();
    let cursor: string | null = null;
    let credits = 0n;
    let debits = 0n;
    let result: MovementPage;
    do {
      now += WINDOW_MS;
      result = await page({ limite: '200', ...(cursor === null ? {} : { cursor }) });
      expect(result.resumen.cantidad).toBe(50_000);
      expect(result.items.length).toBeLessThanOrEqual(200);
      for (const item of result.items) {
        ids.add(item.id);
        if (item.naturaleza === 'C') {
          credits += toMinorUnits(item.valor);
        } else {
          debits += toMinorUnits(item.valor);
        }
      }
      cursor = result.siguienteCursor;
    } while (cursor !== null);
    expect(ids.size).toBe(50_000);
    expect(toMinorUnits(result.resumen.totalCreditos)).toBe(credits);
    expect(toMinorUnits(result.resumen.totalDebitos)).toBe(debits);
  }, FULL_DATASET_TIMEOUT_MS);
});

describe('Transfer contracts', () => {
  it.each([
    ['CC', '00123456'], ['NIT', '900123456-1'], ['CE', 'AB123456'],
  ])('should accept %s identifiers and return only receipt fields', async (tipoIdTitular, numeroIdTitular) => {
    const response = await transfer({ ...validTransfer, tipoIdTitular, numeroIdTitular });
    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({
      id: expect.any(String), estado: 'APLICADA', comprobante: expect.any(String),
      fechaHora: new Date(START_TIME).toISOString(),
    });
    expect((await accounts())[0]).toMatchObject({
      saldoDisponible: '184349000.00', saldoContable: '186099000.00', topeDiarioRestante: '49999000.00',
    });
  });

  it.each(['001', '014', '023', '051'])('should accept destination bank %s', async (bancoDestino) => {
    expect((await transfer({ ...validTransfer, bancoDestino })).status).toBe(201);
  });

  it('should return a pending receipt without changing balances or the daily limit', async () => {
    simulation.transferStatus = 'EN_PROCESO';
    expect(await (await transfer()).json()).toMatchObject({ estado: 'EN_PROCESO' });
    expect((await accounts())[0]).toMatchObject({
      saldoDisponible: '184350000.00', saldoContable: '186100000.00', topeDiarioRestante: '50000000.00',
    });
  });
});

describe('Transfer field validation', () => {
  it.each([
    ['cuentaOrigenId', 'unknown'], ['cuentaOrigenId', 'CTA-0105'], ['bancoDestino', '999'],
    ['tipoCuentaDestino', 'COMPENSACION'], ['numeroCuentaDestino', '12345'],
    ['numeroCuentaDestino', '123456789012345678'], ['tipoIdTitular', 'PASS'],
    ['numeroIdTitular', '12345'], ['valor', '999.00'], ['valor', '1000.01'],
    ['valor', '1000'], ['valor', 1000], ['descripcion', 'a'.repeat(41)], ['claveDinamica', '12345'],
  ])('should attach a validation error to %s for %s', async (field, value) => {
    const response = await transfer({ ...validTransfer, [field]: value });
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({
      codigo: 'VALIDACION', errores: expect.arrayContaining([{ campo: field, mensaje: expect.any(String) }]),
    });
  });

  it.each([null, [], {}, { ...validTransfer, extra: 'unsupported' }])(
    'should reject malformed request shapes %j', async (body) => {
      expect((await transfer(body)).status).toBe(400);
    },
  );

  it('should reject malformed JSON without producing a server error', async () => {
    const response = await fetch(`${ORIGIN}/v1/transferencias`, {
      method: 'POST', headers: { 'X-CSRF-Token': simulation.csrfToken, 'Idempotency-Key': KEY }, body: '{',
    });
    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 400, body: { codigo: 'VALIDACION', errores: expect.any(Array) },
    });
  });
});

describe('Transfer headers', () => {
  it.each(['', 'incorrect'])('should reject missing or invalid CSRF values', async (csrf) => {
    const response = await transfer(validTransfer, KEY, csrf);
    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({ codigo: 'CSRF_INVALIDO' });
  });

  it.each(['', 'invalid-key'])('should reject missing or invalid idempotency keys', async (key) => {
    const response = await transfer(validTransfer, key);
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({
      codigo: 'VALIDACION', errores: [{ campo: 'Idempotency-Key', mensaje: expect.any(String) }],
    });
  });
});

describe('Transfer business rejections', () => {
  it.each([
    [{ valor: '999999999.00' }, 'SALDO_INSUFICIENTE'],
    [{ valor: '60000000.00' }, 'TOPE_DIARIO_EXCEDIDO'],
    [{ claveDinamica: '999999' }, 'CLAVE_DINAMICA_INVALIDA'],
  ])('should return %s without debiting the account', async (change, codigo) => {
    const before = await accounts();
    const response = await transfer({ ...validTransfer, ...change });
    expect(response.status).toBe(422);
    expect(await response.json()).toEqual({ codigo });
    expect(await accounts()).toEqual(before);
  });

  it('should reject a dynamic key at the sixty-second expiry boundary', async () => {
    now += 60_000;
    const response = await transfer();
    expect(response.status).toBe(422);
    expect(await response.json()).toEqual({ codigo: 'CLAVE_DINAMICA_INVALIDA' });
  });

  it('should allow a dynamic key only once across different operations', async () => {
    expect((await transfer()).status).toBe(201);
    expect((await transfer(validTransfer, OTHER_KEY)).status).toBe(422);
    simulation.issueDynamicKey('654321');
    expect((await transfer({ ...validTransfer, claveDinamica: '654321' }, crypto.randomUUID())).status).toBe(201);
  });
});

describe('Transfer idempotency', () => {
  it('should replay the original response even when the repeated body changes', async () => {
    const first = await transfer();
    const original = await first.json();
    now += 60_000;
    const repeated = await transfer({ ...validTransfer, valor: '999999999.00' });
    expect(repeated.status).toBe(201);
    expect(await repeated.json()).toEqual(original);
    expect((await accounts())[0].saldoDisponible).toBe('184349000.00');
  });

  it('should debit only once for simultaneous requests using the same key', async () => {
    const responses = await Promise.all([transfer(), transfer({ ...validTransfer, valor: '999999999.00' })]);
    expect(responses.map((response) => response.status)).toEqual([201, 201]);
    expect(await responses[0].json()).toEqual(await responses[1].json());
    expect((await accounts())[0].saldoDisponible).toBe('184349000.00');
  });

  it('should replay processed rejections without storing or reprocessing the request body', async () => {
    const first = await transfer({ ...validTransfer, valor: '999999999.00' });
    const repeated = await transfer();
    expect(repeated.status).toBe(422);
    expect(await repeated.json()).toEqual(await first.json());
  });
});

describe('Session and availability scenarios', () => {
  const operations = [
    () => fetch(`${ORIGIN}/v1/cuentas`), () => movements(), () => transfer(),
  ];

  it.each(operations)('should return session expiry for every endpoint', async (operation) => {
    simulation.sessionExpired = true;
    const response = await operation();
    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ codigo: 'SESION_VENCIDA' });
  });

  it.each(operations)('should return temporary unavailability without invented error codes', async (operation) => {
    simulation.serviceUnavailable = true;
    const response = await operation();
    expect(response.status).toBe(503);
    expect(await response.json()).toBeNull();
  });

  it('should not execute or consume an attempt during temporary unavailability', async () => {
    simulation.serviceUnavailable = true;
    expect((await transfer()).status).toBe(503);
    simulation.serviceUnavailable = false;
    expect((await transfer()).status).toBe(201);
  });
});

describe('Session-wide rate limiting', () => {
  it('should share ten requests per rolling second across all three endpoints', async () => {
    const operations = [() => fetch(`${ORIGIN}/v1/cuentas`), () => movements(), () => transfer()];
    const responses = await Promise.all(Array.from({ length: 10 }, (_, index) => operations[index % 3]()));
    expect(responses.every((response) => response.ok)).toBe(true);
    now += WINDOW_MS - 1;
    const limited = await movements();
    expect(limited.status).toBe(429);
    expect(limited.headers.get('Retry-After')).toBe('1');
    expect(await limited.json()).toBeNull();
    now++;
    expect((await movements()).status).toBe(200);
  });

  it('should isolate the rate limit and idempotency state of separate synthetic sessions', async () => {
    await Promise.all(Array.from({ length: 10 }, () => transfer()));
    const other = new BankingSimulation(() => now);
    server.use(...createBankingHandlers(other, ORIGIN));
    const response = await transfer();
    expect(response.status).toBe(201);
    expect((await accounts())[0].saldoDisponible).toBe('184349000.00');
  });
});
