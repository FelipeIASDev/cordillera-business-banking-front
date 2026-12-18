import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting, TestRequest } from '@angular/common/http/testing';
import { ComponentFixture, fakeAsync, TestBed, tick } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { routes } from '../../../app.routes';
import { Account } from '../../../shared/domain/account';
import { Movement } from '../domain/movement';
import { MovementPage } from '../infrastructure/movement.contracts';
import { MovementsPage } from './movements-page';

const SEARCH_SETTLE_MS = 250;
const accounts: readonly Account[] = [
  {
    id: 'CTA-0042', alias: 'Operativa', tipo: 'CORRIENTE', numeroEnmascarado: 'XXXX4417',
    moneda: 'COP', saldoDisponible: '10000.00', saldoContable: '10000.00',
    topeDiarioRestante: '10000.00', permiteTransferenciaTerceros: true,
  },
  {
    id: 'CTA-0077', alias: 'Recaudo', tipo: 'AHORROS', numeroEnmascarado: 'XXXX0981',
    moneda: 'COP', saldoDisponible: '50000.00', saldoContable: '50000.00',
    topeDiarioRestante: '10000.00', permiteTransferenciaTerceros: true,
  },
];
const credit: Movement = {
  id: 'MOV-1', fechaContable: '2026-10-31', fechaHora: '2026-11-01T02:10:44Z',
  descripcion: 'ABONO PSE FACT 2291 FERRETERIA EL <ROBLE>', referencia: 'PSE-1',
  naturaleza: 'C', valor: '1000.00', moneda: 'COP', saldo: '10000.00',
};
const debit: Movement = {
  ...credit, id: 'MOV-2', descripcion: 'PAGO PROVEEDOR', referencia: 'PROV-2',
  naturaleza: 'D', valor: '50.00', saldo: '9000.00',
};

function movementPage(items: readonly Movement[], next: string | null = null): MovementPage {
  return {
    items, resumen: { cantidad: items.length, totalCreditos: '1000.00', totalDebitos: '50.00' },
    siguienteCursor: next,
  };
}

let fixture: ComponentFixture<MovementsPage>;
let controller: HttpTestingController;

beforeEach(async () => {
  await TestBed.configureTestingModule({
    imports: [MovementsPage],
    providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter(routes)],
  }).compileComponents();
  fixture = TestBed.createComponent(MovementsPage);
  controller = TestBed.inject(HttpTestingController);
  fixture.detectChanges();
});

afterEach(() => {
  fixture.destroy();
  controller.verify({ ignoreCancelled: true });
});

function loadAccounts(items: readonly Account[] = accounts): void {
  controller.expectOne('/v1/cuentas').flush(items);
  fixture.detectChanges();
}

function requestAfterSettling(): TestRequest {
  tick(SEARCH_SETTLE_MS);
  return controller.expectOne((request) => request.url.endsWith('/movimientos'));
}

