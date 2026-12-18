import { Movement } from '../domain/movement';

export interface MovementQuery {
  readonly desde: string;
  readonly hasta: string;
  readonly q?: string;
  readonly cursor?: string;
  readonly limite?: number;
}

export interface MovementSummary {
  readonly cantidad: number;
  readonly totalCreditos: string;
  readonly totalDebitos: string;
}

export interface MovementPage {
  readonly items: readonly Movement[];
  readonly resumen: MovementSummary;
  readonly siguienteCursor: string | null;
}
