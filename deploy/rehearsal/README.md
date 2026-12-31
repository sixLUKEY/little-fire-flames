# School database switch | Hold production

The redesign is on main. This branch prepares a separate DynamoDB API. Nothing in the normal build changes the live stack. Do not use either legacy template for this release. No AWS staging stack has been created. A hard R20 staging ceiling rules out deploying this template until that constraint can be met. Budget notifications and throttling do not guarantee a maximum bill.

## Repeat the rehearsal locally

Use Node 22, Docker and the SAM CLI. Use an isolated checkout with no cloud configuration, credentials or local school data. Install dependencies with the root install:all script in a fresh checkout. The two database containers are disposable, bind to loopback and store data in memory. Stop them when finished.

```sh
docker compose -p lff-rehearsal -f compose.rehearsal.yml up -d
npm run check
npm --prefix api run test:storage
npm --prefix api run test:transfer
(cd api && node_modules/.bin/tsx --test scripts/transfer-test.ts)
sam validate --lint --region af-south-1 -t deploy/rehearsal/template.yaml
sam build -t deploy/rehearsal/template.yaml
npm --prefix api run test:school -- --packaged
docker compose -p lff-rehearsal -f compose.rehearsal.yml down
```

Wait for PostgreSQL and DynamoDB Local to accept connections before the database tests. The tests create fictional data and remove their temporary tables. The packaged test calls the compiled function with simulated API Gateway claims. It cannot verify API Gateway token validation, browser CORS, actual Cognito flows or cloud backup restore.

## Production verification

The separate production API and tables were provisioned in Cape Town in read-only mode with the existing user pool and app client. This is the intended production destination, not a second staging deployment. Neither the SQL source nor the main website was switched by this step. Do not treat the initial copy as final. Repeat the comparison under a verified source write freeze and reconcile any differences before enabling writes. Do not run the empty-table loader over an existing copy.

For an isolated sign-in check build Angular with a distinct base href ending in a slash and place the matching config.json alongside that build. Open its index.html to start sign-in. Always use the existing Cognito pool and client parameters together for this production stack. Omitting both creates a new identity pool.

## Stack contents

- One regional REST API with a Cognito authorizer and a Node 22 Lambda. The function uses dist/school.handler. Only this entry point enforces school access. Never publish the development Express server or substitute the old dist/index.handler.
- An on-demand records table and a separate access table. Both have point-in-time recovery, deletion protection and retention on stack deletion. Retained resources can keep costing money. Plan cleanup explicitly. There is no new RDS, static IP, NAT gateway, domain or DNS change.
- In isolated mode only, a dedicated, invitation-only staging pool. Production reuses the existing pool. The web client needs a confirmed account that can complete password sign-in. MFA, account activation and password-change challenges are not implemented in this build. Do not weaken existing MFA. Resolve these flows before release.
- School-approved grants keyed by verified Cognito sub. An enabled record requires disabled set to false, a role of principal or teacher, and for a teacher a teacherId. Parents have no account. `GET /v1/reports/{code}` is open without a sign-in and returns the published reports of the child with that exact 8-digit code. The gateway limits it to 3 requests a second. A missing or disabled grant denies access. The API can read grants but cannot change them. Disable revoked relationships immediately and audit changes outside the application. Validate the school roster independently.
- SiteOrigin is the exact HTTPS origin of an isolated frontend. The stack creates no website. Use the template outputs for apiUrl, cognito.region, cognito.clientId and cognito.userPoolId in a separate site config. Never overwrite the live config during rehearsal. AllowWrites defaults to false. It controls only this API, not existing SQL writers.

## Evidence required before changing traffic

1. Map the served bundle and actual request through the deployed gateway, function version, identity pool and database. Identify all other writers. Investigate the missing usage metrics. Document network exposure, connection requirements, recovery point, existing encryption and access restrictions. Use a scoped operator role.
2. Have the school approve account provisioning, how student codes reach parents, and teachers' class assignments. Test actual sign-in, expiry, revocation and recovery with fictional users. Compare draft, publish, parent history and PDF output. Confirm code lookups exclude other learners and drafts. Rehearse a real report-day burst and inspect throttling, partial saves and costs. The small-school roster currently loads a partition and filters assignments on the server. Reassess before growing or hosting another school.
3. Inventory all live tables, extensions, columns, triggers and sequences. The converter only covers four application tables and the learner ID sequence. Take a complete encrypted backup and prove restore in isolation. Check a controlled export against [the transfer instructions](../../api/scripts/transfer.md). Independently reconcile counts, IDs, class links, published content, scores, feedback, timestamps, order, grants and history. Reject missing or unexplained fields. No real school data belongs in Git or logs.
4. Demonstrate the import under a separate, scoped operator identity on an empty target. The transfer-table helper checks the entire destination before and after conditional writes. It requires separate scan and put permissions. The API cannot scan. A partial failure requires isolation and a fresh empty target. Never merge two datasets. Test a point-in-time restore and include changes made after switching when rehearsing rollback.
5. Measure actual storage, backups, identity costs, request units, log volume and transfer. Include domain renewal separately in cash planning. The goal is R50 per month, below R100 overall. The estimate is not a verified bill. Obtain explicit cutover approval and agree a maintenance window, rollback owner and maximum interruption.

## Switch only after every gate passes

- Notify staff. Resolve pending forms and let saves complete. Freeze all old writers server-side, drain in-flight requests, and prove source stability. Capture the final backup and consistent snapshot. Reconcile after import with both application paths read-only.
- Switch the isolated client configuration and API together. Verify the expected release, target, access checks and published reports. Invalidate stale clients and keep the source frozen. Enable exactly one writer after sign-off. Monitor failed saves, conflicts, latency, denied requests and spend.
- If any gate fails before target writes, revert routing, verify source reads, then enable the verified source writer. After a target write, freeze both and reconcile target changes, including new enrolments, archived IDs and access revocations, before reverting. The old schema cannot enforce reserved IDs by itself. Never reopen a stale database.
- Keep the old system restricted until a complete school workflow, new backup restore and billing review pass. Retire RDS, public addressing and unnecessary secrets only with separate authorisation. Review residual snapshots and subscriptions.
