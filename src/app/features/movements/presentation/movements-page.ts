import { Component, DestroyRef, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { MovementsFlow } from '../application/movements-flow';
import { MovementsTable } from './movements-table';

const RECENT_ACCOUNTING_DAYS = 30;

function localDate(date: Date): string {
  const year = date.getFullYear();
  const month = (date.getMonth() + 1).toString().padStart(2, '0');
  const day = date.getDate().toString().padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function recentDates(): { desde: string; hasta: string } {
  const today = new Date();
  const start = new Date(today);
  start.setDate(start.getDate() - RECENT_ACCOUNTING_DAYS + 1);
  return { desde: localDate(start), hasta: localDate(today) };
}

@Component({
  selector: 'app-movements-page',
  imports: [ReactiveFormsModule, MovementsTable],
  providers: [MovementsFlow],
  templateUrl: './movements-page.html',
  styleUrl: './movements-page.scss',
})
export class MovementsPage {
  readonly flow = inject(MovementsFlow);
  private readonly destroyRef = inject(DestroyRef);
  private readonly dates = recentDates();

  readonly filters = new FormGroup({
    desde: new FormControl(this.dates.desde, { nonNullable: true }),
    hasta: new FormControl(this.dates.hasta, { nonNullable: true }),
    q: new FormControl('', { nonNullable: true }),
  });

  constructor() {
    this.filters.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      this.flow.setFilters(this.filters.getRawValue());
    });
    this.flow.loadAccounts(this.filters.getRawValue());
  }
}
