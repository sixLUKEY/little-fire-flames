import * as dynamo from '../../db/dynamo';
import type { ClassResponseDto } from './dto';
import { Class } from '../../db/models/class.model';
import {
  CreateClassDto,
  DeleteClassDto,
  GetClassDto,
  UpdateClassDto,
} from './dto';
import { randomUUID } from 'node:crypto';

export const getClasses = async (
  dto: GetClassDto
): Promise<ClassResponseDto[]> => {
  const { classId } = dto;
  if (process.env.TABLE_NAME) return dynamo.list('CLASS', classId);

  if (classId) {
    const foundClass = await Class.findOne({
      where: {
        classId: classId,
      },
    });

    return foundClass ? [foundClass] : [];
  }

  // If no classId provided, return all classes
  const allClasses = await Class.findAll();
  return allClasses || [];
};

export const createClass = async (
  dto: CreateClassDto
): Promise<ClassResponseDto> => {
  const { name, teacherId, subjectIds } = dto;

  const row = {
    classId: randomUUID(),
    name,
    teacherId,
    subjectIds: Array.isArray(subjectIds) ? subjectIds : [],
  };
  if (process.env.TABLE_NAME) return dynamo.create('CLASS', row);
  return Class.create(row);
};

export const updateClass = async (
  classId: string,
  dto: UpdateClassDto
): Promise<ClassResponseDto> => {
  const apply = (row: ClassResponseDto) => {
    if (dto.name !== undefined) {
      row.name = dto.name;
    }
    if (dto.teacherId !== undefined) {
      row.teacherId = dto.teacherId;
    }
    if (dto.subjectIds !== undefined) {
      row.subjectIds = Array.isArray(dto.subjectIds) ? dto.subjectIds : [];
    }
  };
  if (process.env.TABLE_NAME) return dynamo.update('CLASS', classId, apply);

  const classToUpdate = await Class.findOne({
    where: {
      classId: classId,
    },
  });

  if (!classToUpdate) {
    throw new Error('Class not found');
  }

  apply(classToUpdate);
  await classToUpdate.save();
  return classToUpdate;
};

export const deleteClass = async (dto: DeleteClassDto): Promise<void> => {
  const { classId } = dto;
  if (process.env.TABLE_NAME) return dynamo.remove('CLASS', classId);

  await Class.destroy({
    where: {
      classId,
    },
  });
};
