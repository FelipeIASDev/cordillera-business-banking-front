export interface Movement {
  readonly id: string;
  readonly fechaContable: string;
  readonly fechaHora: string;
  readonly descripcion: string;
  readonly referencia: string;
  readonly naturaleza: 'C' | 'D';
  readonly valor: string;
  readonly moneda: string;
  readonly saldo: string;
}
