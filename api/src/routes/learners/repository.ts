import * as dynamo from '../../db/dynamo';
import type { LearnerResponseDto } from './dto';
import { Learner } from '../../db/models/learner.model';
import {
  CreateLearnerDto,
  DeleteLearnerDto,
  GetLearnerDto,
  TermResultEntry,
  UpdateLearnerDto,
} from './dto';

export const getLearners = async (
  dto: GetLearnerDto
): Promise<LearnerResponseDto[]> => {
  const { studentId } = dto;
  if (process.env.TABLE_NAME) return dynamo.list('LEARNER', studentId);

  // If studentId is provided, find one learner by studentId
  if (studentId) {
    const foundLearner = await Learner.findOne({
      where: {
        studentId: studentId,
      },
    });

    return foundLearner ? [foundLearner] : [];
  }

  // If no studentId, return all learners
  const allLearners = await Learner.findAll();
  return allLearners || [];
};

export const createLearner = async (
  dto: CreateLearnerDto
): Promise<LearnerResponseDto> => {
  const { name, classId, studentId } = dto;

  const row = {
    studentId: studentId,
    name: name,
    classId: classId,
    results: [],
    termResults: [],
  };
  if (process.env.TABLE_NAME) return dynamo.create('LEARNER', row);
  return Learner.create(row);
};

export const updateLearner = async (
  studentId: string,
  dto: UpdateLearnerDto
): Promise<LearnerResponseDto> => {
  const apply = (row: LearnerResponseDto) => {
    if (dto.name !== undefined) {
      row.name = dto.name;
    }
    if (dto.classId !== undefined) {
      row.classId = dto.classId;
    }
    if (dto.results !== undefined) {
      row.results = dto.results;
    }
    if (dto.termResults !== undefined) {
      if (
        dto.termResults.some(
          (entry) =>
            entry.status === 'published' &&
            entry.subjects.some((subject) => subject.result == null)
        )
      ) {
        throw new Error('Score every subject before publishing');
      }
      row.termResults = mergeTermResults(
        row.termResults ?? [],
        dto.termResults
      );
    }
  };
  if (process.env.TABLE_NAME)
    return dynamo.update('LEARNER', studentId, apply, dto.revision);

  const learnerToUpdate = await Learner.findOne({
    where: {
      studentId: studentId,
    },
  });

  if (!learnerToUpdate) {
    throw new Error('Learner not found');
  }

  apply(learnerToUpdate);
  await learnerToUpdate.save();
  return learnerToUpdate;
};

export const deleteLearner = async (dto: DeleteLearnerDto): Promise<void> => {
  const { studentId } = dto;
  if (process.env.TABLE_NAME) return dynamo.remove('LEARNER', studentId);

  await Learner.destroy({
    where: {
      studentId: studentId,
    },
  });
};

/** Merge incoming term results: update only draft or add new; never overwrite published. */
function mergeTermResults(
  existing: TermResultEntry[],
  incoming: TermResultEntry[]
): TermResultEntry[] {
  const byKey = (t: TermResultEntry) => `${t.year}-${t.term}`;
  const existingMap = new Map(existing.map((e) => [byKey(e), e]));
  for (const entry of incoming) {
    const key = byKey(entry);
    const current = existingMap.get(key);
    if (current?.status === 'published') {
      continue;
    }
    existingMap.set(key, entry);
  }
  return Array.from(existingMap.values()).sort(
    (a, b) => a.year - b.year || a.term - b.term
  );
}
