import * as dynamo from '../../db/dynamo';
import type { TeacherResponseDto } from './dto';
import { Teacher } from '../../db/models/teachers.model';
import {
  CreateTeacherDto,
  DeleteTeacherDto,
  GetTeacherDto,
  UpdateTeacherDto,
} from './dto';

export const getTeachers = async (
  dto: GetTeacherDto
): Promise<TeacherResponseDto[]> => {
  const { teacherId } = dto;
  if (process.env.TABLE_NAME) return dynamo.list('TEACHER', teacherId);

  if (teacherId) {
    const foundTeacher = await Teacher.findOne({
      where: {
        teacherId: teacherId,
      },
    });

    return foundTeacher ? [foundTeacher] : [];
  }

  // If no teacherId provided, return all teachers
  const allTeachers = await Teacher.findAll();
  return allTeachers || [];
};

export const createTeacher = async (
  dto: CreateTeacherDto
): Promise<TeacherResponseDto> => {
  const { name, description, classId } = dto;

  // Generate 8-digit teacher ID
  const generateTeacherId = (): string => {
    const min = 10000000;
    const max = 99999999;
    return Math.floor(Math.random() * (max - min + 1) + min).toString();
  };

  const teacherId = generateTeacherId();
  const row = {
    teacherId,
    name,
    description,
    classId: classId ?? null,
  };
  if (process.env.TABLE_NAME) return dynamo.create('TEACHER', row);
  return Teacher.create(row);
};

export const updateTeacher = async (
  teacherId: string,
  dto: UpdateTeacherDto
): Promise<TeacherResponseDto> => {
  const apply = (row: TeacherResponseDto) => {
    if (dto.name !== undefined) {
      row.name = dto.name;
    }
    if (dto.description !== undefined) {
      row.description = dto.description;
    }
    if (dto.classId !== undefined) {
      row.classId = dto.classId ?? null;
    }
  };
  if (process.env.TABLE_NAME) return dynamo.update('TEACHER', teacherId, apply);

  const teacherToUpdate = await Teacher.findOne({
    where: {
      teacherId: teacherId,
    },
  });

  if (!teacherToUpdate) {
    throw new Error('Teacher not found');
  }

  apply(teacherToUpdate);
  await teacherToUpdate.save();
  return teacherToUpdate;
};

export const deleteTeacher = async (dto: DeleteTeacherDto): Promise<void> => {
  const { teacherId } = dto;
  if (process.env.TABLE_NAME) return dynamo.remove('TEACHER', teacherId);

  await Teacher.destroy({
    where: {
      teacherId: teacherId,
    },
  });
};
