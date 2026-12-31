// DynamoDB's physical keys never replace the original PostgreSQL fields.
export const idFields = {
  LEARNER: 'studentId',
  CLASS: 'classId',
  SUBJECT: 'subjectId',
  TEACHER: 'teacherId',
} as const;
export type EntityKind = keyof typeof idFields;
export interface SchoolItem {
  pk: string;
  sk: string;
  data: Record<string, unknown>;
  revision: number;
  reportOrder?: string[];
}

function reportKey(report: Record<string, unknown>): string {
  if (
    !Number.isSafeInteger(report?.year) ||
    !Number.isSafeInteger(report?.term)
  ) {
    throw new Error('Missing or invalid report year or term');
  }
  return `${report.year}#${report.term}`;
}

export function encodeEntity(
  kind: EntityKind,
  row: Record<string, unknown>,
  revision = 1
): SchoolItem[] {
  const sk = row[idFields[kind]];
  if (typeof sk !== 'string' || !sk.trim())
    throw new Error('Missing business ID');
  const data = { ...row };
  const primary: SchoolItem = { pk: kind, sk, data, revision };
  if (kind === 'CLASS') {
    if (typeof data.name !== 'string' || !data.name.trim())
      throw new Error('Missing class name');
    return [
      primary,
      { pk: 'CLASS_NAME', sk: data.name, data: { classId: sk }, revision },
    ];
  }
  if (kind !== 'LEARNER' || data.termResults == null) return [primary];
  const terms = data.termResults;
  if (!Array.isArray(terms)) throw new Error('Expected an array of reports');
  delete data.termResults;
  primary.reportOrder = terms.map(reportKey);
  if (new Set(primary.reportOrder).size !== terms.length)
    throw new Error('Duplicate year and term');
  return [
    primary,
    ...terms.map((report) => ({
      pk: 'REPORT#' + sk,
      sk: reportKey(report),
      data: report,
      revision,
    })),
  ];
}

export function decodeEntity([main, ...children]: SchoolItem[]): Record<
  string,
  unknown
> {
  if (!main || main.data[idFields[main.pk as EntityKind]] !== main.sk) {
    throw new Error('Missing or mismatched business ID');
  }
  if (main.pk === 'CLASS') {
    const [lock] = children;
    if (
      children.length !== 1 ||
      lock.pk !== 'CLASS_NAME' ||
      lock.sk !== main.data.name ||
      lock.data.classId !== main.sk ||
      lock.revision !== main.revision
    ) {
      throw new Error('Missing or mismatched class name');
    }
    return { ...main.data };
  }
  if (!main.reportOrder) {
    if (children.length) throw new Error('Unexpected associated records');
    return { ...main.data };
  }
  const reports = new Map(children.map((item) => [item.sk, item]));
  if (children.length !== main.reportOrder.length)
    throw new Error('Unmatched reports');
  const termResults = main.reportOrder.map((key) => {
    const item = reports.get(key);
    if (
      !item ||
      item.pk !== 'REPORT#' + main.sk ||
      reportKey(item.data) !== key
    ) {
      throw new Error('Missing or mismatched report');
    }
    reports.delete(key);
    return item.data;
  });
  return { ...main.data, termResults };
}
