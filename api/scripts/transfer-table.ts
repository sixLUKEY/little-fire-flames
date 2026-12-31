import assert from 'node:assert/strict';
import {
  DynamoDBDocumentClient,
  PutCommand,
  ScanCommand,
} from '@aws-sdk/lib-dynamodb';
import { decode, type SchoolItem } from './transfer-core';

// Offline rehearsal and operator tools share this path. No implicit destination.
export async function readBack(
  client: DynamoDBDocumentClient,
  TableName: string
) {
  const items: SchoolItem[] = [];
  let cursor: Record<string, unknown> | undefined;
  do {
    const page = await client.send(
      new ScanCommand({
        TableName,
        ExclusiveStartKey: cursor,
        ConsistentRead: true,
        Limit: 10,
      })
    );
    items.push(...(page.Items as SchoolItem[]));
    cursor = page.LastEvaluatedKey;
  } while (cursor);
  return items;
}

export async function loadEmpty(
  client: DynamoDBDocumentClient,
  TableName: string,
  items: SchoolItem[]
) {
  decode(items);
  if ((await readBack(client, TableName)).length)
    throw new Error('Target must be empty');
  for (const Item of items) {
    await client.send(
      new PutCommand({
        TableName,
        Item,
        ConditionExpression: 'attribute_not_exists(pk)',
      })
    );
  }
  const received = await readBack(client, TableName);
  const ordered = (rows: SchoolItem[]) =>
    [...rows].sort(
      (a, b) => a.pk.localeCompare(b.pk) || a.sk.localeCompare(b.sk)
    );
  assert.deepEqual(ordered(received), ordered(items));
  return decode(received);
}
