import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { REPORT_LABELS, type ReportStatus } from '../school-records';
import { Progress } from '../progress';
import type { DirectoryView } from './directory-view';

export interface DirectoryRow {
  id: string;
  name: string;
  detail: string;
  /** Class colour beside the name. */
  colour?: string;
  /** Where the record belongs, such as its class. `warn` marks something that is missing. */
  place?: string;
  placeColours?: string[];
  warn?: boolean;
  report?: ReportStatus;
  /** Reports of everyone in this record. */
  reports?: ReportStatus[];
  /** Opens what belongs to the record. */
  link?: string;
  filters: string[];
  groups: Record<string, string[]>;
}
export interface Choice {
  key: string;
  label: string;
}
export interface Grouping extends Choice {
  order: string[];
}

@Component({
  selector: 'lff-directory',
  imports: [Progress],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './directory.html',
  styleUrl: './directory.css',
})
export class Directory {
  readonly title = input.required<string>();
  readonly singular = input.required<string>();
  readonly rows = input.required<DirectoryRow[]>();
  readonly status = input.required<'loading' | 'ready' | 'error'>();
  readonly view = input.required<DirectoryView>();
  readonly filters = input<Choice[]>([]);
  readonly groupings = input<Grouping[]>([]);
  readonly colours = input<Record<string, string>>({});
  /** The class that hides other records, so an empty list can say so. */
  readonly within = input<string>();
  readonly note = input('');
  readonly add = output<void>();
  readonly edit = output<string>();
  readonly remove = output<string>();
  readonly open = output<string>();
  readonly retry = output<void>();
  readonly showAll = output<void>();

  protected readonly labels = REPORT_LABELS;
  protected readonly placeholders = [34, 46, 28, 40, 31, 44];

  private readonly found = computed(() => {
    const text = this.view().query().trim().toLowerCase();
    return this.rows().filter((row) =>
      [row.name, row.id, row.detail, row.place].some((v) => v?.toLowerCase().includes(text)),
    );
  });
  /** Only filters that find something, so none leads to an empty list. */
  protected readonly choices = computed(() => {
    const found = this.found();
    return [
      { key: '', label: 'All', count: found.length },
      ...this.filters()
        .map((f) => ({ ...f, count: found.filter((r) => r.filters.includes(f.key)).length }))
        .filter((f) => f.count || f.key === this.view().filter()),
    ];
  });
  protected readonly matches = computed(() => {
    const filter = this.view().filter();
    return this.found().filter((row) => !filter || row.filters.includes(filter));
  });
  protected readonly sections = computed(() => {
    const matches = this.matches();
    const grouping = this.groupings().find((g) => g.key === this.view().group());
    if (!grouping) return [{ name: '', rows: matches, reports: [] as ReportStatus[] }];
    return grouping.order
      .map((name) => {
        const rows = matches.filter((r) => r.groups[grouping.key]?.includes(name));
        return { name, rows, reports: rows.flatMap((r) => r.report ?? []) };
      })
      .filter((section) => section.rows.length);
  });

  protected foldKey(name: string): string {
    return this.view().group() + '/' + name;
  }
  protected fold(name: string): void {
    const key = this.foldKey(name);
    this.view().folded.update((old) => {
      const next = new Set(old);
      if (!next.delete(key)) next.add(key);
      return next;
    });
  }
  protected clear(): void {
    this.view().query.set('');
    this.view().filter.set('');
  }
}
