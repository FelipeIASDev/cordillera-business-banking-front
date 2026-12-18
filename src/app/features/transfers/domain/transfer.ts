export const DESTINATION_BANK_CODES = ['001', '014', '023', '051'] as const;
export type DestinationBankCode = (typeof DESTINATION_BANK_CODES)[number];
export type DestinationAccountType = 'AHORROS' | 'CORRIENTE';
export type HolderIdType = 'CC' | 'NIT' | 'CE';
export type TransferStatus = 'APLICADA' | 'EN_PROCESO';

export interface TransferReceipt {
  readonly id: string;
  readonly estado: TransferStatus;
  readonly comprobante: string;
  readonly fechaHora: string;
}
