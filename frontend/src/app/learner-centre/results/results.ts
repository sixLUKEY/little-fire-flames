import {
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  linkedSignal,
  signal,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { REPORT_LABELS, SchoolRecords, type ReportStatus } from '../school-records';
import { MarkRow } from './mark-row';
import { ReportDrafts } from './report-drafts';
import { getTermLabel, getYearsAvailable } from './term-periods';
import type { LearnerResponseDto } from '@api/types';

@Component({
  selector: 'app-results',
  imports: [MarkRow],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './results.html',
  styleUrl: './results.css',
})
export class Results {
  protected readonly records = inject(SchoolRecords);
  protected readonly drafts = inject(ReportDrafts);
  private readonly query = toSignal(inject(ActivatedRoute).queryParamMap);
  private readonly sheet = viewChild<ElementRef<HTMLElement>>('sheet');

  protected readonly labels = REPORT_LABELS;
  protected readonly terms = [1, 2, 3, 4];
  private readonly years = [...getYearsAvailable(), new Date().getFullYear()];
  protected readonly firstYear = Math.min(...this.years);
  protected readonly lastYear = Math.max(...this.years);
  protected readonly termLabel = computed(() =>
    getTermLabel(this.records.term(), this.records.year()),
  );

  protected readonly by = signal<'child' | 'subject'>('child');
  protected readonly filter = signal<ReportStatus | ''>('');
  protected readonly folded = signal<ReadonlySet<string>>(new Set());
  private readonly studentId = linkedSignal(() => this.query()?.get('learner') ?? '');
  private readonly subjectId = signal('');
  /** On a phone the list and the sheet take turns. */
  protected readonly open = linkedSignal(() => !!this.query()?.get('learner'));

  protected readonly tally = computed(() => {
    const all = this.records.reportLearners();
    const count = (status: ReportStatus) =>
      all.filter((l) => this.records.statusOf(l) === status).length;
    return [
      { key: '' as const, label: 'All', count: all.length },
      { key: 'none' as const, label: 'To do', count: count('none') },
      { key: 'draft' as const, label: 'Draft', count: count('draft') },
      { key: 'published' as const, label: 'Done', count: count('published') },
    ];
  });
  protected readonly groups = computed(() =>
    this.records
      .shownClasses()
      .map((cls) => ({
        cls,
        learners: this.records
          .learnersOf(cls)
          .filter((l) => !this.filter() || this.records.statusOf(l) === this.filter()),
      }))
      .filter((group) => group.learners.length),
  );
  protected readonly learner = computed(() => {
    const all = this.records.reportLearners();
    return all.find((l) => l.studentId === this.studentId()) ?? all.at(0);
  });
  protected readonly learnerClass = computed(() => {
    const learner = this.learner();
    return learner && this.records.classOf(learner);
  });
  protected readonly learnerSubjects = computed(() => {
    const cls = this.learnerClass();
    return cls ? this.records.subjectsOf(cls) : [];
  });

  protected readonly subjects = computed(() => {
    const classes = this.records.shownClasses();
    return this.records
      .subjects()
      .map((subject) => {
        const learners = classes
          .filter((c) => this.records.subjectsOf(c).includes(subject))
          .flatMap((c) => this.records.learnersOf(c));
        const scored = learners.filter((l) => this.drafts.mark(l, subject.name).result != null);
        return { ...subject, learners, scored: scored.length };
      })
      .filter((subject) => subject.learners.length);
  });
  protected readonly subject = computed(() => {
    const all = this.subjects();
    return all.find((s) => s.subjectId === this.subjectId()) ?? all.at(0);
  });

  /** Another child, subject or term gets new fields, so no focus or size carries over. */
  protected sheetKey(row: string): string {
    const sheet = this.by() === 'child' ? this.learner()?.studentId : this.subject()?.subjectId;
    return [sheet, this.records.year(), this.records.term(), row].join('/');
  }
  protected scoredOf(learner: LearnerResponseDto): string {
    const cls = this.records.classOf(learner);
    const total = cls ? this.records.subjectsOf(cls).length : 0;
    return `${total - this.drafts.missing(learner).length}/${total}`;
  }
  /** Last term's score, to compare with. */
  protected previous(learner: LearnerResponseDto, subject: string): number | null {
    const entry = this.records.entryOf(learner, this.records.term() - 1);
    return entry?.subjects.find((s) => s.name === subject)?.result ?? null;
  }
  protected missingText(learner: LearnerResponseDto): string {
    const missing = this.drafts.missing(learner);
    if (!missing.length) return 'Every subject is scored.';
    return `Still to score: ${missing.length > 2 ? missing.length + ' subjects' : missing.join(' and ')}.`;
  }

  protected fold(classId: string): void {
    this.folded.update((old) => {
      const next = new Set(old);
      if (!next.delete(classId)) next.add(classId);
      return next;
    });
  }
  protected pickLearner(id: string): void {
    this.studentId.set(id);
    this.show();
  }
  protected pickSubject(id: string): void {
    this.subjectId.set(id);
    this.show();
  }
  protected next(): void {
    if (this.by() === 'subject') {
      const all = this.subjects();
      const at = all.findIndex((s) => s.subjectId === this.subject()?.subjectId);
      this.pickSubject(all[(at + 1) % all.length].subjectId);
      return;
    }
    const all = this.groups().flatMap((g) => g.learners);
    if (!all.length) return;
    const at = all.findIndex((l) => l.studentId === this.learner()?.studentId);
    this.pickLearner(all[(at + 1) % all.length].studentId);
  }
  private show(): void {
    this.open.set(true);
    this.drafts.message.set('');
    this.sheet()?.nativeElement.scrollTo?.(0, 0);
  }
}
