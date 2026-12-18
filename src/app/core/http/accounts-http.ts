import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { Account } from '../../shared/domain/account';
import { BANKING_API_PATH } from './banking-api.contracts';

@Injectable({ providedIn: 'root' })
export class AccountsHttp {
  private readonly http = inject(HttpClient);

  getAccounts(): Observable<readonly Account[]> {
    return this.http.get<readonly Account[]>(`${BANKING_API_PATH}/cuentas`);
  }
}
