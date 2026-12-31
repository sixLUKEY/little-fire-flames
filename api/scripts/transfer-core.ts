import assert from 'node:assert/strict';
import { isDeepStrictEqual } from 'node:util';
export type { SchoolItem } from '../src/db/dynamo-format';
import {
  encodeEntity,
  decodeEntity,
  type EntityKind,
  type SchoolItem,
} from '../src/db/dynamo-format';

export const entities = [
  ['CLASS', 'classes', 'classId'],
  ['TEACHER', 'teachers', 'teacherId'],
  ['SUBJECT', 'subjects', 'subjectId'],
  ['LEARNER', 'learners', 'studentId'],
] as const;
export type Row = Record<string, unknown>;
export type Sequence = { last_value: string; is_called: boolean };
export type Snapshot = {
  rows: Record<EntityKind, Row[]>;
  sequence: Sequence;
  archived?: SchoolItem[];
};

function keys(value: unknown, expected: string[]): asserts value is Row {
  assert(value && typeof value === 'object' && !Array.isArray(value));
  assert(isDeepStrictEqual(Object.keys(value).sort(), expected.sort()));
}

function text(value: unknown): asserts value is string {
  assert(typeof value === 'string' && value.trim() && !value.includes('\0'));
}

function unique(ids: unknown[]) {
  ids.forEach(text);
  assert(new Set(ids).size === ids.length);
}

function marks(value: unknown, published = false) {
  assert(Array.isArray(value) && (!published || value.length > 0));
  for (const score of value) {
    keys(score, ['name', 'result', 'feedback']);
    const n = score.result;
    assert(
      (n === null && !published) ||
        (typeof n === 'number' && Number.isInteger(n) && n >= 0 && n <= 7)
    );
    assert(typeof score.feedback === 'string');
  }
  unique(value.map((mark) => mark.name));
}

const fields = {
  LEARNER: ['id', 'classId', 'results', 'termResults'],
  CLASS: ['teacherId', 'subjectIds'],
  SUBJECT: ['description'],
  TEACHER: ['description', 'classId'],
};

function validate(source: Snapshot, allowNew = false) {
  const { rows, sequence, archived } = source;
  keys(
    source,
    archived === undefined
      ? ['rows', 'sequence']
      : ['rows', 'sequence', 'archived']
  );
  keys(
    rows,
    entities.map(([k]) => k)
  );
  keys(sequence, ['last_value', 'is_called']);
  assert(
    typeof sequence.is_called === 'boolean' &&
      typeof sequence.last_value === 'string' &&
      /^[1-9]\d*$/.test(sequence.last_value)
  );
  const next = Number(sequence.last_value) + Number(sequence.is_called);
  assert(next <= 2147483647);
  const ids = new Set<number>();
  for (const [kind, , key] of entities) {
    assert(Array.isArray(rows[kind]));
    unique(rows[kind].map((row) => row[key]));
    for (const row of rows[kind]) {
      const extras = fields[kind].filter(
        (field) => !(allowNew && field === 'id' && row.id === undefined)
      );
      keys(row, [key, 'name', 'createdAt', 'updatedAt', ...extras]);
      text(row.name);
      for (const stamp of [row.createdAt, row.updatedAt]) {
        text(stamp);
        assert(
          /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,6})?(Z|\+00:00)$/.test(
            stamp
          )
        );
        assert(
          new Date(stamp).toISOString().slice(0, 19) === stamp.slice(0, 19)
        );
      }
      if ('description' in row) assert(typeof row.description === 'string');
    }
  }
  const classes = new Map(rows.CLASS.map((c) => [c.classId, c]));
  const teachers = new Map(rows.TEACHER.map((t) => [t.teacherId, t]));
  const subjects = new Set(rows.SUBJECT.map((s) => s.subjectId));
  unique(rows.CLASS.map((c) => c.name));
  for (const c of rows.CLASS) {
    // The roster and API use Class.teacherId. A teacher may have many
    // classes. Preserve the legacy Teacher.classId without granting access.
    assert(teachers.has(c.teacherId));
    if (c.subjectIds !== null) {
      assert(Array.isArray(c.subjectIds));
      unique(c.subjectIds);
      assert(c.subjectIds.every((id) => subjects.has(id)));
    }
  }
  for (const t of rows.TEACHER) {
    if (t.classId !== null)
      assert(classes.has(t.classId));
  }
  for (const row of rows.LEARNER) {
    assert(classes.has(row.classId));
    if (row.id !== undefined) {
      const id = row.id;
      assert(
        typeof id === 'number' &&
          Number.isInteger(id) &&
          id > 0 &&
          id < next &&
          !ids.has(id)
      );
      ids.add(id);
    }
    if (row.results !== null) marks(row.results);
    if (row.termResults !== null) {
      assert(Array.isArray(row.termResults));
      for (const report of row.termResults) {
        keys(report, ['year', 'term', 'status', 'subjects']);
        assert(
          typeof report.year === 'number' &&
            Number.isInteger(report.year) &&
            report.year >= 1000 &&
            report.year <= 9999
        );
        assert(
          [1, 2, 3, 4].includes(Number(report.term)) &&
            typeof report.term === 'number'
        );
        assert(report.status === 'draft' || report.status === 'published');
        marks(report.subjects, report.status === 'published');
      }
    }
  }
  if (archived !== undefined) {
    assert(Array.isArray(archived) && archived.length);
    for (const marker of archived) {
      keys(marker, ['pk', 'sk', 'data', 'revision']);
      assert(marker.pk === 'ARCHIVED_LEARNER');
      keys(marker.data, []);
    }
    unique([
      ...archived.map((i) => i.sk),
      ...rows.LEARNER.map((r) => r.studentId),
    ]);
  }
}

