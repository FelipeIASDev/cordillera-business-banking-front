import { HttpErrorResponse } from '@angular/common/http';
import { computed, DestroyRef, inject, Injectable, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { catchError, EMPTY, of, Subject, switchMap, tap, timer } from 'rxjs';
import { AccountsHttp } from '../../../core/http/accounts-http';
import { Account } from '../../../shared/domain/account';
import { validateDateRange, isValidSearch } from '../domain/movement-filter';
import { MovementPage } from '../infrastructure/movement.contracts';
import { MovementsHttp } from '../infrastructure/movements-http';

const SEARCH_SETTLE_MS = 250;

export interface MovementFilters {
  readonly desde: string;
  readonly hasta: string;
  readonly q: string;
}

interface PageRequest {
  readonly accountId: string;
  readonly filters: MovementFilters;
  readonly cursor: string | null;
  readonly index: number;
  readonly settle: boolean;
}

export type MovementState = 'idle' | 'loading' | 'success' | 'empty' | 'error';
export type AccountsState = 'loading' | 'ready' | 'empty' | 'error';

@Injectable()
export class MovementsFlow {
  private readonly accountsHttp = inject(AccountsHttp);
  private readonly movementsHttp = inject(MovementsHttp);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly requests = new Subject<PageRequest | null>();
  private cursors: (string | null)[] = [null];
  private filters: MovementFilters = { desde: '', hasta: '', q: '' };
  private pendingIndex = 0;

  readonly accounts = signal<readonly Account[]>([]);
  readonly accountsState = signal<AccountsState>('loading');
  readonly selectedAccountId = signal('');
  readonly state = signal<MovementState>('idle');
  readonly page = signal<MovementPage | null>(null);
  readonly pageIndex = signal(0);
  readonly appliedSearch = signal('');
  readonly validationMessage = signal<string | null>(null);
  readonly errorMessage = signal<string | null>(null);
  readonly selectedCurrency = computed(() =>
    this.accounts().find((account) => account.id === this.selectedAccountId())?.moneda ?? '',
  );

  constructor() {
    this.requests.pipe(
      switchMap((request) => {
        if (request === null) {
          return EMPTY;
        }
        return (request.settle ? timer(SEARCH_SETTLE_MS) : of(0)).pipe(
          switchMap(() => this.movementsHttp.getMovements(request.accountId, {
            desde: request.filters.desde,
            hasta: request.filters.hasta,
            ...(request.filters.q ? { q: request.filters.q } : {}),
            ...(request.cursor ? { cursor: request.cursor } : {}),
          })),
          catchError((error: unknown) => {
            this.showError(error);
            return EMPTY;
          }),
          tap((page) => {
            this.page.set(page);
            this.pageIndex.set(request.index);
            this.appliedSearch.set(request.filters.q);
            this.state.set(page.items.length === 0 ? 'empty' : 'success');
          }),
        );
      }),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe();
  }

  loadAccounts(filters: MovementFilters): void {
    this.filters = filters;
    this.accountsState.set('loading');
    this.accountsHttp.getAccounts().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (accounts) => {
        this.accounts.set(accounts);
        this.accountsState.set(accounts.length === 0 ? 'empty' : 'ready');
        if (accounts.length > 0) {
          this.selectAccount(accounts[0].id);
        }
      },
      error: (error: unknown) => {
        this.accountsState.set('error');
        this.showError(error);
      },
    });
  }

  selectAccount(accountId: string): void {
    if (!this.accounts().some((account) => account.id === accountId)) {
      return;
    }
    this.selectedAccountId.set(accountId);
    this.updateSelection();
  }

  setFilters(filters: MovementFilters): void {
    this.filters = filters;
    this.updateSelection();
  }

  nextPage(): void {
    const nextCursor = this.page()?.siguienteCursor;
    if (this.state() !== 'success' || !nextCursor) {
      return;
    }
    const nextIndex = this.pageIndex() + 1;
    this.cursors[nextIndex] = nextCursor;
    this.requestPage(nextIndex);
  }

  previousPage(): void {
    if (this.state() !== 'success' && this.state() !== 'empty') {
      return;
    }
    if (this.pageIndex() > 0) {
      this.requestPage(this.pageIndex() - 1);
    }
  }

  retry(): void {
    if (this.state() === 'error' && this.selectedAccountId()) {
      this.requestPage(this.pendingIndex);
    }
  }

  private updateSelection(): void {
    this.page.set(null);
    this.pageIndex.set(0);
    this.pendingIndex = 0;
    this.cursors = [null];
    this.appliedSearch.set('');
    this.errorMessage.set(null);
    const rangeError = validateDateRange(this.filters.desde, this.filters.hasta);
    const error = rangeError === 'required' ? 'Selecciona ambas fechas contables.'
      : rangeError === 'invalid' ? 'Ingresa fechas contables válidas.'
      : rangeError === 'order' ? 'La fecha inicial debe ser anterior o igual a la final.'
      : rangeError === 'too-long' ? 'El rango no puede superar 92 días.'
      : !isValidSearch(this.filters.q) ? 'Escribe al menos 3 caracteres o deja la búsqueda vacía.'
      : null;
    this.validationMessage.set(error);
    this.requests.next(null);
    this.state.set(error || !this.selectedAccountId() ? 'idle' : 'loading');
    if (!error && this.selectedAccountId()) {
      this.requestPage(0, true);
    }
  }

  private requestPage(index: number, settle = false): void {
    const cursor = this.cursors[index];
    if (cursor === undefined) {
      throw new RangeError('The requested page has no cursor.');
    }
    this.pendingIndex = index;
    this.page.set(null);
    this.errorMessage.set(null);
    this.state.set('loading');
    this.requests.next({
      accountId: this.selectedAccountId(), filters: { ...this.filters }, cursor, index, settle,
    });
  }

  private showError(error: unknown): void {
    if (error instanceof HttpErrorResponse && error.status === 401) {
      this.errorMessage.set('Tu sesión venció. Te estamos enviando a ingreso.');
      this.state.set('error');
      this.router.navigateByUrl('/ingreso').catch((navigationError: unknown) => console.error(navigationError));
      return;
    }
    const retryAfter = error instanceof HttpErrorResponse ? error.headers.get('Retry-After') : null;
    const message = error instanceof HttpErrorResponse && error.status === 429
      ? this.rateLimitMessage(retryAfter)
      : error instanceof HttpErrorResponse && error.status === 503
        ? 'El servicio no está disponible temporalmente. Inténtalo más tarde.'
        : 'No fue posible consultar los movimientos. Inténtalo de nuevo.';
    this.errorMessage.set(message);
    this.state.set('error');
    if (!(error instanceof HttpErrorResponse)) {
      console.error(error);
    }
  }

  private rateLimitMessage(retryAfter: string | null): string {
    const wait = retryAfter === '1' ? '1 segundo' : `${retryAfter ?? 'unos'} segundos`;
    return `Demasiadas consultas. Espera ${wait} e inténtalo de nuevo.`;
  }
}