function rendered(): HTMLElement {
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

describe('Movements accounts and initial results', () => {
  it('should load accounts and request a recent accounting range without an explicit page limit', fakeAsync(() => {
    expect(rendered().textContent).toContain('Cargando cuentas');
    loadAccounts();
    expect(rendered().querySelectorAll('select option')).toHaveLength(2);
    expect(rendered().textContent).toContain('Operativa - XXXX4417 - COP');
    expect(rendered().textContent).not.toContain('0001234567');
    const request = requestAfterSettling();
    const from = request.request.params.get('desde') ?? '';
    const to = request.request.params.get('hasta') ?? '';
    expect((Date.parse(to) - Date.parse(from)) / 86_400_000).toBe(29);
    expect(request.request.params.has('limite')).toBe(false);
    expect(request.request.params.has('q')).toBe(false);
    request.flush(movementPage([credit, debit]));
    expect(rendered().textContent).toContain('Resumen del filtro');
    expect(rendered().textContent).toContain('COP 1000.00');
    expect(rendered().textContent).toContain('COP 50.00');
    expect(rendered().textContent).toContain('Entrada +');
    expect(rendered().textContent).toContain('Salida −');
  }));

  it('should clear previous account results and restart pagination on account change', fakeAsync(() => {
    loadAccounts();
    requestAfterSettling().flush(movementPage([credit], 'cursor-one'));
    expect(rendered().textContent).toContain(credit.referencia);
    const select = rendered().querySelector('#account') as HTMLSelectElement;
    expect(select.options[1]?.value).toBe('CTA-0077');
    select.value = 'CTA-0077';
    select.dispatchEvent(new Event('change'));
    expect(rendered().textContent).toContain('Cargando movimientos');
    expect(rendered().textContent).not.toContain(credit.referencia);
    const request = controller.expectOne((candidate) => candidate.url.endsWith('/movimientos'));
    expect(request.request.url).toContain('CTA-0077');
    expect(request.request.params.has('cursor')).toBe(false);
    request.flush(movementPage([debit]));
    expect(rendered().textContent).toContain(debit.referencia);
    expect(rendered().textContent).not.toContain(credit.referencia);
  }));
});

describe('Movements account and date errors', () => {
  it('should show an account load error and allow retrying', fakeAsync(() => {
    controller.expectOne('/v1/cuentas').flush(null, { status: 503, statusText: 'Unavailable' });
    expect(rendered().getAttribute('role')).not.toBe('alert');
    expect(rendered().textContent).toContain('temporalmente');
    const retry = rendered().querySelector('button') as HTMLButtonElement;
    retry.click();
    loadAccounts();
    requestAfterSettling().flush(movementPage([]));
    expect(rendered().textContent).toContain('No se encontraron movimientos');
  }));

  it('should show an empty account state without requesting movements', fakeAsync(() => {
    loadAccounts([]);
    tick(SEARCH_SETTLE_MS);
    expect(rendered().textContent).toContain('No hay cuentas disponibles');
    controller.expectNone((request) => request.url.endsWith('/movimientos'));
  }));

  it.each([
    ['missing date', { desde: '' }, 'Selecciona ambas fechas'],
    ['invalid date', { desde: '2026-02-30' }, 'fechas contables válidas'],
  ])('should not request movements for %s', fakeAsync((_, filter, message) => {
    loadAccounts();
    requestAfterSettling();
    fixture.componentInstance.filters.patchValue(filter);
    tick(SEARCH_SETTLE_MS);
    expect(rendered().textContent).toContain(message);
    controller.expectNone((request) => request.url.endsWith('/movimientos'));
  }));

  it('should reject reversed dates and a range longer than 92 inclusive days', fakeAsync(() => {
    loadAccounts();
    requestAfterSettling();
    const filters = fixture.componentInstance.filters;
    const to = filters.controls.hasta.value;
    filters.controls.desde.setValue('2027-01-01');
    expect(rendered().textContent).toContain('fecha inicial');
    const tooEarly = new Date(`${to}T00:00:00Z`);
    tooEarly.setUTCDate(tooEarly.getUTCDate() - 92);
    filters.controls.desde.setValue(tooEarly.toISOString().slice(0, 10));
    tick(SEARCH_SETTLE_MS);
    expect(rendered().textContent).toContain('92 días');
    controller.expectNone((request) => request.url.endsWith('/movimientos'));
  }));
});

describe('Movements search', () => {
  it('should query the API for description or reference, and allow clearing the search', fakeAsync(() => {
    loadAccounts();
    requestAfterSettling().flush(movementPage([credit]));
    const search = fixture.componentInstance.filters.controls.q;
    search.setValue('PSE');
    const request = requestAfterSettling();
    expect(request.request.params.get('q')).toBe('PSE');
    request.flush(movementPage([credit]));
    expect(rendered().querySelector('mark')?.textContent).toBe('PSE');
    search.setValue('PROV-2');
    const byReference = requestAfterSettling();
    expect(byReference.request.params.get('q')).toBe('PROV-2');
    byReference.flush(movementPage([debit]));
    expect(rendered().textContent).toContain(debit.referencia);
    search.setValue('');
    const cleared = requestAfterSettling();
    expect(cleared.request.params.has('q')).toBe(false);
    cleared.flush(movementPage([credit]));
  }));

  it('should reject a short search and cancel the outstanding request immediately', fakeAsync(() => {
    loadAccounts();
    const old = requestAfterSettling();
    fixture.componentInstance.filters.controls.q.setValue('ab');
    expect(old.cancelled).toBe(true);
    tick(SEARCH_SETTLE_MS);
    expect(rendered().textContent).toContain('al menos 3 caracteres');
    controller.expectNone((request) => request.url.endsWith('/movimientos'));
  }));

  it('should ignore earlier searches that finish after a new filter is entered', fakeAsync(() => {
    loadAccounts();
    const old = requestAfterSettling();
    const search = fixture.componentInstance.filters.controls.q;
    search.setValue('PRO');
    expect(old.cancelled).toBe(true);
    search.setValue('ROBLE');
    tick(SEARCH_SETTLE_MS);
    const latest = controller.expectOne((request) =>
      request.url.endsWith('/movimientos') && request.params.get('q') === 'ROBLE');
    latest.flush(movementPage([credit]));
    const text = rendered();
    expect(text.textContent).toContain('<ROBLE>');
    expect(text.querySelector('roble')).toBeNull();
    expect(text.querySelector('mark')?.textContent).toBe('ROBLE');
  }));
});

describe('Movements cursor pagination', () => {
  it('should navigate between cursor pages and keep only the current page visible', fakeAsync(() => {
    loadAccounts();
    requestAfterSettling().flush(movementPage([credit], 'opaque-next'));
    const next = rendered().querySelector('nav button:last-child') as HTMLButtonElement;
    next.click();
    const second = controller.expectOne((request) =>
      request.url.endsWith('/movimientos') && request.params.get('cursor') === 'opaque-next');
    expect(rendered().textContent).not.toContain(credit.referencia);
    second.flush(movementPage([debit]));
    expect(rendered().textContent).toContain('Página 2');
    expect((rendered().querySelector('nav button:last-child') as HTMLButtonElement).disabled).toBe(true);
    (rendered().querySelector('nav button:first-child') as HTMLButtonElement).click();
    const first = controller.expectOne((request) =>
      request.url.endsWith('/movimientos') && !request.params.has('cursor'));
    first.flush(movementPage([credit], 'opaque-next'));
    expect(rendered().textContent).toContain('Página 1');
    expect(rendered().textContent).not.toContain(debit.referencia);
  }));

  it('should restart the cursor after changing dates and show the API-wide empty summary', fakeAsync(() => {
    loadAccounts();
    requestAfterSettling().flush(movementPage([credit], 'opaque-next'));
    fixture.componentInstance.filters.controls.desde.setValue('2026-10-01');
    const request = requestAfterSettling();
    expect(request.request.params.has('cursor')).toBe(false);
    request.flush({
      items: [], resumen: { cantidad: 0, totalCreditos: '0.00', totalDebitos: '0.00' },
      siguienteCursor: null,
    });
    expect(rendered().textContent).toContain('No se encontraron movimientos');
    expect(rendered().textContent).toContain('COP 0.00');
  }));
});

describe('Movements API errors', () => {
  it('should show an explicit error for HTTP 503 and allow an immediate retry', fakeAsync(() => {
    loadAccounts();
    requestAfterSettling().flush(null, { status: 503, statusText: 'Failure' });
    expect(rendered().textContent).toContain('temporalmente');
    retryButton().click();
    controller.expectOne((request) => request.url.endsWith('/movimientos')).flush(movementPage([credit]));
    expect(rendered().textContent).toContain(credit.referencia);
  }));

  it('should block retrying for the Retry-After period after HTTP 429', fakeAsync(() => {
    loadAccounts();
    requestAfterSettling().flush(null, {
      status: 429, statusText: 'Too Many Requests', headers: { 'Retry-After': '2' },
    });
    expect(rendered().textContent).toContain('Espera 2 segundos');
    expect(retryButton().disabled).toBe(true);
    tick(1000);
    expect(retryButton().disabled).toBe(true);
    expect(rendered().textContent).toContain('Podrás reintentar en 1 s');
    tick(1000);
    expect(retryButton().disabled).toBe(false);
    retryButton().click();
    controller.expectOne((request) => request.url.endsWith('/movimientos')).flush(movementPage([credit]));
    expect(rendered().textContent).toContain(credit.referencia);
  }));

  it('should show the rate limit message when accounts cannot be loaded', fakeAsync(() => {
    controller.expectOne('/v1/cuentas').flush(null, {
      status: 429, statusText: 'Too Many Requests', headers: { 'Retry-After': '1' },
    });
    expect(rendered().textContent).toContain('Espera 1 segundo');
    expect((rendered().querySelector('button') as HTMLButtonElement).disabled).toBe(true);
    tick(1000);
    expect((rendered().querySelector('button') as HTMLButtonElement).disabled).toBe(false);
  }));

  it('should navigate to ingreso and stop querying when the session expires', fakeAsync(() => {
    loadAccounts();
    requestAfterSettling().flush({ codigo: 'SESION_VENCIDA' }, {
      status: 401, statusText: 'Unauthorized',
    });
    tick();
    expect(TestBed.inject(Router).url).toBe('/ingreso');
    expect(rendered().textContent).not.toContain('Reintentar');
    fixture.componentInstance.filters.controls.q.setValue('PSE');
    tick(SEARCH_SETTLE_MS);
    controller.expectNone((request) => request.url.endsWith('/movimientos'));
  }));
});

describe('Movements concurrency', () => {
  it('should send one request for rapid typing after the debounce period', fakeAsync(() => {
    loadAccounts();
    requestAfterSettling();
    const search = fixture.componentInstance.filters.controls.q;
    ['PRO', 'PROV', 'PROVE', 'PROVEE'].forEach((value) => {
      search.setValue(value);
      tick(SEARCH_SETTLE_MS / 5);
    });
    controller.expectNone((request) => request.url.endsWith('/movimientos'));
    tick(SEARCH_SETTLE_MS);
    const request = controller.expectOne((candidate) => candidate.url.endsWith('/movimientos'));
    expect(request.request.params.get('q')).toBe('PROVEE');
  }));

  it('should not query again when the same filters are emitted', fakeAsync(() => {
    loadAccounts();
    requestAfterSettling().flush(movementPage([credit]));
    fixture.componentInstance.filters.patchValue(fixture.componentInstance.filters.getRawValue());
    tick(SEARCH_SETTLE_MS);
    controller.expectNone((request) => request.url.endsWith('/movimientos'));
    expect(rendered().textContent).toContain(credit.referencia);
  }));
});

describe('Movements invalidation and lifecycle', () => {
  it('should keep the latest results when an older response arrives after a newer one', fakeAsync(() => {
    loadAccounts();
    const search = fixture.componentInstance.filters.controls.q;
    requestAfterSettling();
    search.setValue('PROV');
    const older = requestAfterSettling();
    search.setValue('NOMINA');
    const newer = requestAfterSettling();
    expect(older.cancelled).toBe(true);
    newer.flush(movementPage([credit]));
    expect(rendered().textContent).toContain(credit.referencia);
    expect(rendered().textContent).not.toContain(debit.referencia);
  }));

  it('should cancel an outstanding search when the account or dates change', fakeAsync(() => {
    loadAccounts();
    const first = requestAfterSettling();
    fixture.componentInstance.filters.controls.desde.setValue('2026-10-01');
    expect(first.cancelled).toBe(true);
    const second = requestAfterSettling();
    fixture.componentInstance.filters.controls.q.setValue('PSE');
    tick(SEARCH_SETTLE_MS);
    const third = controller.expectOne((request) => request.url.endsWith('/movimientos'));
    expect(second.cancelled).toBe(true);
    const select = rendered().querySelector('#account') as HTMLSelectElement;
    select.value = 'CTA-0077';
    select.dispatchEvent(new Event('change'));
    expect(third.cancelled).toBe(true);
    expect(controller.expectOne((request) => request.url.includes('CTA-0077'))).toBeDefined();
  }));

  it('should cancel a pending search and clear results when the search is cleared', fakeAsync(() => {
    loadAccounts();
    requestAfterSettling().flush(movementPage([credit]));
    const search = fixture.componentInstance.filters.controls.q;
    search.setValue('PSE');
    search.setValue('');
    tick(SEARCH_SETTLE_MS);
    const request = controller.expectOne((candidate) => candidate.url.endsWith('/movimientos'));
    expect(request.request.params.has('q')).toBe(false);
  }));
});

describe('Movements lifecycle', () => {
  it('should cancel requests and ignore later emissions after the component is destroyed', fakeAsync(() => {
    loadAccounts();
    const pending = requestAfterSettling();
    const filters = fixture.componentInstance.filters;
    fixture.destroy();
    expect(pending.cancelled).toBe(true);
    filters.controls.q.setValue('PSE');
    tick(SEARCH_SETTLE_MS);
    controller.expectNone((request) => request.url.endsWith('/movimientos'));
  }));
});

function retryButton(): HTMLButtonElement {
  return [...rendered().querySelectorAll('button')].find((button) =>
    button.textContent?.includes('Reintentar consulta')) as HTMLButtonElement;
}
