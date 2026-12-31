import { computed, inject, Injectable, signal } from '@angular/core';
import { catchError, forkJoin, map, of } from 'rxjs';
import { ApiService } from '../../api/api.service';
import { SchoolRecords } from '../school-records';
import type { LearnerResponseDto, ResultStatus, SubjectResults, TermResultEntry } from '@api/types';

type Mark = Pick<SubjectResults, 'result' | 'feedback'>;
interface Draft {
  studentId: string;
  term: number;
  year: number;
  /** By subject name, as reports are stored. */
  marks: Record<string, Mark>;
}

/** Scores and comments that were typed but not saved. They stay while the person moves around. */
@Injectable()
export class ReportDrafts {
  private readonly api = inject(ApiService);
  private readonly records = inject(SchoolRecords);
  private readonly drafts = signal<ReadonlyMap<string, Draft>>(new Map());

  readonly count = computed(() => this.drafts().size);
  readonly saving = signal(false);
  readonly message = signal('');
  readonly failed = signal('');

  unsaved(learner: LearnerResponseDto): boolean {
    return this.drafts().has(this.key(learner));
  }

  mark(learner: LearnerResponseDto, subject: string): Mark {
    const entry = this.records.entryOf(learner);
    const typed =
      entry?.status === 'published'
        ? undefined
        : this.drafts().get(this.key(learner))?.marks[subject];
    return (
      typed ?? entry?.subjects.find((s) => s.name === subject) ?? { result: null, feedback: '' }
    );
  }

  change(learner: LearnerResponseDto, subject: string, change: Partial<Mark>): void {
    const { result, feedback } = this.mark(learner, subject);
    const draft = this.draftOf(learner);
    const marks = { ...draft.marks, [subject]: { result, feedback, ...change } };
    this.drafts.update((all) => new Map(all).set(this.key(learner), { ...draft, marks }));
    this.message.set('');
    this.failed.set('');
  }

  /** The subjects of this learner that have no score yet. */
  missing(learner: LearnerResponseDto): string[] {
    return this.subjects(learner).filter((name) => this.mark(learner, name).result == null);
  }

  save(): void {
    const drafts = [...this.drafts().values()];
    this.send(
      drafts,
      'draft',
      drafts.length === 1 ? 'Draft saved.' : `${drafts.length} drafts saved.`,
    );
  }

  publish(learner: LearnerResponseDto): void {
    if (this.missing(learner).length) return;
    this.send([this.draftOf(learner)], 'published', 'Report published.');
  }

  private send(drafts: Draft[], status: ResultStatus, done: string): void {
    if (this.saving() || !drafts.length) return;
    // One request for each child, also with several terms, so that none overwrites another.
    const children = this.records
      .learners()
      .map((learner) => ({
        learner,
        sent: drafts.filter((d) => d.studentId === learner.studentId),
      }))
      .filter((child) => child.sent.length);
    if (!children.length) return;

    this.saving.set(true);
    this.message.set('');
    this.failed.set('');
    forkJoin(
      children.map(({ learner, sent }) => {
        const termResults = sent.map((draft) => this.entry(learner, draft, status));
        return this.api
          .updateLearner(learner.studentId, {
            termResults,
            ...(learner.revision != null ? { revision: learner.revision } : {}),
          })
          .pipe(
            map((response) => {
              this.records.keep(learner.studentId, termResults, response.revision);
              // A draft that changed again while it was being saved is another object, and stays.
              this.drafts.update(
                (all) => new Map([...all].filter(([, draft]) => !sent.includes(draft))),
              );
              return '';
            }),
            catchError(() => of(learner.name)),
          );
      }),
    ).subscribe((results) => {
      const names = results.filter(Boolean);
      this.saving.set(false);
      if (names.length) {
        this.failed.set(`Couldn’t save ${names.join(', ')}. Your changes are still here.`);
      } else this.message.set(done);
    });
  }

  private entry(learner: LearnerResponseDto, draft: Draft, status: ResultStatus): TermResultEntry {
    const { term, year, marks } = draft;
    const stored = this.records.entryOf(learner, term, year)?.subjects;
    return {
      term,
      year,
      status,
      subjects: this.subjects(learner).map((name) => {
        const { result, feedback } = marks[name] ??
          stored?.find((s) => s.name === name) ?? { result: null, feedback: '' };
        return { name, result, feedback };
      }),
    };
  }

  private draftOf(learner: LearnerResponseDto): Draft {
    return (
      this.drafts().get(this.key(learner)) ?? {
        studentId: learner.studentId,
        term: this.records.term(),
        year: this.records.year(),
        marks: {},
      }
    );
  }
  private subjects(learner: LearnerResponseDto): string[] {
    const cls = this.records.classOf(learner);
    return cls ? this.records.subjectsOf(cls).map((s) => s.name) : [];
  }
  private key(learner: LearnerResponseDto): string {
    return `${learner.studentId}/${this.records.year()}/${this.records.term()}`;
  }
}
