import { RevisionConflict } from '../../db/dynamo';
import { HttpRawResponse, V1RequestOptions } from '../../types';
import {
  CreateLearnerDto,
  DeleteLearnerDto,
  GetLearnerDto,
  UpdateLearnerDto,
  LearnerResponseDto,
  LearnerListResponseDto,
  ReportListResponseDto,
} from './dto';
import {
  createLearner,
  deleteLearner,
  getLearners,
  updateLearner,
} from './repository';

export const handleV1Learners = async (
  options: V1RequestOptions
): Promise<HttpRawResponse<LearnerListResponseDto>> => {
  const getDto: GetLearnerDto = {
    studentId: options.params.id,
  };

  const learners = await getLearners(getDto);

  const response: LearnerListResponseDto = {
    data: learners.map((learner) => ({
      name: learner.name,
      studentId: learner.studentId,
      revision: learner.revision,
      classId: learner.classId,
      results: learner.results || [],
      termResults: learner.termResults ?? [],
    })),
  };

  return {
    statusCode: 200,
    body: response,
  };
};

/** For parents, who have no account: the code opens one child's published reports, nothing else. */
export const handleV1Reports = async (
  options: V1RequestOptions
): Promise<HttpRawResponse<ReportListResponseDto>> => {
  const code = options.params.id ?? '';
  const learners = /^\d{8}$/.test(code)
    ? await getLearners({ studentId: code })
    : [];
  return {
    statusCode: 200,
    body: {
      data: learners.map(({ name, studentId, termResults }) => ({
        name,
        studentId,
        termResults: (termResults ?? []).filter(
          (entry) => entry.status === 'published'
        ),
      })),
    },
  };
};

export const handleV1LearnerCreate = async (
  options: V1RequestOptions<CreateLearnerDto>
): Promise<HttpRawResponse> => {
  try {
    if (!options.body) {
      return {
        statusCode: 400,
        body: {
          message: 'Request body is required',
        },
      };
    }

    const createDto: CreateLearnerDto = {
      name: options.body.name,
      classId: options.body.classId,
      studentId: options.body.studentId,
    };

    await createLearner(createDto);

    return {
      statusCode: 201,
      body: {
        message: 'Learner created successfully',
      },
    };
  } catch (e: any) {
    return {
      statusCode: 400,
      body: {
        message: e?.message || 'Failed to create learner',
      },
    };
  }
};

export const handleV1LearnerUpdate = async (
  options: V1RequestOptions<UpdateLearnerDto>
): Promise<HttpRawResponse> => {
  try {
    const studentId = options.params.id;

    if (!studentId) {
      return {
        statusCode: 400,
        body: {
          message: 'Student ID is required',
        },
      };
    }

    if (!options.body) {
      return {
        statusCode: 400,
        body: {
          message: 'Request body is required',
        },
      };
    }

    const updateDto: UpdateLearnerDto = {
      revision: options.body.revision,
      name: options.body.name,
      classId: options.body.classId,
      results: options.body.results,
      termResults: options.body.termResults,
    };

    const updated = await updateLearner(studentId, updateDto);

    return {
      statusCode: 200,
      body: {
        message: 'Learner updated successfully',
        revision: updated.revision,
      },
    };
  } catch (e: any) {
    return {
      statusCode: e instanceof RevisionConflict ? 409 : 400,
      body: {
        message: e?.message || 'Failed to update learner',
      },
    };
  }
};

export const handleV1LearnerDelete = async (
  options: V1RequestOptions<DeleteLearnerDto>
): Promise<HttpRawResponse> => {
  try {
    const deleteDto: DeleteLearnerDto = {
      studentId: options.params.id || options.body?.studentId || '',
    };

    if (!deleteDto.studentId) {
      return {
        statusCode: 400,
        body: {
          message: 'Student ID is required',
        },
      };
    }

    await deleteLearner(deleteDto);

    return {
      statusCode: 200,
      body: {
        message: 'Learner deleted successfully',
      },
    };
  } catch (e: any) {
    return {
      statusCode: 400,
      body: {
        message: e?.message || 'Failed to delete learner',
      },
    };
  }
};
