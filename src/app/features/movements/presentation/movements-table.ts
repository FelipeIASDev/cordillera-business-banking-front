import { Component, input } from '@angular/core';
import { Movement } from '../domain/movement';
import { HighlightText } from './highlight-text';

@Component({
  selector: 'app-movements-table',
  imports: [HighlightText],
  templateUrl: './movements-table.html',
  styleUrl: './movements-table.scss',
})
export class MovementsTable {
  readonly items = input.required<readonly Movement[]>();
  readonly search = input('');
}
