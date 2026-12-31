import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { openSchool } from './school-records.testing';

describe('SchoolRecords', () => {
  it('lets every tab follow the chosen class, and ignores a class that does not exist', async () => {
    const { records } = openSchool();
    const names = (list: { name: string }[]) => list.map((item) => item.name);
    const router = TestBed.inject(Router);
    expect(names(records.classes())).toEqual(['Sparks', 'Embers']);
    expect(records.shownLearners()).toHaveLength(4);
    // Lee's class was deleted, so there is no report to write.
    expect(names(records.reportLearners())).toEqual(['Alex', 'Jo', 'Sam']);

    records.choose('a');
    await vi.waitFor(() => expect(records.chosen()?.name).toBe('Sparks'));
    expect(router.url).toBe('/?class=a');
    expect(names(records.shownLearners())).toEqual(['Alex', 'Jo']);
    expect(names(records.shownSubjects())).toEqual(['Reading']);
    expect(names(records.shownTeachers())).toEqual(['Mia']);

    await router.navigateByUrl('/?class=gone');
    expect(records.chosen()).toBeNull();
    expect(records.shownLearners()).toHaveLength(4);
  });
});
