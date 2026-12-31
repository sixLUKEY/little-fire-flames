// Separate Lambda entry point. Never imports the development sign-in or runs SQL setup.
import type { APIGatewayProxyEvent, APIGatewayProxyResult } from 'aws-lambda';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, GetCommand } from '@aws-sdk/lib-dynamodb';
import { localOptions, list } from './db/dynamo';
import { dispatch, findRoute } from './router';
import type {
  TermResultEntry,
  LearnerResponseDto,
} from './routes/learners/dto';

type Grant =
  | { role: 'principal' }
  | { role: 'teacher'; teacherId: string }
  | { role: 'parent'; studentIds: string[] };
let access: DynamoDBDocumentClient | undefined;
async function grantFor(sub: string): Promise<Grant | undefined> {
  const endpoint = process.env.DYNAMODB_LOCAL_URL;
  access ??= DynamoDBDocumentClient.from(
    new DynamoDBClient(endpoint ? localOptions(endpoint) : {})
  );
  const { Item } = await access.send(
    new GetCommand({
      TableName: process.env.GRANTS_TABLE,
      Key: { sub },
      ConsistentRead: true,
    })
  );
  if (!Item || Item.disabled !== false) return;
  if (Item.role === 'principal') return { role: 'principal' };
  if (
    Item.role === 'teacher' &&
    typeof Item.teacherId === 'string' &&
    Item.teacherId
  )
    return { role: 'teacher', teacherId: Item.teacherId };
  if (
    Item.role === 'parent' &&
    Array.isArray(Item.studentIds) &&
    Item.studentIds.every((id: unknown) => typeof id === 'string' && id)
  )
    return { role: 'parent', studentIds: Item.studentIds };
  return;
}

function response(statusCode: number, body: unknown): APIGatewayProxyResult {
  return {
    statusCode,
    headers: {
      'Cache-Control': 'no-store',
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': process.env.SITE_ORIGIN ?? 'null',
      'Access-Control-Allow-Headers': 'Authorization,Content-Type',
      'Access-Control-Allow-Methods': 'GET,PUT,POST,DELETE,OPTIONS',
    },
    body: JSON.stringify(body),
  };
}

async function validReports(
  entries: TermResultEntry[],
  learner: LearnerResponseDto
) {
  if (!Array.isArray(entries) || !entries.length) return false;
  const [cls] = await list('CLASS', learner.classId);
  if (!cls) return false;
  const subjects = (await list('SUBJECT')).filter(
    (s) => !cls.subjectIds?.length || cls.subjectIds.includes(s.subjectId)
  );
  const names = new Set(subjects.map((s) => s.name));
  if (
    !names.size ||
    names.size !== subjects.length ||
    (cls.subjectIds?.length && names.size !== cls.subjectIds.length)
  )
    return false;
  const seen = new Set<string>();
  return entries.every((e) => {
    if (
      !e ||
      !Number.isInteger(e.year) ||
      e.year < 1900 ||
      e.year > 9999 ||
      ![1, 2, 3, 4].includes(e.term) ||
      !['draft', 'published'].includes(e.status) ||
      !Array.isArray(e.subjects)
    )
      return false;
    const key = e.year + '-' + e.term;
    if (
      seen.has(key) ||
      learner.termResults?.some(
        (t) =>
          t.year === e.year && t.term === e.term && t.status === 'published'
      )
    )
      return false;
    seen.add(key);
    const remaining = new Set(names);
    return (
      e.subjects.every(
        (s) =>
          s &&
          remaining.delete(s.name) &&
          typeof s.feedback === 'string' &&
          ((s.result === null && e.status === 'draft') ||
            (s.result !== null &&
              Number.isInteger(s.result) &&
              s.result >= 0 &&
              s.result <= 7))
      ) && !remaining.size
    );
  });
}

