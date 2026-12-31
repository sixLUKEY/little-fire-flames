import { TestBed } from '@angular/core/testing';
import { HttpTestingController } from '@angular/common/http/testing';
import { AuthService } from '../auth/auth.service';
import { ReportDrafts } from './results/report-drafts';
import { SchoolRecords } from './school-records';

/** A small invented school, signed in as the principal. */
export function openSchool() {
  const principal = { provide: AuthService, useValue: { hasRole: () => true } };
  TestBed.configureTestingModule({ providers: [SchoolRecords, ReportDrafts, principal] });
  const records = TestBed.inject(SchoolRecords);
  const http = TestBed.inject(HttpTestingController);
  records.term.set(2);
  records.year.set(2026);
  const answer = (name: string, data: object[]) =>
    http.expectOne((req) => req.url.endsWith('/v1/' + name)).flush({ data });
  const report = (term: number, status: string, result: number | null) => ({
    term,
    year: 2026,
    status,
    subjects: [{ name: 'Reading', result, feedback: '' }],
  });
  answer('classes', [
    { classId: 'b', name: 'Embers', teacherId: 'gone', subjectIds: ['1', '2'] },
    { classId: 'a', name: 'Sparks', teacherId: 't1', subjectIds: ['1'] },
  ]);
  answer('learners', [
    { name: 'Jo', studentId: '11', classId: 'a', termResults: [report(1, 'published', 3)] },
    { name: 'Alex', studentId: '12', classId: 'a', termResults: [report(2, 'published', 6)] },
    { name: 'Sam', studentId: '13', classId: 'b', termResults: [report(2, 'draft', null)] },
    { name: 'Lee', studentId: '14', classId: 'x', termResults: [] },
  ]);
  answer('subjects', [
    { name: 'Reading', subjectId: '1', description: 'Books' },
    { name: 'Music', subjectId: '2', description: 'Songs' },
    { name: 'Swimming', subjectId: '3', description: 'Water' },
  ]);
  answer('teachers', [
    { name: 'Mia', teacherId: 't1', description: '' },
    { name: 'Noor', teacherId: 't2', description: '' },
  ]);
  return { records, http, drafts: TestBed.inject(ReportDrafts) };
}

/** Opens one tab and reads its group headings. */
export function openTab(page: Parameters<typeof TestBed.createComponent>[0]) {
  openSchool();
  const fixture = TestBed.createComponent(page);
  fixture.detectChanges();
  const root: HTMLElement = fixture.nativeElement;
  const groups = Array.from(root.querySelectorAll('.group'), (g) =>
    g.textContent!.trim().replace(/\s+/g, ' '),
  );
  return { root, groups };
}
