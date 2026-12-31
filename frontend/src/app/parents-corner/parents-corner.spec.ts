import { HttpTestingController } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { ParentsCorner } from './parents-corner';

describe('ParentsCorner', () => {
  let component: ParentsCorner;
  let fixture: ComponentFixture<ParentsCorner>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ParentsCorner],
    }).compileComponents();

    fixture = TestBed.createComponent(ParentsCorner);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('opens the newest published term and excludes drafts from the report options', () => {
    const root: HTMLElement = fixture.nativeElement;
    const id = root.querySelector('input')!;
    id.value = '12345678';
    id.dispatchEvent(new Event('input'));
    root.querySelector('form')!.dispatchEvent(new Event('submit'));
    TestBed.inject(HttpTestingController)
      .expectOne((req) => req.url.endsWith('/learners/12345678'))
      .flush({
        data: [
          {
            name: 'Jo',
            studentId: '12345678',
            termResults: [
              { year: 2026, term: 2, status: 'published', subjects: [] },
              { year: 2025, term: 4, status: 'published', subjects: [] },
              { year: 2026, term: 3, status: 'draft', subjects: [] },
            ],
          },
        ],
      });
    fixture.detectChanges();
    expect(root.querySelector('.term')?.textContent).toContain('Term 2 report');
    const terms = root.querySelectorAll<HTMLButtonElement>('[aria-pressed]');
    expect([...terms].map((t) => t.textContent?.trim())).toEqual(['Term 4 2025', 'Term 2 2026']);
    terms[0].click();
    fixture.detectChanges();
    expect(root.querySelector('.term')?.textContent).toContain('Term 4 report');
  });
});
