import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { BANKING_API_PATH } from '../../../core/http/banking-api.contracts';
import { MovementPage, MovementQuery } from './movement.contracts';

@Injectable({ providedIn: 'root' })
export class MovementsHttp {
  private readonly http = inject(HttpClient);

  getMovements(accountId: string, query: MovementQuery): Observable<MovementPage> {
    let params = new HttpParams();
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined) {
        params = params.set(key, value);
      }
    }

    const path = `${BANKING_API_PATH}/cuentas/${encodeURIComponent(accountId)}/movimientos`;
    return this.http.get<MovementPage>(path, { params });
  }
}