export async function handler(
  event: APIGatewayProxyEvent
): Promise<APIGatewayProxyResult> {
  const deny = response(403, { message: 'Access denied' });
  const invalid = response(400, { message: 'Check the submitted details' });
  const unavailable = response(503, { message: 'Service unavailable' });
  try {
    const method = event.httpMethod,
      path = event.path;
    if (method === 'OPTIONS') return response(204, null);
    if (
      !process.env.TABLE_NAME?.trim() ||
      !process.env.GRANTS_TABLE ||
      !process.env.USER_POOL_CLIENT
    )
      return unavailable;
    // API Gateway authenticates the ID token against the configured pool.
    const claims = event.requestContext?.authorizer?.claims;
    if (
      !claims?.sub ||
      claims.token_use !== 'id' ||
      claims.aud !== process.env.USER_POOL_CLIENT
    )
      return deny;
    const grant = await grantFor(claims.sub);
    if (!grant) return deny;
    if (method === 'GET' && path === '/v1/session')
      return response(200, {
        role: grant.role,
        userId: grant.role === 'teacher' ? grant.teacherId : claims.sub,
        email: claims.email,
      });
    const found = findRoute(method, path);
    if (!found || path.startsWith('/v1/auth/') || event.isBase64Encoded)
      return deny;
    const id = found.params.id;
    const learners = path.startsWith('/v1/learners');
    const classes = path.startsWith('/v1/classes');
    if (grant.role === 'parent') {
      if (
        method !== 'GET' ||
        !learners ||
        !id ||
        !grant.studentIds.includes(id)
      )
        return deny;
      const rows = await list('LEARNER', id);
      return response(200, {
        data: rows.map((row) => ({
          studentId: row.studentId,
          name: row.name,
          results: [],
          termResults: (row.termResults ?? []).filter(
            (e) => e.status === 'published'
          ),
        })),
      });
    }
    if (method !== 'GET' && process.env.WRITES_ENABLED !== 'true')
      return response(503, { message: 'Records are read-only' });
    let body;
    if (method === 'PUT' || method === 'POST') {
      try {
        body = JSON.parse(event.body ?? '');
      } catch {
        return invalid;
      }
      if (!body || typeof body !== 'object' || Array.isArray(body))
        return invalid;
    }
    let assigned: Set<string> | undefined;
    if (grant.role === 'teacher') {
      if (
        !(
          method === 'GET' &&
          (learners || classes || path.startsWith('/v1/subjects'))
        ) &&
        !(
          method === 'PUT' &&
          learners &&
          id &&
          body.termResults &&
          Object.keys(body).every((k) =>
            ['termResults', 'revision'].includes(k)
          )
        )
      )
        return deny;
      assigned = new Set(
        (await list('CLASS'))
          .filter((c) => c.teacherId === grant.teacherId)
          .map((c) => c.classId)
      );
    }
    if (learners && method === 'PUT' && id) {
      const [row] = await list('LEARNER', id);
      if (!row || (assigned && !assigned.has(row.classId))) return deny;
      if (
        body.termResults !== undefined &&
        (body.classId !== undefined ||
          !(await validReports(body.termResults, row)))
      )
        return invalid;
    }
    // Preserve references that the rollback conversion needs. A class may
    // use every subject (empty selection), or an explicit list of identifiers.
    if (grant.role === 'principal' && (method === 'POST' || method === 'PUT')) {
      if (learners && (method === 'POST' || body.classId !== undefined)) {
        if (
          typeof body.classId !== 'string' ||
          !body.classId ||
          !(await list('CLASS', body.classId)).length
        )
          return invalid;
      }
      if (classes) {
        if (method === 'POST' || body.teacherId !== undefined) {
          if (
            typeof body.teacherId !== 'string' ||
            !body.teacherId ||
            !(await list('TEACHER', body.teacherId)).length
          )
            return invalid;
        }
        if (body.subjectIds !== undefined) {
          const ids = new Set((await list('SUBJECT')).map((s) => s.subjectId));
          if (
            !Array.isArray(body.subjectIds) ||
            !body.subjectIds.every((key: string) => ids.delete(key))
          )
            return invalid;
        }
      }
    }
    if (method === 'DELETE' && id) {
      if (
        classes &&
        ((await list('LEARNER')).some((l) => l.classId === id) ||
          (await list('TEACHER')).some((t) => t.classId === id))
      )
        return invalid;
      if (
        path.startsWith('/v1/teachers/') &&
        (await list('CLASS')).some((c) => c.teacherId === id)
      )
        return invalid;
      if (
        path.startsWith('/v1/subjects/') &&
        (await list('CLASS')).some((c) => c.subjectIds?.includes(id))
      )
        return invalid;
    }
    const result = await dispatch({ method, path, body });
    if (result.statusCode >= 400)
      return result.statusCode === 409
        ? response(409, { message: 'Record changed. Reload before saving.' })
        : response(result.statusCode, { message: 'Request failed' });
    if (assigned && method === 'GET' && (learners || classes)) {
      const rows = (result.body as { data: { classId: string }[] }).data;
      return response(200, {
        data: rows.filter((row) => assigned.has(row.classId)),
      });
    }
    return response(result.statusCode, result.body);
  } catch {
    console.error('School request failed', event.requestContext?.requestId);
    return unavailable;
  }
}
