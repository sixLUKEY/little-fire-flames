import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import {
  BatchGetCommand,
  DynamoDBDocumentClient,
  GetCommand,
  QueryCommand,
  TransactWriteCommand,
  type TransactWriteCommandInput,
} from '@aws-sdk/lib-dynamodb';
import { isDeepStrictEqual } from 'node:util';
import { setTimeout as delay } from 'node:timers/promises';
import {
  decodeEntity,
  encodeEntity,
  type EntityKind,
  type SchoolItem,
} from './dynamo-format';
import type { LearnerResponseDto } from '../routes/learners/dto';
import type { ClassResponseDto } from '../routes/class/dto';
import type { TeacherResponseDto } from '../routes/teachers/dto';
import type { SubjectResponseDto } from '../routes/subjects/dto';

interface Rows {
  LEARNER: LearnerResponseDto;
  CLASS: ClassResponseDto;
  TEACHER: TeacherResponseDto;
  SUBJECT: SubjectResponseDto;
}

export class RevisionConflict extends Error {
  constructor() {
    super('The record changed. Reload before saving again.');
  }
}

export function localOptions(endpoint: string) {
  if (
    !/^http:\/\/(localhost|127\.0\.0\.1):\d{1,5}$/.test(endpoint) ||
    process.env.AWS_LAMBDA_FUNCTION_NAME
  ) {
    throw new Error('DynamoDB Local requires a loopback URL outside Lambda');
  }
  return {
    endpoint,
    region: 'af-south-1',
    credentials: { accessKeyId: 'local', secretAccessKey: 'local' },
  };
}

let documentClient: DynamoDBDocumentClient | undefined;
function client() {
  if (!documentClient) {
    const endpoint = process.env.DYNAMODB_LOCAL_URL;
    if (!endpoint && !process.env.AWS_LAMBDA_FUNCTION_NAME) {
      throw new Error('Outside Lambda the repository requires DynamoDB Local');
    }
    const base = new DynamoDBClient(endpoint ? localOptions(endpoint) : {});
    documentClient = DynamoDBDocumentClient.from(base);
  }
  return documentClient;
}

function table() {
  const name = process.env.TABLE_NAME?.trim();
  if (!name) throw new Error('DynamoDB table name required');
  return name;
}

async function readMain(pk: EntityKind, sk?: string): Promise<SchoolItem[]> {
  const TableName = table();
  if (sk !== undefined) {
    const { Item } = await client().send(
      new GetCommand({ TableName, Key: { pk, sk }, ConsistentRead: true })
    );
    return Item ? [Item as SchoolItem] : [];
  }
  const rows: SchoolItem[] = [];
  let cursor: Record<string, unknown> | undefined;
  do {
    const page = await client().send(
      new QueryCommand({
        TableName,
        ConsistentRead: true,
        KeyConditionExpression: 'pk = :kind',
        ExpressionAttributeValues: { ':kind': pk },
        ExclusiveStartKey: cursor,
      })
    );
    rows.push(...((page.Items ?? []) as SchoolItem[]));
    cursor = page.LastEvaluatedKey;
  } while (cursor);
  return rows;
}

// Batch across the roster, rather than one network call for each learner.
async function readGroups(
  kind: EntityKind,
  id?: string
): Promise<SchoolItem[][]> {
  const rows = await readMain(kind, id);
  if (kind === 'CLASS') {
    // Class and unique name marker are always written together. Synthesize the
    // expected marker and condition its writes on both owner and revision.
    return rows.map((row) => encodeEntity(kind, row.data, row.revision));
  }
  const keys = rows.flatMap((row) =>
    (row.reportOrder ?? []).map((sk) => ({ pk: 'REPORT#' + row.sk, sk }))
  );
  const reports = new Map<string, SchoolItem[]>();
  const name = table();
  for (let i = 0; i < keys.length; i += 100) {
    let pending: Record<string, unknown>[] = keys.slice(i, i + 100);
    for (let attempt = 0; pending.length; attempt++) {
      if (attempt > 5) throw new Error('Could not load all reports');
      if (attempt) await delay(25 * 2 ** attempt);
      const page = await client().send(
        new BatchGetCommand({
          RequestItems: { [name]: { Keys: pending, ConsistentRead: true } },
        })
      );
      for (const item of (page.Responses?.[name] ?? []) as SchoolItem[]) {
        const group = reports.get(item.pk) ?? [];
        group.push(item);
        reports.set(item.pk, group);
      }
      pending = page.UnprocessedKeys?.[name]?.Keys ?? [];
    }
  }
  return rows.map((row) => {
    const children = reports.get('REPORT#' + row.sk) ?? [];
    if (children.some((report) => report.revision > row.revision))
      throw new RevisionConflict();
    return [row, ...children];
  });
}

