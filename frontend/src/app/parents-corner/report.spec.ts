import type { LearnerResponseDto, TermResultEntry } from '@api/types';
import { buildReport } from './report';
import { drawReport } from './report-pdf';

const term = (
  number: number,
  results: Record<string, number | null>,
  status: TermResultEntry['status'] = 'published',
  feedback = '',
): TermResultEntry => ({
  term: number,
  year: 2026,
  status,
  subjects: Object.entries(results).map(([name, result]) => ({ name, result, feedback })),
});
const learner = (...termResults: TermResultEntry[]) =>
  ({ name: 'Jo', studentId: '11', termResults }) as LearnerResponseDto;

describe('buildReport', () => {
  it('averages only the subjects with a score, and counts 0 as a score', () => {
    const entry = term(1, { Reading: 0, Music: 5, Movement: null });
    const report = buildReport(learner(entry), entry);

    expect(report.average).toBe('2.5');
    expect(report.averageOf).toBe('Of the 2 subjects with a score');
  });

  it('gives no average without scores', () => {
    const entry = term(1, { Reading: null });
    expect(buildReport(learner(entry), entry).average).toBeNull();
  });

  it('compares with the published report before it, never with a draft', () => {
    const now = term(4, { Reading: 6, Music: 4 });
    const report = buildReport(
      learner(now, term(3, { Reading: 1 }, 'draft'), term(2, { Reading: 5 })),
      now,
    );

    expect(report.earlier).toBe('Term 2');
    expect(report.subjects.map((s) => s.before)).toEqual([5, null]);
  });

  it('names no earlier term when no subject can be compared', () => {
    const now = term(2, { Music: 4 });
    expect(buildReport(learner(term(1, { Reading: 5 }), now), now).earlier).toBeNull();
  });
});

describe('drawReport', () => {
  it('keeps a long comment whole, also over several pages', () => {
    const words = Array.from({ length: 1500 }, (_, i) => 'w' + i);
    const entry = term(1, { Reading: 3 }, 'published', words.join(' '));
    const doc = drawReport(buildReport(learner(entry), entry));

    expect(doc.getNumberOfPages()).toBeGreaterThan(1);
    const output = doc.output();
    expect(words.filter((word) => !new RegExp(word + '\\b').test(output))).toEqual([]);
  });
});
