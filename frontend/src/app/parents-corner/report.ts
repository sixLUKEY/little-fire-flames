import { getTermLabel } from '../learner-centre/results/term-periods';
import type { LearnerResponseDto, TermResultEntry } from '@api/types';

export const HIGHEST_SCORE = 7;

export interface ReportSubject {
  name: string;
  score: number | null;
  /** The score in the report before this one. */
  before: number | null;
  comment: string;
}

/** One published term as a parent reads it, the same on the screen and in the PDF. */
export interface Report {
  child: string;
  studentId: string;
  title: string;
  dates: string;
  fileName: string;
  subjects: ReportSubject[];
  /** Such as "Term 3", when at least one subject also had a score then. */
  earlier: string | null;
  /** The average of the subjects with a score, or null without any. */
  average: string | null;
  averageOf: string;
}

/** Published terms, oldest first. Drafts never reach a parent’s screen. */
export function publishedTerms(learner: LearnerResponseDto | null): TermResultEntry[] {
  return (learner?.termResults ?? [])
    .filter((entry) => entry.status === 'published')
    .sort((a, b) => a.year - b.year || a.term - b.term);
}

/** Names the year only when the reports are from more than one. */
export function termName(entry: TermResultEntry, terms: TermResultEntry[]): string {
  const years = new Set(terms.map((t) => Number(t.year)));
  return `Term ${entry.term}${years.size > 1 ? ' ' + entry.year : ''}`;
}

export function buildReport(learner: LearnerResponseDto, entry: TermResultEntry): Report {
  const terms = publishedTerms(learner);
  const last = terms[terms.indexOf(entry) - 1];
  const subjects = (entry.subjects ?? []).map((subject) => ({
    name: subject.name,
    score: subject.result ?? null,
    before: last?.subjects?.find((s) => s.name === subject.name)?.result ?? null,
    comment: subject.feedback?.trim() ?? '',
  }));
  const scores = subjects.flatMap((s) => s.score ?? []);
  const compared = subjects.some((s) => s.score !== null && s.before !== null);

  return {
    child: learner.name,
    studentId: learner.studentId,
    title: `Term ${entry.term} report`,
    dates: getTermLabel(entry.term, entry.year),
    fileName: `report-${learner.studentId}-term${entry.term}-${entry.year}.pdf`,
    subjects,
    earlier: compared ? termName(last, terms) : null,
    average: scores.length
      ? (scores.reduce((sum, score) => sum + score, 0) / scores.length).toFixed(1)
      : null,
    averageOf:
      scores.length === 1
        ? 'Of the one subject with a score'
        : `Of the ${scores.length} subjects with a score`,
  };
}
