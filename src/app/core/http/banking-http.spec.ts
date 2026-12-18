import { HttpErrorResponse, HttpXsrfTokenExtractor } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { MOCK_PLATFORM_LOCATION_CONFIG } from '@angular/common/testing';
import { TestBed } from '@angular/core/testing';
import { appConfig } from '../../app.config';
import { MovementsHttp } from '../../features/movements/infrastructure/movements-http';
import { TransfersHttp } from '../../features/transfers/infrastructure/transfers-http';
import { TransferRequest } from '../../features/transfers/infrastructure/transfer.contracts';
import { AccountsHttp } from './accounts-http';

const KEY = 'eb304e99-9acd-4cd0-9917-8921a20648ac';
const CSRF = 'synthetic-xsrf-value';
const transferRequest: TransferRequest = {
  cuentaOrigenId: 'CTA-0042', bancoDestino: '014', tipoCuentaDestino: 'AHORROS',
  numeroCuentaDestino: '0001234567', tipoIdTitular: 'NIT', numeroIdTitular: '900123456-1',
  valor: '1000.00', descripcion: 'Pago de prueba', claveDinamica: '123456',
};
let http: HttpTestingController;

beforeEach(() => {
  TestBed.configureTestingModule({
    providers: [
      ...appConfig.providers,
      provideHttpClientTesting(),
      { provide: MOCK_PLATFORM_LOCATION_CONFIG, useValue: { startUrl: 'http://localhost/' } },
      { provide: HttpXsrfTokenExtractor, useValue: { getToken: () => CSRF } },
    ],
  });
  http = TestBed.inject(HttpTestingController);
});
afterEach(() => http.verify());

describe('Banking HTTP reads', () => {
  it('should request accounts from the same origin without an authentication token', () => {
    const result = jest.fn();
    TestBed.inject(AccountsHttp).getAccounts().subscribe(result);
    const request = http.expectOne('/v1/cuentas');
    expect(request.request.method).toBe('GET');
    expect(request.request.headers.has('Authorization')).toBe(false);
    expect(request.request.headers.has('X-CSRF-Token')).toBe(false);
    request.flush([]);
    expect(result).toHaveBeenCalledWith([]);
  });

  it('should send accounting filters and preserve literal query text', () => {
    TestBed.inject(MovementsHttp).getMovements('CTA-0077', {
      desde: '2026-10-01', hasta: '2026-10-31', q: '<CEDRO> & ref', limite: 50, cursor: 'opaque+/=',
    }).subscribe();
    const request = http.expectOne((candidate) => candidate.url === '/v1/cuentas/CTA-0077/movimientos');
    expect(request.request.params.get('q')).toBe('<CEDRO> & ref');
    expect(request.request.params.get('cursor')).toBe('opaque+/=');
    expect(request.request.params.get('desde')).toBe('2026-10-01');
    expect(request.request.params.get('hasta')).toBe('2026-10-31');
    expect(request.request.params.get('limite')).toBe('50');
    request.flush({ items: [], resumen: { cantidad: 0, totalCreditos: '0.00', totalDebitos: '0.00' }, siguienteCursor: null });
  });

  it('should abort the HTTP request when a query subscription is cancelled', () => {
    const subscription = TestBed.inject(MovementsHttp).getMovements('CTA-0077', {
      desde: '2026-10-01', hasta: '2026-10-31',
    }).subscribe();
    const request = http.expectOne((candidate) => candidate.url.endsWith('/movimientos'));
    subscription.unsubscribe();
    expect(request.cancelled).toBe(true);
  });
});

describe('Banking HTTP writes and errors', () => {
  it('should preserve decimal and identifier strings and use the configured CSRF header', () => {
    TestBed.inject(TransfersHttp).transfer(transferRequest, KEY).subscribe();
    const request = http.expectOne('/v1/transferencias');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual(transferRequest);
    expect(request.request.headers.get('Idempotency-Key')).toBe(KEY);
    expect(request.request.headers.get('X-CSRF-Token')).toBe(CSRF);
    expect(request.request.headers.has('X-XSRF-TOKEN')).toBe(false);
    request.flush({ id: 'TRF-1', estado: 'APLICADA', comprobante: 'COMP-1', fechaHora: '2026-10-31T12:00:00Z' }, {
      status: 201, statusText: 'Created',
    });
  });

  it('should expose HTTP errors and retry headers without swallowing or retrying them', () => {
    const rejected = jest.fn();
    TestBed.inject(AccountsHttp).getAccounts().subscribe({ error: rejected });
    http.expectOne('/v1/cuentas').flush(null, {
      status: 429, statusText: 'Too Many Requests', headers: { 'Retry-After': '1' },
    });
    expect(rejected).toHaveBeenCalledWith(expect.any(HttpErrorResponse));
    const error: HttpErrorResponse = rejected.mock.calls[0][0];
    expect(error.status).toBe(429);
    expect(error.headers.get('Retry-After')).toBe('1');
    http.expectNone('/v1/cuentas');
  });
});
