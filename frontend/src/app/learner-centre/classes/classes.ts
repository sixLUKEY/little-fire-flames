import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { Router } from '@angular/router';
import { DialogService } from '../../common/dialog/dialog.service';
import { Directory, type DirectoryRow, type Grouping } from '../directory/directory';
import { SchoolRecords } from '../school-records';

@Component({
  selector: 'app-classes',
  imports: [Directory],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './classes.html',
})
export class Classes {
  protected readonly records = inject(SchoolRecords);
  protected readonly dialogs = inject(DialogService);
  private readonly router = inject(Router);

  protected readonly filters = [
    { key: 'todo', label: 'Reports to do' },
    { key: 'done', label: 'Reports finished' },
    { key: 'noteacher', label: 'No teacher' },
  ];
  protected readonly groupings = computed<Grouping[]>(() => [
    {
      key: 'progress',
      label: 'Report progress',
      order: ['Not started', 'Under way', 'Finished', 'No learners'],
    },
  ]);
  protected readonly rows = computed<DirectoryRow[]>(() =>
    this.records.shownClasses().map((cls) => {
      const reports = this.records.learnersOf(cls).map((l) => this.records.statusOf(l));
      const teacher = this.records.teacherOf(cls);
      const subjects = this.records.subjectsOf(cls).length;
      const progress = !reports.length
        ? 'No learners'
        : reports.every((s) => s === 'published')
          ? 'Finished'
          : reports.every((s) => s === 'none')
            ? 'Not started'
            : 'Under way';
      const filters = progress === 'Finished' ? ['done'] : reports.length ? ['todo'] : [];
      return {
        id: cls.classId,
        name: cls.name,
        detail: `${cls.classId} · ${subjects} ${subjects === 1 ? 'subject' : 'subjects'}`,
        colour: this.records.colours()[cls.name],
        place: teacher?.name ?? 'No teacher',
        warn: !teacher,
        reports,
        link: `${reports.length} ${reports.length === 1 ? 'learner' : 'learners'}`,
        filters: teacher ? filters : [...filters, 'noteacher'],
        groups: { progress: [progress] },
      };
    }),
  );

  protected openLearners(classId: string): void {
    this.router.navigate(['/learner-centre/learners'], { queryParams: { class: classId } });
  }
}
