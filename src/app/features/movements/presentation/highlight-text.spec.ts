import { TestBed } from '@angular/core/testing';
import { HighlightText } from './highlight-text';

describe('Highlighted descriptions', () => {
  it('should render untrusted tags literally while marking only the matching text', async () => {
    await TestBed.configureTestingModule({ imports: [HighlightText] }).compileComponents();
    const fixture = TestBed.createComponent(HighlightText);
    fixture.componentRef.setInput('text', 'ABONO PSE FACT 2291 FERRETERIA EL <ROBLE>');
    fixture.componentRef.setInput('search', 'roble');
    fixture.detectChanges();
    const rendered = fixture.nativeElement as HTMLElement;
    expect(rendered.textContent).toContain('ABONO PSE FACT 2291 FERRETERIA EL <ROBLE>');
    expect(rendered.querySelector('mark')?.textContent).toBe('ROBLE');
    expect(rendered.querySelector('roble')).toBeNull();
  });

  it('should treat search punctuation as text rather than a regular expression', async () => {
    await TestBed.configureTestingModule({ imports: [HighlightText] }).compileComponents();
    const fixture = TestBed.createComponent(HighlightText);
    fixture.componentRef.setInput('text', 'TRANSFERENCIA [CLIENTE] [CLIENTE]');
    fixture.componentRef.setInput('search', '[CLIENTE]');
    fixture.detectChanges();
    const rendered = fixture.nativeElement as HTMLElement;
    expect([...rendered.querySelectorAll('mark')].map((mark) => mark.textContent)).toEqual([
      '[CLIENTE]', '[CLIENTE]',
    ]);
  });
});
