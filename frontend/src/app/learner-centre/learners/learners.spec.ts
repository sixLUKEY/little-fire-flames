import { openTab } from '../school-records.testing';
import { Learners } from './learners';

describe('Learners', () => {
  it('groups by class and lists children without one last', () => {
    const { root, groups } = openTab(Learners);
    expect(groups).toEqual(['Sparks 2', 'Embers 1', 'No class 1']);
    expect(root.querySelector('[aria-label="Report of Jo"]')).not.toBeNull();
    expect(root.querySelector('[aria-label="Report of Lee"]')).toBeNull();
  });
});
