import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { Router } from '@angular/router';
import { DialogService } from '../../common/dialog/dialog.service';
import { Directory, type DirectoryRow, type Grouping } from '../directory/directory';
import { REPORT_LABELS, SchoolRecords } from '../school-records';

@Component({
  selector: 'app-learners',
  imports: [Directory],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './learners.html',
})
export class Learners {
  protected readonly records = inject(SchoolRecords);
  protected readonly dialogs = inject(DialogService);
  private readonly router = inject(Router);

  protected readonly filters = [
    { key: 'none', label: 'Not started' },
    { key: 'draft', label: 'Draft' },
    { key: 'published', label: 'Published' },
    { key: 'loose', label: 'No class' },
  ];
  protected readonly groupings = computed<Grouping[]>(() => [
    {
      key: 'class',
      label: 'Class',
      order: [...this.records.classes().map((c) => c.name), 'No class'],
    },
    { key: 'report', label: 'Report', order: Object.values(REPORT_LABELS) },
  ]);
  protected readonly rows = computed<DirectoryRow[]>(() =>
    this.records.shownLearners().map((learner) => {
      const cls = this.records.classOf(learner);
      const report = this.records.statusOf(learner);
      return {
        id: learner.studentId,
        name: learner.name,
        detail: learner.studentId,
        place: cls?.name ?? 'No class',
        placeColours: cls ? [this.records.colours()[cls.name]] : [],
        warn: !cls,
        report: cls && report,
        link: cls && 'Report',
        filters: [cls ? report : 'loose'],
        groups: { class: [cls?.name ?? 'No class'], report: cls ? [REPORT_LABELS[report]] : [] },
      };
    }),
  );

  protected openReport(learner: string): void {
    this.router.navigate(['/learner-centre/results'], {
      queryParams: { class: this.records.chosen()?.classId, learner },
    });
  }
}
