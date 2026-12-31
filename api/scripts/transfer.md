# Offline school data transfer

Run from `api/`. The CLI only reads reviewed local JSON and creates new files with mode 0600. It never connects to AWS or PostgreSQL. Use a private encrypted directory outside the checkout and discard any partial output after failure. The files are plaintext. Use approved operators and synthetic data until the production export, restore and access procedures have been authorised.

```sh
node_modules/.bin/tsx scripts/transfer-cli.ts validate "$PRIVATE/source.json"
node_modules/.bin/tsx scripts/transfer-cli.ts encode "$PRIVATE/source.json" "$PRIVATE/items.json"
node_modules/.bin/tsx scripts/transfer-cli.ts validate "$PRIVATE/items.json"
node_modules/.bin/tsx scripts/transfer-cli.ts decode "$PRIVATE/items.json" "$PRIVATE/rollback.json"
```

- The SQL snapshot is one JSON object. Its `rows` maps CLASS, TEACHER, SUBJECT and LEARNER to arrays of full table rows. Preserve string business IDs, learner integer IDs, JSON arrays and UTC timestamps with up to six fractional digits. Include `sequence` with `last_value` as a decimal string and `is_called` as a boolean. See the synthetic fixture in `transfer-test.ts` and the local query in `transfer.ts`.
- The table snapshot is a single JSON array of native DocumentClient items, including the MIGRATION sequence marker, class name reservations and all report items. Provide a complete export under a write freeze. Raw AttributeValue wrappers, SQL dumps and partial scans are unsupported. A missing whole entity may leave no orphan, so compare independent counts and every source record against the decoded export. Never use validation alone as proof of completeness.
- Unknown columns, unrelated items including ACCESS, ambiguous years or terms, scores outside 0–7, unfinished publications and broken links stop conversion. Resolve rejected data through review. Keep the separate grant table, revocations and audit history independently backed up and reconciled before reopening either path.
- Reverse mapping allocates missing numeric IDs above the old sequence. It preserves ARCHIVED_LEARNER markers in optional `archived` alongside `rows`. The old SQL schema cannot enforce them. Before resuming writes, enforce those reservations, reconcile revocations and invalidate stale clients. Database revisions restart on fresh imports. Restore only into an empty target, verify reports and sequence state, and retain the original backup.
- Run `node_modules/.bin/tsx --test scripts/transfer-test.ts` offline. With the disposable services in `compose.rehearsal.yml` running, `node_modules/.bin/tsx scripts/transfer.ts` verifies round-trip recovery and post-switch writes using fictional records.

The read-only query in transfer-snapshot.sql produces the expected JSON on the four-table public schema with UTC session time. Use a restored copy or freeze every writer including sequence consumers before export. Run it through an approved read-only operator session, capture just the JSON result in restricted encrypted storage and keep a separate complete database backup. The rehearsal runs this same query against a temporary schema and compares every record with independent reads. The CLI never uploads data. The shared loadEmpty and readBack helpers in transfer-table.ts require an explicitly supplied document client and table. They have been exercised on DynamoDB Local only.

Class.teacherId determines staff access. Multiple classes may have the same teacher. Preserve the optional legacy Teacher.classId for reversal and require that the class exists, but never use this field to grant access. Review mismatches before enabling any teacher grants.
