// Synthetic records only. Creates and removes its own uniquely named local table.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import {
  CreateTableCommand,
  DeleteTableCommand,
  DynamoDBClient,
} from '@aws-sdk/client-dynamodb';
import { localOptions, RevisionConflict, update } from '../src/db/dynamo';
import { decodeEntity, encodeEntity } from '../src/db/dynamo-format';
import {
  createClass,
  deleteClass,
  getClasses,
  updateClass,
} from '../src/routes/class/repository';
import {
  createTeacher,
  deleteTeacher,
  getTeachers,
  updateTeacher,
} from '../src/routes/teachers/repository';
import {
  createSubject,
  deleteSubject,
  getSubjects,
  updateSubject,
} from '../src/routes/subjects/repository';
import {
  createLearner,
  deleteLearner,
  getLearners,
  updateLearner,
} from '../src/routes/learners/repository';
import { handleV1LearnerUpdate } from '../src/routes/learners/v1Handler';
import type { TermResultEntry } from '../src/routes/learners/dto';

async function exerciseSchool() {
  const { teacherId } = await createTeacher({
    name: 'Teacher',
    description: 'Test',
  });
  const { subjectId } = await createSubject({
    name: 'Subject',
    description: 'Test',
  });
  const { classId } = await createClass({
    name: 'Class',
    teacherId,
    subjectIds: [subjectId],
  });
  await assert.rejects(
    createClass({ name: 'Class', teacherId }),
    RevisionConflict
  );
  await updateClass(classId, { name: 'New' });
  await updateClass(classId, { subjectIds: [subjectId] });
  assert.equal((await getClasses({ classId }))[0].name, 'New');
  const spare = await createClass({ name: 'Class', teacherId });
  await assert.rejects(
    updateClass(spare.classId, { name: 'New' }),
    RevisionConflict
  );
  await deleteClass({ classId: spare.classId });
  await updateTeacher(teacherId, { classId });
  await updateSubject(subjectId, { name: 'New' });
  assert.equal((await getTeachers({}))[0].classId, classId);
  assert.equal((await getSubjects({ subjectId }))[0].name, 'New');

  const studentId = '00000001';
  const draft: TermResultEntry = {
    year: 2026,
    term: 2,
    status: 'draft',
    subjects: [{ name: 'New', result: null, feedback: 'Synthetic' }],
  };
  const historic = { ...draft, year: 2025 };
  const row = { studentId, termResults: [draft, historic], results: null };
  const [main, first, second] = encodeEntity('LEARNER', row);
  assert.deepEqual(decodeEntity([main, second, first]), row);
  assert.throws(() => decodeEntity([main, first]));
  assert.throws(() =>
    encodeEntity('LEARNER', { ...row, termResults: [draft, draft] })
  );
  const newStudent = { name: 'Synthetic', studentId, classId };
  await createLearner(newStudent);
  await assert.rejects(createLearner(newStudent), RevisionConflict);
  await assert.rejects(
    updateLearner(studentId, { name: 'No version' }),
    RevisionConflict
  );
  await updateLearner(studentId, { revision: 1, termResults: [draft] });
  const stale = await handleV1LearnerUpdate({
    params: { id: studentId },
    body: { revision: 1, name: 'stale' },
  });
  assert.equal(stale.statusCode, 409);
  const published = { ...draft, status: 'published' as const };
  await assert.rejects(
    updateLearner(studentId, { revision: 2, termResults: [published] }),
    /Score every subject/
  );
  published.subjects[0].result = 0;
  const race = await Promise.allSettled([
    updateLearner(studentId, { revision: 2, termResults: [published] }),
    updateLearner(studentId, { revision: 2, termResults: [published] }),
  ]);
  assert.equal(race.filter((x) => x.status === 'fulfilled').length, 1);
  const [saved] = await getLearners({ studentId });
  assert.equal(saved.revision, 3);
  assert.deepEqual(saved.termResults, [published]);
  await assert.rejects(
    update(
      'LEARNER',
      studentId,
      (row) => {
        row.termResults[0].subjects[0].result = 90;
      },
      3
    ),
    /immutable/
  );
  await updateLearner(studentId, {
    revision: 3,
    termResults: [draft, historic],
  });
  assert.deepEqual((await getLearners({}))[0].termResults, [
    historic,
    published,
  ]);
  await assert.rejects(deleteLearner({ studentId }), /published/);
  const otherId = '00000002';
  await createLearner({ ...newStudent, studentId: otherId });
  await updateLearner(otherId, { revision: 1, termResults: [draft] });
  await deleteLearner({ studentId: otherId });
  assert.deepEqual(await getLearners({ studentId: otherId }), []);
  await assert.rejects(
    createLearner({ ...newStudent, studentId: otherId }),
    RevisionConflict
  );
  await deleteClass({ classId });
  await deleteTeacher({ teacherId });
  await deleteSubject({ subjectId });
  assert.deepEqual(await getClasses({}), []);
  assert.deepEqual(await getTeachers({}), []);
  assert.deepEqual(await getSubjects({}), []);
}

async function run() {
  assert.throws(() => localOptions('http://example.com:8000'));
  const url = process.env.DYNAMODB_LOCAL_URL;
  delete process.env.DYNAMODB_LOCAL_URL;
  process.env.TABLE_NAME = 'guard-test';
  await assert.rejects(getLearners({}), /requires DynamoDB Local/);
  if (!url) throw new Error('Set DYNAMODB_LOCAL_URL to a loopback endpoint');
  process.env.DYNAMODB_LOCAL_URL = url;
  const db = new DynamoDBClient(
    localOptions(process.env.DYNAMODB_LOCAL_URL ?? '')
  );
  const TableName = 'synthetic-school-' + randomUUID();
  process.env.TABLE_NAME = TableName;
  await db.send(
    new CreateTableCommand({
      TableName,
      BillingMode: 'PAY_PER_REQUEST',
      AttributeDefinitions: [
        { AttributeName: 'pk', AttributeType: 'S' },
        { AttributeName: 'sk', AttributeType: 'S' },
      ],
      KeySchema: [
        { AttributeName: 'pk', KeyType: 'HASH' },
        { AttributeName: 'sk', KeyType: 'RANGE' },
      ],
    })
  );
  try {
    await exerciseSchool();
    console.log('Synthetic school repository and publication checks passed.');
  } finally {
    await db.send(new DeleteTableCommand({ TableName }));
    db.destroy();
  }
}
run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
