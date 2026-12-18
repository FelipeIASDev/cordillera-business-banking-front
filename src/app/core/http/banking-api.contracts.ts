export const BANKING_API_PATH = '/v1';

export interface FieldError {
  readonly campo: string;
  readonly mensaje: string;
}

export interface ValidationError {
  readonly codigo: 'VALIDACION';
  readonly errores: readonly FieldError[];
}

export type TransferRejection =
  | 'SALDO_INSUFICIENTE'
  | 'TOPE_DIARIO_EXCEDIDO'
  | 'CLAVE_DINAMICA_INVALIDA';

export type BankingApiError =
  | { readonly codigo: 'FILTRO_INVALIDO'; readonly detalle: string }
  | { readonly codigo: 'SESION_VENCIDA' }
  | { readonly codigo: 'CSRF_INVALIDO' }
  | { readonly codigo: TransferRejection }
  | ValidationError;
