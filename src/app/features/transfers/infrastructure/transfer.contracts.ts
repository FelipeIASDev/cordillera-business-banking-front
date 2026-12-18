import {
  DestinationAccountType,
  DestinationBankCode,
  HolderIdType,
} from '../domain/transfer';

export interface TransferRequest {
  readonly cuentaOrigenId: string;
  readonly bancoDestino: DestinationBankCode;
  readonly tipoCuentaDestino: DestinationAccountType;
  readonly numeroCuentaDestino: string;
  readonly tipoIdTitular: HolderIdType;
  readonly numeroIdTitular: string;
  readonly valor: string;
  readonly descripcion: string;
  readonly claveDinamica: string;
}
