import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { run } from './transfer-cli';
import {
  convert,
  decode,
  prepareRollback,
  type Snapshot,
} from './transfer-core';
import { learners, classes, subjects, teachers } from './demo-data';

function fixture(): Snapshot {
  const now = '2026-01-01T01:02:03.123456+00:00';
  const row = (r: object) => ({
    ...structuredClone(r),
    createdAt: now,
    updatedAt: now,
  });
  return {
    sequence: { last_value: '14', is_called: true },
    rows: {
      LEARNER: [{ ...row(learners[0]), studentId: '00012345', id: 10 }],
      TEACHER: teachers.map(row),
      SUBJECT: subjects.map(row),
      CLASS: classes.map(row),
    },
    archived: [{ pk: 'ARCHIVED_LEARNER', sk: '001', data: {}, revision: 3 }],
  };
}

test('validate both exports and round-trip into new private files only', () => {
  const dir = mkdtempSync(join(__dirname, 'transfer-test-'));
  const from = join(dir, 'from.json'),
    to = join(dir, 'items.json'),
    back = join(dir, 'back.json');
  try {
    writeFileSync(from, JSON.stringify(fixture()), { mode: 0o600 });
    run(['validate', from]);
    run(['encode', from, to]);
    run(['validate', to]);
    run(['decode', to, back]);
    assert.throws(() => run(['decode', to, from]));
    for (const file of [from, to, back])
      assert.equal(statSync(file).mode & 0o777, 0o600);
    assert.deepEqual(JSON.parse(readFileSync(back, 'utf8')), fixture());
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('fail closed for invalid records, broken links and publication errors', () => {
  const invalid: ((s: Snapshot) => void)[] = [
    (s) => {
      s.rows.CLASS[0].teacherId = 'bad';
    },
    (s) => {
      s.rows.CLASS[0].subjectIds = ['unknown'];
    },
    (s) => {
      s.rows.LEARNER[0].classId = 'bad';
    },
    (s) => {
      s.rows.LEARNER[0].extra = 'unknown';
    },
    (s) => {
      s.rows.LEARNER[0].termResults = [
        {
          year: 2026,
          term: 4,
          status: 'published',
          subjects: [{ name: 'A', result: null, feedback: '' }],
        },
      ];
    },
    (s) => {
      s.sequence.last_value = '1';
    },
    (s) => {
      s.archived![0].sk = '00012345';
    },
    (s) => {
      s.rows.CLASS[0].createdAt = '2026-02-30T01:02:03Z';
    },
  ];
  for (const change of invalid) {
    const source = fixture();
    change(source);
    assert.throws(() => convert(source));
  }
});

test('reverse preserves tombstones, catches orphaned records and allocates new IDs above sequence gaps', () => {
  const items = convert(fixture());
  assert.throws(() => decode([...items, items[0]]));
  assert.throws(() => decode(items.filter((i) => !i.pk.startsWith('REPORT#'))));
  assert.throws(() =>
    decode([...items, { pk: 'ACCESS', sk: 'owner', data: {}, revision: 1 }])
  );
  assert.throws(() =>
    decode([
      ...items,
      { pk: 'REPORT#missing', sk: 'item', data: {}, revision: 1 },
    ])
  );
  items.push({
    pk: 'LEARNER',
    sk: 'new',
    revision: 1,
    reportOrder: [],
    data: { ...items.find((i) => i.pk === 'LEARNER')!.data, studentId: 'new' },
  });
  delete items.at(-1)!.data.id;
  const copy = decode(items);
  prepareRollback(copy);
  assert.equal(copy.rows.LEARNER[1].id, 15);
  assert.deepEqual(copy.archived, fixture().archived);
});

test('multiple classes preserve legacy teacher links without rewriting the roster', () => {
  const source = fixture();
  source.rows.CLASS[1].teacherId = source.rows.TEACHER[0].teacherId;
  assert.deepEqual(decode(convert(source)), source);
  source.rows.TEACHER[1].classId = 'missing-class';
  assert.throws(() => convert(source));
});
