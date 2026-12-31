import { TestBed } from '@angular/core/testing';

import { Navbar } from './navbar';

describe('Navbar', () => {
  const tops: Record<string, number> = {};

  beforeEach(() => {
    // The test page has no height of its own.
    vi.spyOn(document.documentElement, 'scrollHeight', 'get').mockReturnValue(5000);
    for (const id of ['classes', 'contact']) {
      const section = document.createElement('section');
      section.id = id;
      section.getBoundingClientRect = () => ({ top: tops[id] }) as DOMRect;
      document.body.append(section);
    }
  });
  afterEach(() => {
    vi.restoreAllMocks();
    document.querySelectorAll('body > section').forEach((s) => s.remove());
  });

  it('underlines the section on screen, down the page and back up', async () => {
    const fixture = TestBed.createComponent(Navbar);
    const scrollTo = async (classes: number, contact: number) => {
      Object.assign(tops, { classes, contact });
      window.dispatchEvent(new Event('scroll'));
      await fixture.whenStable();
      const active = (fixture.nativeElement as HTMLElement).querySelectorAll('.active');
      return Array.from(active, (a) => a.textContent?.trim());
    };

    expect(await scrollTo(2000, 4000)).toEqual(['Home']);
    expect(await scrollTo(100, 2100)).toEqual(['Our classes']);
    expect(await scrollTo(-1900, 100)).toEqual(['Contact']);
    expect(await scrollTo(100, 2100)).toEqual(['Our classes']);
    expect(await scrollTo(2000, 4000)).toEqual(['Home']);
  });
});
