import { TestBed } from '@angular/core/testing';
import { Directory } from './directory';
import { DirectoryView } from './directory-view';

describe('Directory', () => {
  function open() {
    const fixture = TestBed.createComponent(Directory);
    const root: HTMLElement = fixture.nativeElement;
    for (const [name, value] of Object.entries({
      title: 'Learners',
      singular: 'learner',
      status: 'ready',
      view: new DirectoryView('class'),
      within: 'Sparks',
      filters: [
        { key: 'draft', label: 'Draft' },
        { key: 'none', label: 'Not started' },
        { key: 'published', label: 'Published' },
      ],
      groupings: [{ key: 'class', label: 'Class', order: ['Embers', 'Sparks'] }],
      rows: [
        { id: '0812', name: 'Jo', detail: '', filters: ['draft'], groups: { class: ['Sparks'] } },
        { id: '1843', name: 'Alex', detail: '', filters: ['none'], groups: { class: ['Embers'] } },
      ],
    }))
      fixture.componentRef.setInput(name, value);
    fixture.detectChanges();
    const click = (text: string) => {
      Array.from(root.querySelectorAll('button'))
        .find((b) => b.textContent!.trim().startsWith(text))!
        .click();
      fixture.detectChanges();
    };
    const names = () => Array.from(root.querySelectorAll('li h3'), (el) => el.textContent);
    return { fixture, root, click, names };
  }

  it('filters by name or ID and sends the matching ID to the edit dialog', () => {
    const { fixture, root, click, names } = open();
    const input = root.querySelector('input')!;
    const search = (query: string) => {
      input.value = query;
      input.dispatchEvent(new Event('input'));
      fixture.detectChanges();
      return names();
    };
    expect(search(' jo ')).toEqual(['Jo']);
    expect(search('1843')).toEqual(['Alex']);
    let edited: string | undefined;
    fixture.componentInstance.edit.subscribe((id) => (edited = id));
    root.querySelector<HTMLButtonElement>('button[aria-label="Edit Alex"]')!.click();
    expect(edited).toBe('1843');

    expect(search('missing')).toEqual([]);
    let all = false;
    fixture.componentInstance.showAll.subscribe(() => (all = true));
    click('Show all classes');
    expect(all).toBe(true);
    click('Clear search');
    expect(input.value).toBe('');
    expect(names()).toHaveLength(2);
  });

  it('groups in a fixed order, folds a group and hides filters that find nothing', () => {
    const { root, click, names } = open();
    expect(names()).toEqual(['Alex', 'Jo']);
    click('Embers');
    expect(names()).toEqual(['Jo']);
    expect(root.querySelector('.group')!.getAttribute('aria-expanded')).toBe('false');
    click('Nothing');
    expect(names()).toEqual(['Jo', 'Alex']);

    expect(root.querySelector('.chips')!.textContent).not.toContain('Published');
    click('Draft');
    expect(names()).toEqual(['Jo']);
    click('Draft');
    expect(names()).toHaveLength(2);
  });
});
