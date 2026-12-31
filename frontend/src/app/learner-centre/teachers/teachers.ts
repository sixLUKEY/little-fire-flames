import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { DialogService } from '../../common/dialog/dialog.service';
import { Directory, type DirectoryRow, type Grouping } from '../directory/directory';
import { SchoolRecords } from '../school-records';

const NO_CLASS = 'Without a class';

@Component({
  selector: 'app-teachers',
  imports: [Directory],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './teachers.html',
})
export class Teachers {
  protected readonly records = inject(SchoolRecords);
  protected readonly dialogs = inject(DialogService);

  protected readonly filters = [
    { key: 'with', label: 'With a class' },
    { key: 'without', label: NO_CLASS },
  ];
  protected readonly groupings = computed<Grouping[]>(() => [
    {
      key: 'class',
      label: 'Class',
      order: [...this.records.classes().map((c) => c.name), NO_CLASS],
    },
  ]);
  protected readonly rows = computed<DirectoryRow[]>(() =>
    this.records.shownTeachers().map((teacher) => {
      const names = this.records.classesOf(teacher).map((c) => c.name);
      return {
        id: teacher.teacherId,
        name: teacher.name,
        detail: teacher.description,
        place: names.join(', ') || NO_CLASS,
        placeColours: names.map((name) => this.records.colours()[name]),
        filters: [names.length ? 'with' : 'without'],
        groups: { class: names.length ? names : [NO_CLASS] },
      };
    }),
  );
}
