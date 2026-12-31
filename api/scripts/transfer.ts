import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { readBack, loadEmpty } from './transfer-table';
// Local rehearsal only. No input files, ambient DB credentials or live table names.
// Run from api/ with node_modules/.bin/tsx scripts/transfer.ts after starting compose.rehearsal.yml.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { Sequelize, QueryTypes, Transaction } from 'sequelize';
import {
  CreateTableCommand,
  DeleteTableCommand,
  DynamoDBClient,
} from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, PutCommand } from '@aws-sdk/lib-dynamodb';
import { initLearnerModel, Learner } from '../src/db/models/learner.model';
import { initClassModel, Class } from '../src/db/models/class.model';
import { initSubjectModel, Subject } from '../src/db/models/subjects.model';
import { initTeacherModel, Teacher } from '../src/db/models/teachers.model';
import { create, update } from '../src/db/dynamo';
import { classes, learners, subjects, teachers } from './demo-data';
import {
  entities,
  convert,
  decode,
  prepareRollback,
  type Row,
  type Snapshot,
  type Sequence,
} from './transfer-core';

// The only schema names are constants inside a transaction that never commits.
type Schema = 'transfer_source' | 'transfer_restored' | 'after_writes';
async function schemaFor(
  db: Sequelize,
  transaction: Transaction,
  schema: Schema
) {
  await db.query(`CREATE SCHEMA ${schema}`, { transaction });
  for (const model of Object.values(db.models)) {
    const options = { transaction, logging: false as const };
    await model.schema(schema).sync(options);
  }
}

async function seed(db: Sequelize, transaction: Transaction) {
  const schema = 'transfer_source';
  await Class.schema(schema).bulkCreate(classes, { transaction });
  await Teacher.schema(schema).bulkCreate(teachers, { transaction });
  await Subject.schema(schema).bulkCreate(subjects, { transaction });
  const sample = structuredClone(learners);
  sample[0].studentId = '00123456';
  sample[0].termResults.reverse();
  await Learner.schema(schema).bulkCreate(sample, { transaction });
  // Include absent values, sequence gaps and timestamp precision beyond JS Date.
  await db.query(
    `
    UPDATE transfer_source.learners SET "createdAt" = '2026-01-01 01:02:03.123456+00',
      "results" = NULL, "termResults" = NULL WHERE id = 6;
    SELECT nextval('transfer_source.learners_id_seq');
  `,
    { transaction }
  );
}

async function snapshot(
  db: Sequelize,
  transaction: Transaction,
  schema: Schema
): Promise<Snapshot> {
  const rows = {} as Snapshot['rows'];
  for (const [kind, table, key] of entities) {
    const records = await db.query<{ record: Row }>(
      `SELECT to_jsonb(t) AS record FROM ${schema}.${table} t ORDER BY "${key}" COLLATE "C"`,
      { transaction, type: QueryTypes.SELECT }
    );
    rows[kind] = records.map((r) => r.record);
  }
  const [sequence] = await db.query<Sequence>(
    `SELECT last_value::text, is_called FROM ${schema}.learners_id_seq`,
    { transaction, type: QueryTypes.SELECT }
  );
  return { rows, sequence };
}

async function restore(
  db: Sequelize,
  transaction: Transaction,
  copy: Snapshot,
  schema: Schema
) {
  await schemaFor(db, transaction, schema);
  for (const [kind, table] of entities) {
    await db.query(
      `INSERT INTO ${schema}.${table}
       SELECT * FROM jsonb_populate_recordset(NULL::${schema}.${table}, $1::jsonb)`,
      { transaction, bind: [JSON.stringify(copy.rows[kind])] }
    );
  }
  await db.query(`SELECT setval('${schema}.learners_id_seq', $1, $2)`, {
    transaction,
    bind: [copy.sequence.last_value, copy.sequence.is_called],
  });
}

