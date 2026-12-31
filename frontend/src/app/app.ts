import { ViewportScroller } from '@angular/common';
import { Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs';
import { Navbar } from './common/navbar/navbar';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, Navbar],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App {
  constructor() {
    // Links to a section leave room for the menu. The space above each heading does the rest.
    inject(ViewportScroller).setOffset([0, 40]);
  }

  /** Teachers’ Corner is a screen of its own, without the website menu. */
  protected readonly inStudio = toSignal(
    inject(Router).events.pipe(
      filter((event) => event instanceof NavigationEnd),
      map((event) => event.urlAfterRedirects.startsWith('/learner-centre')),
    ),
    { initialValue: false },
  );
}
