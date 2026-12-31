import { openTab } from '../school-records.testing';
import { Subjects } from './subjects';

describe('Subjects', () => {
  it('groups by how many classes use a subject', () => {
    expect(openTab(Subjects).groups).toEqual(['Every class 1', 'Some classes 1', 'Not used yet 1']);
  });
});