async function rehearse() {
  if (
    process.env.ENV === 'production' ||
    process.env.NODE_ENV === 'production' ||
    process.env.AWS_LAMBDA_FUNCTION_NAME
  ) {
    throw new Error('Rehearsal requires local development.');
  }
  const db = new Sequelize('lff_demo', 'lff_demo', 'demo_local_only', {
    host: '127.0.0.1',
    port: 55439,
    dialect: 'postgres',
    logging: false,
  });
  initLearnerModel(db);
  initClassModel(db);
  initSubjectModel(db);
  initTeacherModel(db);
  const client = DynamoDBDocumentClient.from(
    new DynamoDBClient({
      region: 'af-south-1',
      endpoint: 'http://127.0.0.1:58100',
      credentials: { accessKeyId: 'local', secretAccessKey: 'local' },
    })
  );
  const TableName = 'rehearsal-' + randomUUID();
  let created = false;
  try {
    const transaction = await db.transaction();
    try {
      await schemaFor(db, transaction, 'transfer_source');
      await seed(db, transaction);
      const source = await snapshot(db, transaction, 'transfer_source');
      const sql = readFileSync(
        join(__dirname, 'transfer-snapshot.sql'),
        'utf8'
      ).replaceAll('public.', 'transfer_source.');
      const [exported] = await db.query<{ snapshot: Snapshot }>(sql, {
        transaction,
        type: QueryTypes.SELECT,
      });
      assert.deepEqual(exported.snapshot, source);
      const items = convert(source);
      assert.deepEqual(decode(items), source);
      const missing = items.find((item) => item.pk.startsWith('REPORT#'));
      assert.ok(missing);
      assert.throws(
        () => decode(items.filter((item) => item !== missing)),
        /Unmatched reports/
      );
      await client.send(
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
      created = true;
      const copy = await loadEmpty(client, TableName, items);
      await assert.rejects(
        loadEmpty(client, TableName, items),
        /Target must be empty/
      );
      await assert.rejects(
        client.send(
          new PutCommand({
            TableName,
            Item: items[0],
            ConditionExpression: 'attribute_not_exists(pk)',
          })
        ),
        { name: 'ConditionalCheckFailedException' }
      );
      assert.deepEqual(copy, source);
      await restore(db, transaction, copy, 'transfer_restored');
      assert.deepEqual(
        await snapshot(db, transaction, 'transfer_restored'),
        source
      );
      const [{ next }] = await db.query<{ next: string }>(
        "SELECT nextval('transfer_restored.learners_id_seq')::text AS next",
        { transaction, type: QueryTypes.SELECT }
      );
      assert.equal(
        Number(next),
        Number(source.sequence.last_value) + Number(source.sequence.is_called)
      );
      // Simulate acknowledged changes after cutover, then reverse them into a new schema.
      process.env.TABLE_NAME = TableName;
      process.env.DYNAMODB_LOCAL_URL = 'http://127.0.0.1:58100';
      await update(
        'LEARNER',
        '00123456',
        (row) => {
          const draft = row.termResults.find((term) => term.status === 'draft');
          assert.ok(draft);
          draft.subjects[0].result = null;
          draft.subjects[1].result = 0;
        },
        1
      );
      await create('LEARNER', {
        studentId: '99000001',
        name: 'Rehearsal learner',
        classId: classes[0].classId,
        results: [],
        termResults: [],
      });
      const changed = decode(await readBack(client, TableName));
      prepareRollback(changed);
      assert.equal(changed.rows.LEARNER.length, source.rows.LEARNER.length + 1);
      assert.equal(changed.sequence.last_value, next);
      await restore(db, transaction, changed, 'after_writes');
      const rolledBack = await snapshot(db, transaction, 'after_writes');
      assert.deepEqual(rolledBack, changed);
      const reports = rolledBack.rows.LEARNER[0]
        .termResults as (typeof learners)[number]['termResults'];
      assert.deepEqual(
        reports[0].subjects.slice(0, 2).map((s) => s.result),
        [null, 0]
      );
      console.log(
        'Post-write rollback preserved a draft edit and new enrolment.'
      );
      console.log(
        `Round-trip matched ${source.rows.LEARNER.length} learners and ${items.length} items. Duplicate writes rejected.`
      );
    } finally {
      await transaction.rollback();
    }
  } finally {
    try {
      if (created) await client.send(new DeleteTableCommand({ TableName }));
    } finally {
      client.destroy();
      await db.close();
    }
  }
}

rehearse().catch((error) => {
  console.error('Local rehearsal failed', error);
  process.exitCode = 1;
});