function validateItems(items: SchoolItem[]) {
  assert(Array.isArray(items));
  unique(
    items.map((item) => {
      text(item.pk);
      text(item.sk);
      assert(Number.isSafeInteger(item.revision) && item.revision >= 1);
      assert(
        Buffer.byteLength(item.pk) <= 2048 && Buffer.byteLength(item.sk) <= 1024
      );
      assert(Buffer.byteLength(JSON.stringify(item)) <= 400 * 1024);
      return JSON.stringify([item.pk, item.sk]);
    })
  );
}

export function convert(source: Snapshot): SchoolItem[] {
  validate(source);
  return encodeRows(source);
}

function encodeRows(source: Snapshot) {
  const items = entities.flatMap(([kind]) =>
    source.rows[kind].flatMap((row) => encodeEntity(kind, structuredClone(row)))
  );
  items.push({
    pk: 'MIGRATION',
    sk: 'learnerSequence',
    data: source.sequence,
    revision: 1,
  });
  if (source.archived) items.push(...source.archived);
  validateItems(items);
  return items;
}

export function decode(items: SchoolItem[]): Snapshot {
  const rows = {} as Snapshot['rows'];
  validateItems(items);
  const archived = items.filter((i) => i.pk === 'ARCHIVED_LEARNER');
  let consumed = 1 + archived.length; // Migration metadata
  for (const [kind] of entities) {
    rows[kind] = items
      .filter((i) => i.pk === kind)
      .sort((a, b) => Buffer.compare(Buffer.from(a.sk), Buffer.from(b.sk)))
      .map((main) => {
        const reports =
          kind === 'LEARNER'
            ? items.filter((i) => i.pk === 'REPORT#' + main.sk)
            : [];
        const reservation =
          kind === 'CLASS'
            ? items.filter(
                (i) => i.pk === 'CLASS_NAME' && i.sk === main.data.name
              )
            : [];
        consumed += 1 + reports.length + reservation.length;
        return decodeEntity([main, ...reports, ...reservation]);
      });
  }
  assert.equal(consumed, items.length, 'Unexpected or orphaned items');
  const sequence = items.find(
    (i) => i.pk === 'MIGRATION' && i.sk === 'learnerSequence'
  )?.data;
  assert.ok(
    sequence &&
      typeof sequence.last_value === 'string' &&
      typeof sequence.is_called === 'boolean'
  );
  const result: Snapshot = {
    rows,
    ...(archived.length ? { archived } : {}),
    sequence: {
      last_value: sequence.last_value,
      is_called: sequence.is_called,
    },
  };
  validate(result, true);
  // Reject hidden fields or lossy mappings. Revisions are optimistic-lock
  // counters on DynamoDB only and intentionally restart on fresh imports.
  const originals = new Map(
    items.map((i) => [JSON.stringify([i.pk, i.sk]), i])
  );
  for (const expected of encodeRows(result)) {
    const actual = originals.get(JSON.stringify([expected.pk, expected.sk]));
    assert(
      actual &&
        isDeepStrictEqual(actual, { ...expected, revision: actual.revision })
    );
    if (actual.pk.startsWith('REPORT#')) {
      const learner = originals.get(
        JSON.stringify(['LEARNER', actual.pk.slice(7)])
      );
      assert(learner && actual.revision <= learner.revision);
    }
  }
  return result;
}

// DynamoDB uses string IDs only. Allocate missing PostgreSQL surrogate IDs
// strictly above the captured sequence and any retained learner IDs.
export function prepareRollback(copy: Snapshot) {
  let last = Math.max(
    Number(copy.sequence.last_value),
    ...copy.rows.LEARNER.map((row) => Number(row.id ?? 0))
  );
  for (const row of copy.rows.LEARNER) {
    if (row.id === undefined) {
      row.id = ++last;
      copy.sequence = { last_value: String(last), is_called: true };
    }
  }
  for (const rows of Object.values(copy.rows)) {
    for (const row of rows) {
      for (const key of ['createdAt', 'updatedAt']) {
        // Match PostgreSQL's UTC JSON representation without losing microseconds.
        if (typeof row[key] === 'string')
          row[key] = row[key]
            .replace(/(\.\d+?)0+Z$/, '$1Z')
            .replace(/\.0Z$/, 'Z')
            .replace(/Z$/, '+00:00');
      }
    }
  }
  validate(copy);
}
