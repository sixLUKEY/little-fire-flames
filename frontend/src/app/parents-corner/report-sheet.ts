import { ChangeDetectionStrategy, Component, ElementRef, input, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { HIGHEST_SCORE, type Report } from './report';

/** One term report that looks like the sheet of paper a school hands out. */
@Component({
  selector: 'app-report-sheet',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './report-sheet.html',
  styleUrl: './report-sheet.css',
})
export class ReportSheet {
  readonly child = input.required<string>();
  readonly studentId = input.required<string>();
  /** Null while the school has published nothing for this child. */
  readonly report = input.required<Report | null>();

  protected readonly highest = HIGHEST_SCORE;
  protected readonly steps = Array.from({ length: HIGHEST_SCORE }, (_, i) => i + 1);
  private readonly heading = viewChild.required<ElementRef<HTMLElement>>('heading');

  /** Brings keyboard and screen reader users from the form to the report. */
  focus(): void {
    this.heading().nativeElement.focus();
  }
}
