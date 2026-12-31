import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
  input,
  output,
} from '@angular/core';

let rows = 0;

/** One score with its comment. A typed number sets the score and moves to the next row. */
@Component({
  selector: 'lff-mark-row',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './mark-row.html',
  styleUrl: './mark-row.css',
})
export class MarkRow {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly name = input.required<string>();
  readonly detail = input('');
  /** Says whose score this is to someone who cannot see the row. */
  readonly label = input.required<string>();
  readonly score = input.required<number | null>();
  readonly comment = input.required<string>();
  readonly previous = input<number | null>(null);
  readonly previousTerm = input('');
  readonly locked = input(false);
  readonly scored = output<number | null>();
  readonly commented = output<string>();

  protected readonly scores = [0, 1, 2, 3, 4, 5, 6, 7];
  protected readonly group = 'score-' + rows++;

  protected onKey(event: KeyboardEvent): void {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    if (/^[0-7]$/.test(event.key)) {
      event.preventDefault();
      this.scored.emit(Number(event.key));
      this.next(event.key);
    } else if (event.key === 'Backspace' || event.key === 'Delete') {
      event.preventDefault();
      this.scored.emit(null);
    }
  }

  private next(score: string): void {
    let row = this.host.nativeElement.nextElementSibling;
    while (row && !row.querySelector('input:enabled')) row = row.nextElementSibling;
    const target = row
      ? row.querySelector<HTMLInputElement>('input:checked, input[data-first]')
      : this.host.nativeElement.querySelector<HTMLInputElement>(`input[value="${score}"]`);
    target?.focus();
  }
}
