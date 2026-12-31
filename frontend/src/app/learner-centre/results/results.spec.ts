import { TestBed } from '@angular/core/testing';
import { openSchool } from '../school-records.testing';
import { Results } from './results';

describe('Results', () => {
  function open() {
    const school = openSchool();
    const fixture = TestBed.createComponent(Results);
    const root: HTMLElement = fixture.nativeElement;
    fixture.detectChanges();
    const button = (text: string) =>
      Array.from(root.querySelectorAll('button')).find((b) =>
        b.textContent!.trim().startsWith(text),
      )!;
    const click = (text: string) => {
      button(text).click();
      fixture.detectChanges();
    };
    const press = (row: number, key: string) => {
      const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
      root.querySelectorAll('fieldset')[row].querySelector('input')!.dispatchEvent(event);
      fixture.detectChanges();
    };
    const score = (row = 0) =>
      root.querySelectorAll('fieldset')[row].querySelector<HTMLInputElement>('input:checked')
        ?.value;
    const request = (id: string) =>
      school.http.expectOne((r) => r.method === 'PUT' && r.url.endsWith('/v1/learners/' + id));
    return { ...school, fixture, root, button, click, press, score, request };
  }

  it('starts without a score, keeps typed work while moving around and then saves it all', () => {
    const { fixture, records, drafts, root, click, press, score, button, request, http } = open();
    click('Jo');
    expect(score()).toBeUndefined();
    expect(root.querySelector('.previous')!.textContent!.trim()).toBe('3');
    press(0, '5');
    expect(score()).toBe('5');

    // Subjects are in order of name, so Reading comes after Music.
    click('Sam');
    press(1, '4');
    click('Term 1');
    expect(score(1)).toBeUndefined();
    click('Term 2');
    expect(score(1)).toBe('4');
    click('Jo');
    expect(score()).toBe('5');

    click('Save 2 drafts');
    const jo = request('11');
    const sam = request('13');
    expect(jo.request.body).toEqual({
      termResults: [
        {
          term: 2,
          year: 2026,
          status: 'draft',
          subjects: [{ name: 'Reading', result: 5, feedback: '' }],
        },
      ],
    });
    expect(sam.request.body.termResults[0].subjects).toEqual([
      { name: 'Music', result: null, feedback: '' },
      { name: 'Reading', result: 4, feedback: '' },
    ]);
    jo.flush({});
    sam.flush({}, { status: 500, statusText: 'Down' });
    fixture.detectChanges();
    expect(root.querySelector('[role=alert]')!.textContent).toContain('Sam');
    expect(drafts.count()).toBe(1);
    expect(records.statusOf(records.learners().find((l) => l.name === 'Jo')!)).toBe('draft');
    expect(button('Save draft').disabled).toBe(false);
    http.verify();
  });

  it('uses the new server revision for the next save', () => {
    const { records, fixture, click, press, request, http } = open();
    records.learners.update((rows) => rows.map((row) => ({ ...row, revision: 4 })));
    fixture.detectChanges();
    click('Jo');
    press(0, '5');
    click('Save draft');
    const save = request('11');
    expect(save.request.body.revision).toBe(4);
    save.flush({ revision: 5 });
    fixture.detectChanges();
    press(0, '6');
    click('Save draft');
    const again = request('11');
    expect(again.request.body.revision).toBe(5);
    again.flush({ revision: 6 });
    http.verify();
  });

  it('publishes only a complete report, after asking, and then locks it', () => {
    const { fixture, root, click, press, button, request, http } = open();
    click('Jo');
    expect(button('Publish').disabled).toBe(true);
    press(0, '8');
    expect(button('Publish').disabled).toBe(true);
    press(0, '0');
    expect(button('Publish').disabled).toBe(false);
    press(0, 'Backspace');
    expect(button('Publish').disabled).toBe(true);
    press(0, '6');

    // jsdom does not implement native dialog methods.
    const confirmation = root.querySelector('dialog')!;
    confirmation.showModal = () => (confirmation.open = true);
    confirmation.close = () => (confirmation.open = false);
    click('Publish');
    expect(confirmation.open).toBe(true);
    http.expectNone((r) => r.method === 'PUT');
    confirmation.querySelector<HTMLButtonElement>('.dialog-btn-primary')!.click();
    const save = request('11');
    expect(save.request.body.termResults[0]).toMatchObject({
      status: 'published',
      subjects: [{ name: 'Reading', result: 6 }],
    });
    save.flush({});
    fixture.detectChanges();
    expect(root.querySelector('fieldset')!.disabled).toBe(true);
    // Only the button inside the closed confirmation is left.
    expect(root.querySelector('footer > .dialog-btn-primary')).toBeNull();
  });

  it('marks one subject for every child and leaves published reports locked', () => {
    const { root, click, press, drafts } = open();
    click('By subject');
    click('Reading');
    const locked = Array.from(root.querySelectorAll('fieldset'), (f) => f.disabled);
    expect(locked).toEqual([true, false, false]);
    press(1, '7');
    press(2, '2');
    expect(drafts.count()).toBe(2);
    expect(root.querySelector('.pick[aria-current=true]')!.textContent).toContain('3/3');
  });
});
