import { openTab } from '../school-records.testing';
import { Classes } from './classes';

describe('Classes', () => {
  it('counts the learners and marks a class whose teacher is missing', () => {
    const { root } = openTab(Classes);
    expect(root.querySelector('.link')!.textContent!.trim()).toBe('2 learners');
    expect(root.querySelector('.warn')!.textContent).toBe('No teacher');
  });
});
