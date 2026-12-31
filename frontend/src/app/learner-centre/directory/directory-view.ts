import { signal } from '@angular/core';

/** What a person set on one list. An empty filter shows all, an empty group shows one plain list. */
export class DirectoryView {
  readonly query = signal('');
  readonly filter = signal('');
  readonly group;
  readonly folded = signal<ReadonlySet<string>>(new Set());

  constructor(group = '') {
    this.group = signal(group);
  }
}
