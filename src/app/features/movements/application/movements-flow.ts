import { HttpErrorResponse } from '@angular/common/http';
import { computed, DestroyRef, inject, Injectable, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { catchError, EMPTY, of, Subject, Subscription, switchMap, take, tap, timer } from 'rxjs';
import { AccountsHttp } from '../../../core/http/accounts-http';
import { Account } from '../../../shared/domain/account';
import {
  DateRangeError, isValidSearch, MAX_ACCOUNTING_DAYS, MIN_SEARCH_CHARACTERS, validateDateRange,
} from '../domain/movement-filter';
import { MovementPage } from '../infrastructure/movement.contracts';
import { MovementsHttp } from '../infrastructure/movements-http';

const SEARCH_DEBOUNCE_MS = 250;
const MILLISECONDS_PER_SECOND = 1000;
const DEFAULT_RETRY_AFTER_SECONDS = 1;
const MAX_RETRY_AFTER_SECONDS = 60;
const MOVEMENTS_FAILURE_MESSAGE = 'No fue posible consultar los movimientos. Inténtalo de nuevo.';
const ACCOUNTS_FAILURE_MESSAGE = 'No fue posible cargar las cuentas.';
const UNAVAILABLE_MESSAGE = 'El servicio no está disponible temporalmente. Inténtalo más tarde.';
const SESSION_EXPIRED_MESSAGE = 'Tu sesión venció. Te estamos enviando a ingreso.';
const SEARCH_MESSAGE = `Escribe al menos ${MIN_SEARCH_CHARACTERS} caracteres o deja la búsqueda vacía.`;
const RANGE_MESSAGES: Record<DateRangeError, string> = {
  required: 'Selecciona ambas fechas contables.',
  invalid: 'Ingresa fechas contables válidas.',
  order: 'La fecha inicial debe ser anterior o igual a la final.',
  'too-long': `El rango no puede superar ${MAX_ACCOUNTING_DAYS} días.`,
};

export interface MovementFilters {
  readonly desde: string;
  readonly hasta: string;
  readonly q: string;
}

export function sameFilters(left: MovementFilters, right: MovementFilters): boolean {
  return left.desde === right.desde && left.hasta === right.hasta && left.q === right.q;
}

interface PageRequest {
  readonly accountId: string;
  readonly filters: MovementFilters;
  readonly cursor: string | null;
  readonly index: number;
  readonly debounced: boolean;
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
  private accountsRequest: Subscription | null = null;
  private cooldown: Subscription | null = null;

  readonly accounts = signal<readonly Account[]>([]);
  readonly accountsState = signal<AccountsState>('loading');
  readonly selectedAccountId = signal('');
  readonly state = signal<MovementState>('idle');
  readonly page = signal<MovementPage | null>(null);
  readonly pageIndex = signal(0);
  readonly appliedSearch = signal('');
  readonly validationMessage = signal<string | null>(null);
  readonly errorMessage = signal<string | null>(null);
  readonly accountsMessage = signal<string | null>(null);
  readonly retryWaitSeconds = signal(0);
  readonly sessionExpired = signal(false);
  readonly selectedCurrency = computed(() =>
    this.accounts().find((account) => account.id === this.selectedAccountId())?.moneda ?? '',
  );

  constructor() {
    this.requests.pipe(
      switchMap((request) => {
        if (request === null) {
          return EMPTY;
        }
        return (request.debounced ? timer(SEARCH_DEBOUNCE_MS) : of(0)).pipe(
          switchMap(() => this.movementsHttp.getMovements(request.accountId, {
            desde: request.filters.desde,
            hasta: request.filters.hasta,
            ...(request.filters.q ? { q: request.filters.q } : {}),
            ...(request.cursor ? { cursor: request.cursor } : {}),
          })),
          catchError((error: unknown) => {
            this.showMovementsError(error);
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
    if (this.sessionExpired() || this.retryWaitSeconds() > 0) {
      return;
    }
    this.accountsRequest?.unsubscribe();
    this.filters = filters;
    this.accountsState.set('loading');
    this.accountsRequest = this.accountsHttp.getAccounts().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (accounts) => {
        this.accounts.set(accounts);
        this.accountsState.set(accounts.length === 0 ? 'empty' : 'ready');
        if (accounts.length > 0) {
          this.selectAccount(accounts[0].id);
        }
      },
      error: (error: unknown) => {
        this.accountsState.set('error');
        this.accountsMessage.set(this.describeFailure(error, ACCOUNTS_FAILURE_MESSAGE));
      },
    });
  }

  selectAccount(accountId: string): void {
    if (!this.accounts().some((account) => account.id === accountId)) {
      return;
    }
    this.selectedAccountId.set(accountId);
    this.updateSelection(false);
  }

  setFilters(filters: MovementFilters): void {
    if (sameFilters(filters, this.filters)) {
      return;
    }
    const searchOnly = filters.desde === this.filters.desde && filters.hasta === this.filters.hasta;
    this.filters = filters;
    this.updateSelection(searchOnly);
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
    if (this.state() === 'error' && this.selectedAccountId() && !this.sessionExpired() && this.retryWaitSeconds() === 0) {
      this.requestPage(this.pendingIndex);
    }
  }

  private validate(): string | null {
    const rangeError = validateDateRange(this.filters.desde, this.filters.hasta);
    if (rangeError) {
      return RANGE_MESSAGES[rangeError];
    }
    return isValidSearch(this.filters.q) ? null : SEARCH_MESSAGE;
  }

  private updateSelection(debounced: boolean): void {
    if (this.sessionExpired()) {
      return;
    }
    this.stopCooldown();
    this.page.set(null);
    this.pageIndex.set(0);
    this.pendingIndex = 0;
    this.cursors = [null];
    this.appliedSearch.set('');
    this.errorMessage.set(null);
    const error = this.validate();
    this.validationMessage.set(error);
    this.requests.next(null);
    this.state.set(error || !this.selectedAccountId() ? 'idle' : 'loading');
    if (!error && this.selectedAccountId()) {
      this.requestPage(0, debounced);
    }
  }

  private requestPage(index: number, debounced = false): void {
    const cursor = this.cursors[index];
    if (cursor === undefined) {
      throw new RangeError('The requested page has no cursor.');
    }
    this.pendingIndex = index;
    this.page.set(null);
    this.errorMessage.set(null);
    this.state.set('loading');
    this.requests.next({
      accountId: this.selectedAccountId(), filters: { ...this.filters },       cursor, index, debounced,
    });
  }

        private showMovementsError(error: unknown): void {
          this.errorMessage.set(this.describeFailure(error, MOVEMENTS_FAILURE_MESSAGE));
    this.state.set('error');
        }

        private describeFailure(error: unknown, fallback: string): string {
    if (!(error instanceof HttpErrorResponse)) {
      console.error(error);
            return fallback;
          }
          if (error.status === 401) {
            this.expireSession();
            return SESSION_EXPIRED_MESSAGE;
    }
          if (error.status === 429) {
            const seconds = this.retryAfterSeconds(error);
            this.startCooldown(seconds);
            return this.rateLimitMessage(seconds);
          }
          return error.status === 503 ? UNAVAILABLE_MESSAGE : fallback;
  }

        private expireSession(): void {
          this.sessionExpired.set(true);
          this.stopCooldown();
          this.requests.next(null);
          this.accountsRequest?.unsubscribe();
          this.router.navigateByUrl('/ingreso').catch((navigationError: unknown) => console.error(navigationError));
        }

        private retryAfterSeconds(error: HttpErrorResponse): number {
          const seconds = Math.ceil(Number(error.headers.get('Retry-After')));
          return Number.isFinite(seconds) && seconds > 0
            ? Math.min(seconds, MAX_RETRY_AFTER_SECONDS)
            : DEFAULT_RETRY_AFTER_SECONDS;
        }

        private startCooldown(seconds: number): void {
          this.stopCooldown();
          this.retryWaitSeconds.set(seconds);
          this.cooldown = timer(MILLISECONDS_PER_SECOND, MILLISECONDS_PER_SECOND).pipe(
            take(seconds),
            takeUntilDestroyed(this.destroyRef),
          ).subscribe((tick) => this.retryWaitSeconds.set(seconds - tick - 1));
        }

        private stopCooldown(): void {
          this.cooldown?.unsubscribe();
          this.cooldown = null;
          this.retryWaitSeconds.set(0);
        }

        private rateLimitMessage(seconds: number): string {
          return `Demasiadas consultas. Espera ${seconds === 1 ? '1 segundo' : `${seconds} segundos`} e inténtalo de nuevo.`;
  }
}
