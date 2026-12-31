import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { FormGroup, NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ApiService } from '../api/api.service';
import { buildReport, publishedTerms, termName, type Report } from './report';
import { downloadReport } from './report-pdf';
import { ReportSheet } from './report-sheet';
import type { ReportResponseDto, TermResultEntry } from '@api/types';

@Component({
  selector: 'app-parents-corner',
  imports: [ReactiveFormsModule, RouterLink, ReportSheet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './parents-corner.html',
  styleUrl: './parents-corner.css',
})
export class ParentsCorner {
  private readonly apiService = inject(ApiService);
  private readonly formBuilder = inject(NonNullableFormBuilder);

  protected student = signal<ReportResponseDto | null>(null);
  protected loading = signal<boolean>(false);
  protected error = signal('');
  protected readonly chosen = signal<TermResultEntry | null>(null);
  protected readonly termName = termName;

  protected form: FormGroup = this.formBuilder.group({
    studentId: this.formBuilder.control<string>(''),
  });

  protected readonly terms = computed(() => publishedTerms(this.student()));
  /** The chosen term, or the newest one. */
  protected readonly entry = computed(() => this.chosen() ?? this.terms().at(-1) ?? null);
  protected readonly report = computed<Report | null>(() => {
    const learner = this.student();
    const entry = this.entry();
    return learner && entry ? buildReport(learner, entry) : null;
  });
  private readonly sheet = viewChild(ReportSheet);

  constructor() {
    effect(() => {
      const sheet = this.sheet();
      if (sheet) untracked(() => sheet.focus());
    });
  }

  protected onSubmit(event: Event) {
    event.preventDefault();
    if (this.form.invalid || this.loading()) return;

    const studentId = this.form.controls['studentId'].value?.trim();
    if (!studentId) return;

    this.error.set('');
    this.loading.set(true);
    this.student.set(null);

    this.apiService.getReports(studentId).subscribe({
      next: (response) => {
        this.loading.set(false);
        if (response.data?.length) {
          this.chosen.set(null);
          this.student.set(response.data[0]);
        } else {
          this.error.set('No child found with this code. Check it and try again.');
        }
      },
      error: ({ status }: { status?: number }) => {
        this.loading.set(false);
        this.error.set(
          status === 429
            ? 'Many people are opening reports right now. Try again in a minute.'
            : 'Could not load the report. Please try again.',
        );
      },
    });
  }

  protected viewAnotherChild() {
    this.student.set(null);
    this.error.set('');
    this.form.controls['studentId'].setValue('');
  }

  protected download(report: Report): void {
    void downloadReport(report);
  }
}
