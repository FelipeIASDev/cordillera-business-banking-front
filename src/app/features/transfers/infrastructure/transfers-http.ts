import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { BANKING_API_PATH } from '../../../core/http/banking-api.contracts';
import { TransferReceipt } from '../domain/transfer';
import { TransferRequest } from './transfer.contracts';

@Injectable({ providedIn: 'root' })
export class TransfersHttp {
  private readonly http = inject(HttpClient);

  transfer(request: TransferRequest, idempotencyKey: string): Observable<TransferReceipt> {
    return this.http.post<TransferReceipt>(`${BANKING_API_PATH}/transferencias`, request, {
      headers: { 'Idempotency-Key': idempotencyKey },
    });
  }
}
