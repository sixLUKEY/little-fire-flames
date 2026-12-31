import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { DialogService } from '../../common/dialog/dialog.service';
import { Directory, type DirectoryRow, type Grouping } from '../directory/directory';
import { SchoolRecords } from '../school-records';

const UNUSED = 'Not used yet';

@Component({
  selector: 'app-subjects',
  imports: [Directory],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './subjects.html',
})
export class Subjects {
  protected readonly records = inject(SchoolRecords);
  protected readonly dialogs = inject(DialogService);

  protected readonly filters = [
    { key: 'used', label: 'Used' },
    { key: 'unused', label: UNUSED },
  ];
  protected readonly groupings = computed<Grouping[]>(() => [
    { key: 'use', label: 'Use', order: ['Every class', 'Some classes', UNUSED] },
    { key: 'class', label: 'Class', order: [...this.records.classes().map((c) => c.name), UNUSED] },
  ]);
  protected readonly rows = computed<DirectoryRow[]>(() => {
    const classes = this.records.classes();
    const shown = this.records.shownClasses();
    return this.records.shownSubjects().map((subject) => {
      const used = classes.filter((c) => this.records.subjectsOf(c).includes(subject));
      const every = used.length > 0 && used.length === classes.length;
      return {
        id: subject.subjectId,
        name: subject.name,
        detail: subject.description,
        place: every ? 'Every class' : used.map((c) => c.name).join(', ') || UNUSED,
        placeColours: every ? [] : used.map((c) => this.records.colours()[c.name]),
        filters: [used.length ? 'used' : 'unused'],
        groups: {
          use: [every ? 'Every class' : used.length ? 'Some classes' : UNUSED],
          class: used.length ? used.filter((c) => shown.includes(c)).map((c) => c.name) : [UNUSED],
        },
      };
    });
  });
}
