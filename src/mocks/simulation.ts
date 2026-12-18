import { TransferRejection } from '../app/core/http/banking-api.contracts';
import { TransferReceipt, TransferStatus } from '../app/features/transfers/domain/transfer';
import { TransferRequest } from '../app/features/transfers/infrastructure/transfer.contracts';
import { Account } from '../app/shared/domain/account';
import { toDecimalAmount, toMinorUnits } from '../app/shared/domain/money';
import { BankingData, generateBankingData } from './data';
import { MovementCatalog } from './movement-catalog';

const REQUESTS_PER_WINDOW = 10;
const RATE_WINDOW_MS = 1000;
const DYNAMIC_KEY_LIFETIME_MS = 60_000;
const MOCK_DYNAMIC_KEY = '123456';
type RequestFailure = 'session-expired' | 'unavailable' | { retryAfter: number };
export type TransferOutcome = TransferReceipt | TransferRejection;

export class BankingSimulation {
  readonly csrfToken = 'mock-csrf-token';
  sessionExpired = false;
  serviceUnavailable = false;
  transferStatus: TransferStatus = 'APLICADA';
  private data?: BankingData;
  private catalog?: MovementCatalog;
  private readonly accountUpdates = new Map<string, Account>();
  private readonly outcomes = new Map<string, TransferOutcome>();
  private requestTimes: number[] = [];
  private dynamicKey = MOCK_DYNAMIC_KEY;
  private dynamicKeyIssuedAt: number;
  private dynamicKeyUsed = false;
  private transferSequence = 0;

  constructor(private readonly now: () => number = Date.now) {
    this.dynamicKeyIssuedAt = now();
  }

  get accounts(): readonly Account[] {
    return this.getData().accounts.map((account) => this.accountUpdates.get(account.id) ?? account);
  }

  get movements(): MovementCatalog {
    this.catalog ??= new MovementCatalog(this.getData());
    return this.catalog;
  }

  reset(): void {
    this.sessionExpired = false;
    this.serviceUnavailable = false;
    this.transferStatus = 'APLICADA';
    this.accountUpdates.clear();
    this.outcomes.clear();
    this.requestTimes = [];
    this.transferSequence = 0;
    this.catalog = undefined;
    this.issueDynamicKey();
  }

  issueDynamicKey(code: string = MOCK_DYNAMIC_KEY): void {
    if (!/^\d{6}$/.test(code)) {
      throw new RangeError('A synthetic dynamic key must contain six digits.');
    }
    this.dynamicKey = code;
    this.dynamicKeyIssuedAt = this.now();
    this.dynamicKeyUsed = false;
  }

  acceptRequest(): RequestFailure | null {
    if (this.sessionExpired) {
      return 'session-expired';
    }
    const now = this.now();
    this.requestTimes = this.requestTimes.filter((time) => now - time < RATE_WINDOW_MS);
    if (this.requestTimes.length >= REQUESTS_PER_WINDOW) {
      return { retryAfter: Math.max(1, Math.ceil((this.requestTimes[0] + RATE_WINDOW_MS - now) / RATE_WINDOW_MS)) };
    }
    this.requestTimes.push(now);
    return this.serviceUnavailable ? 'unavailable' : null;
  }

  findOutcome(key: string): TransferOutcome | undefined {
    return this.outcomes.get(key);
  }

  transfer(request: TransferRequest, account: Account, key: string): TransferOutcome {
    const previous = this.outcomes.get(key);
    if (previous !== undefined) {
      return previous;
    }
    const rejection = this.rejection(request, account);
    const outcome = rejection ?? this.applyTransfer(request, account);
    this.outcomes.set(key, outcome);
    return outcome;
  }

  private getData(): BankingData {
    this.data ??= generateBankingData();
    return this.data;
  }

  private rejection(request: TransferRequest, account: Account): TransferRejection | null {
    const amount = toMinorUnits(request.valor);
    if (amount > toMinorUnits(account.saldoDisponible)) {
      return 'SALDO_INSUFICIENTE';
    }
    if (amount > toMinorUnits(account.topeDiarioRestante)) {
      return 'TOPE_DIARIO_EXCEDIDO';
    }
    const expired = this.now() - this.dynamicKeyIssuedAt >= DYNAMIC_KEY_LIFETIME_MS;
    if (this.dynamicKeyUsed || expired || request.claveDinamica !== this.dynamicKey) {
      return 'CLAVE_DINAMICA_INVALIDA';
    }
    return null;
  }

  private applyTransfer(request: TransferRequest, account: Account): TransferReceipt {
    const amount = toMinorUnits(request.valor);
    if (this.transferStatus === 'APLICADA') {
      this.accountUpdates.set(account.id, {
        ...account,
        saldoDisponible: toDecimalAmount(toMinorUnits(account.saldoDisponible) - amount),
        saldoContable: toDecimalAmount(toMinorUnits(account.saldoContable) - amount),
        topeDiarioRestante: toDecimalAmount(toMinorUnits(account.topeDiarioRestante) - amount),
      });
    }
    this.dynamicKeyUsed = true;
    const sequence = (++this.transferSequence).toString().padStart(6, '0');
    return {
      id: `TRF-${sequence}`,
      estado: this.transferStatus,
      comprobante: `COMP-${sequence}`,
      fechaHora: new Date(this.now()).toISOString(),
    };
  }
}
