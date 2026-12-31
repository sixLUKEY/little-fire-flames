import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { Home } from './home';

describe('Home', () => {
  async function render(): Promise<HTMLElement> {
    await TestBed.configureTestingModule({
      imports: [Home],
      providers: [provideRouter([])],
    }).compileComponents();
    const fixture = TestBed.createComponent(Home);
    await fixture.whenStable();
    return fixture.nativeElement;
  }

  it('gives each class one block for every year, with its age and name', async () => {
    const towers = [...(await render()).querySelectorAll('.towers article')];

    expect(towers.map((tower) => tower.querySelectorAll('.block').length)).toEqual([1, 2, 3, 4]);
    expect(towers[3].querySelector('.age')?.textContent).toBe('3 – 4 years');
    expect(towers[3].querySelector('h3')?.textContent).toBe('Rising Blazes');
  });

  it('lets a parent ask for a visit and get directions', async () => {
    const links = [...(await render()).querySelectorAll<HTMLAnchorElement>('.buttons a')];

    expect(links[0].getAttribute('href')).toContain('mailto:littlefireflames@gmail.com');
    expect(links[1].getAttribute('href')).toContain('google.com/maps');
  });
});
