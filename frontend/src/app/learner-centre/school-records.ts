import { computed, DestroyRef, inject, Injectable, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { forkJoin, of, Subscription } from 'rxjs';
import { ApiService } from '../api/api.service';
import { AuthService } from '../auth/auth.service';
import { DialogService } from '../common/dialog/dialog.service';
import { DirectoryView } from './directory/directory-view';
import type {
  ClassResponseDto,
  LearnerResponseDto,
  SubjectResponseDto,
  TeacherResponseDto,
  TermResultEntry,
} from '@api/types';

export type ReportStatus = 'none' | 'draft' | 'published';
export const REPORT_LABELS: Record<ReportStatus, string> = {
  none: 'Not started',
  draft: 'Draft',
  published: 'Published',
};

const COLOURS = ['#d9822b', '#a53c3e', '#637f1d', '#3c7ca3', '#7a5aa6', '#c2567f'];
const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name);

/** The records behind every tab of Teachers’ Corner, and the class that all tabs follow. */
@Injectable()
export class SchoolRecords {
  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly query = toSignal(inject(ActivatedRoute).queryParamMap);
  private request?: Subscription;

  readonly status = signal<'loading' | 'ready' | 'error'>('loading');
  readonly classes = signal<ClassResponseDto[]>([]);
  readonly learners = signal<LearnerResponseDto[]>([]);
  readonly subjects = signal<SubjectResponseDto[]>([]);
  readonly teachers = signal<TeacherResponseDto[]>([]);

  readonly year = signal(new Date().getFullYear());
  /** South African terms follow the quarters closely enough to start on the right one. */
  readonly term = signal(Math.floor(new Date().getMonth() / 3) + 1);

  /** The chosen class, kept in the address. Null means all classes, also for an unknown ID. */
  readonly chosen = computed(
    () => this.classes().find((c) => c.classId === this.query()?.get('class')) ?? null,
  );

  /** Search, filter and grouping of each tab, kept while the person moves between tabs. */
  readonly views = {
    learners: new DirectoryView('class'),
    classes: new DirectoryView(''),
    subjects: new DirectoryView('use'),
    teachers: new DirectoryView(''),
  };

  readonly shownClasses = computed(() => {
    const chosen = this.chosen();
    return chosen ? [chosen] : this.classes();
  });
  readonly shownLearners = computed(() => {
    const chosen = this.chosen();
    return chosen ? this.learnersOf(chosen) : this.learners();
  });
  readonly shownSubjects = computed(() => {
    const chosen = this.chosen();
    return chosen ? this.subjectsOf(chosen) : this.subjects();
  });
  readonly shownTeachers = computed(() => {
    const chosen = this.chosen();
    return chosen
      ? this.teachers().filter((t) => this.classesOf(t).includes(chosen))
      : this.teachers();
  });
  /** Reports need a class, because the class decides the subjects. */
  readonly reportLearners = computed(() => this.shownClasses().flatMap((c) => this.learnersOf(c)));
  readonly colours = computed<Record<string, string>>(() =>
    Object.fromEntries(this.classes().map((c, i) => [c.name, COLOURS[i % COLOURS.length]])),
  );

  constructor() {
    this.load();
    inject(DialogService)
      .dataChanged$.pipe(takeUntilDestroyed())
      .subscribe(() => this.load());
    inject(DestroyRef).onDestroy(() => this.request?.unsubscribe());
  }

  load(): void {
    this.request?.unsubscribe();
    // After a change the old rows stay in place until the new ones arrive.
    if (this.status() === 'error') this.status.set('loading');
    this.request = forkJoin({
      classes: this.api.getClasses(),
      learners: this.api.getLearners(),
      subjects: this.api.getSubjects(),
      teachers: this.auth.hasRole('principal') ? this.api.getTeachers() : of({ data: [] }),
    }).subscribe({
      next: ({ classes, learners, subjects, teachers }) => {
        this.classes.set([...classes.data].sort((a, b) => a.classId.localeCompare(b.classId)));
        this.learners.set([...learners.data].sort(byName));
        this.subjects.set([...subjects.data].sort(byName));
        this.teachers.set([...teachers.data].sort(byName));
        this.status.set('ready');
      },
      error: () => this.status.set('error'),
    });
  }

  choose(classId: string | null): void {
    this.router.navigate([], {
      queryParams: { class: classId, learner: null },
      queryParamsHandling: 'merge',
    });
  }

  classOf(learner: LearnerResponseDto): ClassResponseDto | undefined {
    return this.classes().find((c) => c.classId === learner.classId);
  }
  learnersOf(cls: ClassResponseDto): LearnerResponseDto[] {
    return this.learners().filter((l) => l.classId === cls.classId);
  }
  /** A class without a list of its own takes every subject. */
  subjectsOf(cls: ClassResponseDto): SubjectResponseDto[] {
    const ids = cls.subjectIds;
    return ids?.length ? this.subjects().filter((s) => ids.includes(s.subjectId)) : this.subjects();
  }
  teacherOf(cls: ClassResponseDto): TeacherResponseDto | undefined {
    return this.teachers().find((t) => t.teacherId === cls.teacherId);
  }
  classesOf(teacher: TeacherResponseDto): ClassResponseDto[] {
    return this.classes().filter((c) => c.teacherId === teacher.teacherId);
  }

  entryOf(
    learner: LearnerResponseDto,
    term = this.term(),
    year = this.year(),
  ): TermResultEntry | undefined {
    // Older records can hold the term or year as text.
    return learner.termResults?.find((e) => Number(e.term) === term && Number(e.year) === year);
  }
  statusOf(learner: LearnerResponseDto): ReportStatus {
    return this.entryOf(learner)?.status ?? 'none';
  }

  /** Shows saved entries at once, without loading everything again. */
  keep(studentId: string, entries: TermResultEntry[], revision?: number): void {
    const replaced = (old: TermResultEntry) =>
      entries.some((e) => e.term === Number(old.term) && e.year === Number(old.year));
    this.learners.update((list) =>
      list.map((l) =>
        l.studentId === studentId
          ? {
              ...l,
              revision: revision ?? l.revision,
              termResults: [...(l.termResults ?? []).filter((e) => !replaced(e)), ...entries],
            }
          : l,
      ),
    );
  }
}
