import { openTab } from '../school-records.testing';
import { Teachers } from './teachers';

describe('Teachers', () => {
  it('shows the class of each teacher', () => {
    const { root } = openTab(Teachers);
    expect(Array.from(root.querySelectorAll('.place'), (p) => p.textContent!.trim())).toEqual([
      'Sparks',
      'Without a class',
    ]);
  });
});