function dto<K extends EntityKind>(kind: K, group: SchoolItem[]): Rows[K] {
  const row = decodeEntity(group);
  if (kind === 'LEARNER') row.revision = group[0].revision;
  return row as unknown as Rows[K];
}

export async function list<K extends EntityKind>(
  kind: K,
  id?: string
): Promise<Rows[K][]> {
  return (await readGroups(kind, id)).map((group) => dto(kind, group));
}

// The main revision serialises edits across all terms. Never rewrite an unchanged
// report. An edited draft and the new revision commit in a single transaction.
async function write(before: SchoolItem[], after: SchoolItem[]) {
  const TableName = table();
  const operations: NonNullable<TransactWriteCommandInput['TransactItems']> =
    [];
  if (after.length) {
    const { pk, data } = after[0];
    const required = ['name'];
    if (pk === 'LEARNER') required.push('classId');
    if (pk === 'CLASS') required.push('teacherId');
    if (pk === 'TEACHER' || pk === 'SUBJECT') required.push('description');
    for (const field of required) {
      if (typeof data[field] !== 'string' || data[field].length > 255) {
        throw new Error('Invalid or missing ' + field);
      }
    }
  }
  const key = (item: SchoolItem) => JSON.stringify([item.pk, item.sk]);
  const remaining = new Map(before.map((item) => [key(item), item]));
  function condition(old: SchoolItem) {
    if (old.pk === 'CLASS_NAME') {
      return {
        ConditionExpression: 'revision = :old AND #row.classId = :owner',
        ExpressionAttributeNames: { '#row': 'data' },
        ExpressionAttributeValues: {
          ':old': old.revision,
          ':owner': old.data.classId,
        },
      };
    }
    return {
      ConditionExpression: 'revision = :old',
      ExpressionAttributeValues: { ':old': old.revision },
    };
  }
  // A code that a parent already has must never open a different learner.
  if (!before.length && after[0]?.pk === 'LEARNER') {
    operations.push({
      ConditionCheck: {
        TableName,
        Key: { pk: 'ARCHIVED_LEARNER', sk: after[0].sk },
        ConditionExpression: 'attribute_not_exists(pk)',
      },
    });
  }
  if (!after.length && before[0]?.pk === 'LEARNER') {
    operations.push({
      Put: {
        TableName,
        Item: {
          pk: 'ARCHIVED_LEARNER',
          sk: before[0].sk,
          data: {},
          revision: before[0].revision + 1,
        },
        ConditionExpression: 'attribute_not_exists(pk)',
      },
    });
  }
  for (const item of after) {
    const old = remaining.get(key(item));
    remaining.delete(key(item));
    if (old && item.pk.startsWith('REPORT#')) {
      if (isDeepStrictEqual(old.data, item.data)) continue;
      if (old.data.status === 'published')
        throw new Error('Published report is immutable');
    }
    operations.push({
      Put: {
        TableName,
        Item: item,
        ...(old
          ? condition(old)
          : { ConditionExpression: 'attribute_not_exists(pk)' }),
      },
    });
  }
  for (const old of remaining.values()) {
    const { pk, sk, data } = old;
    if (pk.startsWith('REPORT#') && data.status === 'published') {
      throw new Error('Cannot remove a published report');
    }
    operations.push({
      Delete: {
        TableName,
        Key: { pk, sk },
        ...condition(old),
      },
    });
  }
  if (operations.length > 100)
    throw new Error('Too many records for an atomic edit');
  try {
    await client().send(
      new TransactWriteCommand({ TransactItems: operations })
    );
  } catch (error) {
    if (error instanceof Error && error.name === 'TransactionCanceledException')
      throw new RevisionConflict();
    throw error;
  }
}

export async function create<K extends EntityKind>(
  kind: K,
  row: Rows[K]
): Promise<Rows[K]> {
  const timestamp = new Date().toISOString();
  const items = encodeEntity(kind, {
    ...row,
    createdAt: timestamp,
    updatedAt: timestamp,
  });
  await write([], items);
  return dto(kind, items);
}

export async function update<K extends EntityKind>(
  kind: K,
  id: string,
  apply: (row: Rows[K]) => void,
  expectedRevision?: number
): Promise<Rows[K]> {
  const [before] = await readGroups(kind, id);
  if (!before) throw new Error('Record not found');
  if (kind === 'LEARNER' && expectedRevision !== before[0].revision)
    throw new RevisionConflict();
  const row = structuredClone(decodeEntity(before));
  apply(row as unknown as Rows[K]);
  row.updatedAt = new Date().toISOString();
  const after = encodeEntity(kind, row, before[0].revision + 1);
  if (after[0].sk !== id)
    throw new Error('Changing a record identifier is not allowed');
  await write(before, after);
  return dto(kind, after);
}

export async function remove(kind: EntityKind, id: string): Promise<void> {
  const [before] = await readGroups(kind, id);
  if (before) await write(before, []);
}
