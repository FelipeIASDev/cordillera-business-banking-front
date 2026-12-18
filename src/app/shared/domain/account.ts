export interface Account {
  readonly id: string;
  readonly alias: string;
  readonly tipo: string;
  readonly numeroEnmascarado: string;
  readonly moneda: string;
  readonly saldoDisponible: string;
  readonly saldoContable: string;
  readonly topeDiarioRestante: string;
  readonly permiteTransferenciaTerceros: boolean;
}
