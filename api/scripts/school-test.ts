import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import type { APIGatewayProxyEvent } from 'aws-lambda';
import {
  CreateTableCommand,
  DeleteTableCommand,
  DynamoDBClient,
} from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, PutCommand } from '@aws-sdk/lib-dynamodb';
import { localOptions, create } from '../src/db/dynamo';
const { handler }: typeof import('../src/school') = process.argv.includes(
  '--packaged'
)
  ? require('../../.aws-sam/build/School/dist/school.js')
  : require('../src/school');

async function exercise() {
  const suffix = randomUUID();
  const table = 'records-' + suffix,
    grants = 'access-' + suffix;
  const endpoint = 'http://127.0.0.1:58100';
  const db = DynamoDBDocumentClient.from(
    new DynamoDBClient(localOptions(endpoint))
  );
  Object.assign(process.env, {
    DYNAMODB_LOCAL_URL: endpoint,
    TABLE_NAME: table,
    GRANTS_TABLE: grants,
    USER_POOL_CLIENT: 'demo',
    WRITES_ENABLED: 'false',
  });
  const created: string[] = [];
  try {
    for (const [TableName, fields] of [
      [table, ['pk', 'sk']],
      [grants, ['sub']],
    ] as const) {
      await db.send(
        new CreateTableCommand({
          TableName,
          BillingMode: 'PAY_PER_REQUEST',
          AttributeDefinitions: fields.map((AttributeName) => ({
            AttributeName,
            AttributeType: 'S',
          })),
          KeySchema: fields.map((AttributeName, i) => ({
            AttributeName,
            KeyType: i ? 'RANGE' : 'HASH',
          })),
        })
      );
      created.push(TableName);
    }
    for (const Item of [
      { sub: 'head', role: 'principal' },
      { sub: 'staff', role: 'teacher', teacherId: 't' },
      { sub: 'guardian', role: 'parent', studentIds: ['10000001'] },
      { sub: 'former', role: 'principal', disabled: true },
    ])
      await db.send(
        new PutCommand({
          TableName: grants,
          Item: { disabled: false, ...Item },
        })
      );
    await create('SUBJECT', {
      subjectId: 's',
      name: 'Reading',
      description: '',
    });
    for (const id of ['001', '002']) {
      await create('CLASS', {
        classId: id,
        name: 'Class ' + id,
        teacherId: id === '001' ? 't' : 'other',
        subjectIds: ['s'],
      });
      await create('LEARNER', {
        studentId: '10000' + id,
        name: 'Learner ' + id,
        classId: id,
        results: [],
        termResults: [],
      });
    }
    async function call(
      sub: string,
      path: string,
      code: number,
      body?: object,
      aud = 'demo'
    ) {
      const r = await handler({
        path: '/v1/' + path,
        httpMethod: body ? 'PUT' : 'GET',
        body: JSON.stringify(body),
        requestContext: {
          authorizer: { claims: { sub, aud, token_use: 'id' } },
        },
      } as unknown as APIGatewayProxyEvent);
      assert.equal(r.statusCode, code, sub + ' ' + path + ' ' + r.body);
      return JSON.parse(r.body);
    }
    for (const id of ['', 'unassigned', 'former'])
      await call(id, 'session', 403);
    await call('head', 'session', 403, undefined, 'other-client');
    assert.equal((await call('staff', 'session', 200)).userId, 't');
    assert.equal((await call('head', 'learners', 200)).data.length, 2);
    assert.equal((await call('staff', 'learners', 200)).data.length, 1);
    assert.equal((await call('staff', 'classes', 200)).data.length, 1);
    await call('staff', 'teachers', 403);
    await call('guardian', 'session', 403);
    // Parents send no sign-in at all, only the code.
    async function parent(path: string, httpMethod = 'GET') {
      const r = await handler({
        path: '/v1/' + path,
        httpMethod,
        body: null,
        requestContext: {},
      } as unknown as APIGatewayProxyEvent);
      return { code: r.statusCode, body: JSON.parse(r.body) };
    }
    for (const path of [
      'learners',
      'learners/10000001',
      'classes',
      'session',
      'reports',
      'reports/',
      'reports/10000001/more',
    ])
      assert.ok((await parent(path)).code >= 400, path);
    for (const method of ['PUT', 'POST', 'DELETE'])
      assert.equal((await parent('reports/10000001', method)).code, 403);
    for (const code of ['99999999', '001', '1000000%'])
      assert.deepEqual((await parent('reports/' + code)).body, { data: [] });
    const entry = {
      year: 2026,
      term: 1,
      status: 'draft',
      subjects: [{ name: 'Reading', result: 0, feedback: 'Draft note' }],
    };
    const draft = { revision: 1, termResults: [entry] };
    await call('staff', 'learners/10000001', 503, draft);
    process.env.WRITES_ENABLED = 'true';
    await call('head', 'learners/10000001', 400, {
      revision: 1,
      classId: 'missing',
    });
    await call('guardian', 'learners/10000001', 403, draft);
    await call('staff', 'learners/10000002', 403, draft);
    await call('staff', 'learners/10000001', 403, { ...draft, classId: '002' });
    await call('staff', 'learners/10000001', 400, {
      ...draft,
      termResults: [{ ...entry, status: 'published', subjects: [] }],
    });
    assert.equal(
      (await call('staff', 'learners/10000001', 200, draft)).revision,
      2
    );
    await call('staff', 'learners/10000001', 409, draft);
    const view = (await parent('reports/10000001')).body;
    assert.deepEqual(view, {
      data: [{ name: 'Learner 001', studentId: '10000001', termResults: [] }],
    });
    assert.ok(!JSON.stringify(view).includes('Draft note'));
    const published = { ...entry, status: 'published' };
    await call('staff', 'learners/10000001', 200, {
      revision: 2,
      termResults: [published],
    });
    assert.deepEqual(
      (await parent('reports/10000001')).body.data[0].termResults,
      [published]
    );
    await call('staff', 'learners/10000001', 400, { ...draft, revision: 3 });
    console.log('School role, publication, revision and freeze checks passed.');
  } finally {
    for (const TableName of created)
      await db.send(new DeleteTableCommand({ TableName }));
    db.destroy();
  }
}
exercise().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
