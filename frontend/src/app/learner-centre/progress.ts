import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import type { ReportStatus } from './school-records';

@Component({
  selector: 'lff-progress',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { role: 'img', '[attr.aria-label]': 'label()' },
  template: `<i [style.width.%]="share('published')"></i><i [style.width.%]="share('draft')"></i>`,
  styles: `
    :host {
      display: flex;
      flex: none;
      width: 120px;
      height: 0.5rem;
      border-radius: 1rem;
      overflow: hidden;
      background: #eadccd;
    }
    i {
      background: var(--leaf);
    }
    i + i {
      background: #e3ab3a;
    }
  `,
})
export class Progress {
  readonly reports = input.required<ReportStatus[]>();
  protected readonly label = computed(
    () =>
      `${this.count('published')} published, ${this.count('draft')} draft, ${this.count('none')} not started`,
  );

  private count(status: ReportStatus): number {
    return this.reports().filter((s) => s === status).length;
  }
  protected share(status: ReportStatus): number {
    return (this.count(status) / (this.reports().length || 1)) * 100;
  }
}
