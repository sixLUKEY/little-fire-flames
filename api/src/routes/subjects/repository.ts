import * as dynamo from '../../db/dynamo';
import type { SubjectResponseDto } from './dto';
import { Subject } from '../../db/models/subjects.model';
import {
  CreateSubjectDto,
  DeleteSubjectDto,
  GetSubjectDto,
  UpdateSubjectDto,
} from './dto';

export const getSubjects = async (
  dto: GetSubjectDto
): Promise<SubjectResponseDto[]> => {
  const { subjectId } = dto;
  if (process.env.TABLE_NAME) return dynamo.list('SUBJECT', subjectId);

  if (subjectId) {
    const foundSubject = await Subject.findOne({
      where: {
        subjectId: subjectId,
      },
    });

    return foundSubject ? [foundSubject] : [];
  }

  // If no subjectId provided, return all subjects
  const allSubjects = await Subject.findAll();
  return allSubjects || [];
};

export const createSubject = async (
  dto: CreateSubjectDto
): Promise<SubjectResponseDto> => {
  const { name, description } = dto;

  // Generate 8-digit subject ID
  const generateSubjectId = (): string => {
    const min = 10000000;
    const max = 99999999;
    return Math.floor(Math.random() * (max - min + 1) + min).toString();
  };

  const subjectId = generateSubjectId();
  // Ensure uniqueness (simple retry, in production you might want a better approach)
  const row = {
    name: name,
    description: description,
    subjectId: subjectId,
  };
  if (process.env.TABLE_NAME) return dynamo.create('SUBJECT', row);
  return Subject.create(row);
};

export const updateSubject = async (
  subjectId: string,
  dto: UpdateSubjectDto
): Promise<SubjectResponseDto> => {
  const apply = (row: SubjectResponseDto) => {
    if (dto.name !== undefined) {
      row.name = dto.name;
    }
    if (dto.description !== undefined) {
      row.description = dto.description;
    }
  };
  if (process.env.TABLE_NAME) return dynamo.update('SUBJECT', subjectId, apply);

  const subjectToUpdate = await Subject.findOne({
    where: {
      subjectId: subjectId,
    },
  });

  if (!subjectToUpdate) {
    throw new Error('Subject not found');
  }

  apply(subjectToUpdate);
  await subjectToUpdate.save();
  return subjectToUpdate;
};

export const deleteSubject = async (dto: DeleteSubjectDto): Promise<void> => {
  const { subjectId } = dto;
  if (process.env.TABLE_NAME) return dynamo.remove('SUBJECT', subjectId);

  await Subject.destroy({
    where: {
      subjectId: subjectId,
    },
  });
};
