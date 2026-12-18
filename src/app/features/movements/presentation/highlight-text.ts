import { Component, computed, input } from '@angular/core';

interface TextPart {
  readonly value: string;
  readonly matched: boolean;
}

@Component({
  selector: 'app-highlight-text',
  template: '@for (part of parts(); track $index) {@if (part.matched) {<mark>{{ part.value }}</mark>} @else {<ng-container>{{ part.value }}</ng-container>}}',
})
export class HighlightText {
  readonly text = input.required<string>();
  readonly search = input('');

  protected readonly parts = computed<readonly TextPart[]>(() => {
    const text = this.text();
    const query = this.search().toLowerCase();
    if (!query) {
      return [{ value: text, matched: false }];
    }
    const lowerText = text.toLowerCase();
    const parts: TextPart[] = [];
    let start = 0;
    let match = lowerText.indexOf(query, start);
    while (match !== -1) {
      if (match > start) {
        parts.push({ value: text.slice(start, match), matched: false });
      }
      parts.push({ value: text.slice(match, match + query.length), matched: true });
      start = match + query.length;
      match = lowerText.indexOf(query, start);
    }
    if (start < text.length) {
      parts.push({ value: text.slice(start), matched: false });
    }
    return parts;
  });
}
