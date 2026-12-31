import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { map } from 'rxjs';
import { AuthService } from '../auth/auth.service';
import { ReportDrafts } from './results/report-drafts';
import { SchoolRecords } from './school-records';

@Component({
  selector: 'lff-learner-centre',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  providers: [SchoolRecords, ReportDrafts],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(window:beforeunload)': 'warn($event)',
    '(document:keydown.escape)': 'more.set(false)',
  },
  templateUrl: './learner-centre.html',
  styleUrl: './learner-centre.css',
})
export class LearnerCentre {
  protected readonly auth = inject(AuthService);
  protected readonly records = inject(SchoolRecords);
  private readonly drafts = inject(ReportDrafts);
  /** Opens the website and sign-out links on a phone. */
  protected readonly more = signal(false);
  private readonly router = inject(Router);
  private readonly url = toSignal(this.router.events.pipe(map(() => this.router.url)), {
    initialValue: this.router.url,
  });

  protected readonly pages = computed(() => {
    const r = this.records;
    const open = r.reportLearners().filter((l) => r.statusOf(l) !== 'published').length;
    const results = { name: 'Results', count: open + ' to publish' };
    // Teachers enter results. The records belong to the principal.
    if (!this.auth.hasRole('principal')) return [results];
    return [
      { name: 'Learners', count: r.shownLearners().length },
      { name: 'Classes', count: r.shownClasses().length },
      { name: 'Subjects', count: r.shownSubjects().length },
      { name: 'Teachers', count: r.shownTeachers().length },
      results,
    ];
  });
  protected readonly title = computed(() => {
    const path = this.url().split(/[/?#]/)[2];
    return this.pages().find((p) => p.name.toLowerCase() === path)?.name ?? 'Teachers’ Corner';
  });

  constructor() {
    // Unsaved scores and open forms come first. Then the person signs in again.
    effect((onCleanup) => {
      if (!this.auth.expired()) return;
      const end = () => {
        const busy = this.drafts.count() || this.drafts.saving();
        if (!busy && !document.querySelector('dialog[open]')) this.auth.signInAgain();
      };
      end();
      const timer = setInterval(end, 3000);
      onCleanup(() => clearInterval(timer));
    });
    inject(DestroyRef).onDestroy(() => {
      if (this.auth.expired()) this.auth.clear();
    });
  }

  /** Scores that were typed but not saved would be lost with the page. */
  mayLeave(): boolean {
    const count = this.drafts.count();
    return (
      !count ||
      window.confirm(
        `Leave without saving? The changes to ${count === 1 ? 'one report' : count + ' reports'} will be lost.`,
      )
    );
  }
  protected warn(event: Event): void {
    if (this.drafts.count()) event.preventDefault();
  }
}
