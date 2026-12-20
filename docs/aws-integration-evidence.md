# AWS integration evidence

**Audit date:** 2026-12-20  
**Deployment status:** No deployment was performed in this work. No AWS resources were created by these steps. AWS account state could not be queried because AWS CLI is unavailable; repository docs also state no stack has been deployed.

This document separates infrastructure declarations from application integration and execution evidence. A SAM template by itself is not evidence of live AWS use.

## Service status

| AWS service/tool | Declared in code | Integrated in application code | Executed locally here | Deployed and verified |
|---|---|---|---|---|
| AWS Lambda | Yes, Python 3.12 function in `template.yaml` | Yes, `backend/app/lambda_handler.py` is its handler | Handler behavior via pytest only; not in Lambda runtime | No |
| API Gateway | Yes, REST API routes in `template.yaml` | Frontend API client calls corresponding backend routes; Lambda routes them in `backend/app/handlers/api.py` | HTTP local backend and unit/API tests; not API Gateway emulation | No |
| DynamoDB | Yes, pay-per-request table keyed by `owner_id` + `journey_id` | Yes, `DynamoDbJourneyStore` in `backend/app/services/journey_store.py` uses boto3; production configuration fails closed without table config | Adapter tested with a mocked table, not DynamoDB Local | No |
| Cognito User Pools | Yes, user pool/client and API authorizer in `template.yaml` | Yes, frontend Amplify Auth and backend JWT/JWKS verification; journey owner comes from verified `sub` | Auth/API behavior with development identity and unit tests only | No; live signup/verification/sign-in/token flows unverified |
| IAM | Yes, inline table-scoped policy in `template.yaml` | Not directly called by application code; grants the Lambda storage actions | Not exercised against AWS IAM | No |
| CloudWatch Logs | No explicit log group/resource is declared | Lambda emits structured application logs; AWS Lambda normally routes function logs through its execution role, but no live log stream was inspected | Python test runner output only | No |
| S3, EventBridge Scheduler, SNS, Amplify Hosting | No | No implementation for evidence uploads, scheduled check-ins, notifications or Amplify hosting | No | No |
| AWS SAM CLI | Template uses the SAM transform | Infrastructure definitions are written in SAM format | `sam validate` and `sam build` passed. `sam local start-api` attempted but Docker engine was inaccessible. | Not applicable |

## Relevant source files

- `template.yaml` — SAM resources, API routes, Cognito access-token scope, DynamoDB key schema and least-privilege table policy.
- `backend/app/lambda_handler.py` — Lambda entry point and configured DynamoDB adapter selection.
- `backend/app/handlers/api.py` — route dispatch, authentication and HTTP error handling.
- `backend/app/services/auth_service.py` — Cognito JWT/JWKS validation and local-only development auth mode.
- `backend/app/services/journey_service.py` — owner assignment from authenticated principal and journey operations.
- `backend/app/services/journey_store.py` — DynamoDB implementation and explicitly volatile in-memory local adapter.
- `frontend/src/lib/api.ts` — reusable typed API client and Cognito access-token attachment.
- `frontend/src/components/Workspace.tsx`, `frontend/src/pages/JourneyHistoryPage.tsx` — list, retrieve, status update and display flow.
- `backend/tests/test_journey_store.py`, `backend/tests/test_api.py` — mocked persistence, API behavior and ownership tests.

## Commands and actual results

Checks made in PowerShell (SAM CLI 1.175.0 is installed):

```powershell
sam.cmd --version
sam.cmd validate --lint --template-file template.yaml --region ap-south-2
sam.cmd build --template-file template.yaml --region ap-south-2
sam.cmd local start-api --template-file template.yaml --env-vars docs/sam-local-env.example.json --region ap-south-2
```

Actual results: `sam --version` returned **1.175.0**; `sam validate --lint` reported the template is valid; `sam build` printed **Build Succeeded** for the Python 3.12 Lambda. SAM's process then emitted a telemetry metadata permission error after producing the build artifact; this does not change the build output result. Dependency resolution first failed under sandbox network restrictions, then succeeded with dependency access allowed. The local API command reported that SAM requires a container runtime and Docker is not installed/running/reachable. `docker version` showed a client but no server and a permission-denied error for the Docker engine pipe. AWS CLI is absent. Therefore Docker Lambda emulation, DynamoDB Local and AWS account inspection were not executed.

Final application verification results:

```powershell
cd backend
.\.venv\Scripts\python.exe -m pytest -q
cd ..\frontend
npm.cmd test
npm.cmd run build
```

- Backend: **59 passed** (`.venv` Python 3.14.8; SAM artifact build used the Python 3.12 build workflow).
- Frontend: **5 test files, 10 tests passed**.
- Production build: **passed**, TypeScript project build and Vite production bundle (651 modules transformed).
- Local HTTP journey workflow: **passed** create, list, retrieve and status update using the local development server and explicit development bearer identity.

These are application tests/builds, not AWS service integration tests.

## Journey workflow and current proof

The AWS-configured Lambda path selects DynamoDB when `JOURNEYS_TABLE` is supplied. The table key includes the authenticated owner and journey ID. Create writes the owner-scoped record; list queries the owner partition; retrieve and status update include the owner in the key/condition. The API derives owner identity from the verified Cognito subject and omits the internal owner ID from public response bodies. IAM grants only `PutItem`, `Query`, `GetItem` and `UpdateItem` on this table.

Unit tests use a fake DynamoDB table and verify adapter behavior, ownership separation, pagination cursors, status updates and storage failures. This does not prove persistence across actual AWS Lambda restarts. The local development HTTP server explicitly uses volatile in-memory storage; its data disappears when the server process stops. It is not production authentication or persistence.

The Cognito authorizer in SAM now declares `aws.cognito.signin.user.admin` so API Gateway is configured to accept the access-token type used by the frontend and independently verified by the Lambda. SAM syntax and real Cognito behavior remain unverified until SAM is installed and the stack is deployed under separate approval.

## Local tooling setup and safe next commands

SAM CLI 1.175.0 is already installed. Docker Desktop's CLI binary is present but the Docker engine is not accessible in this workspace. Start Docker Desktop, wait until its engine reports running, and retry the local command below. Python 3.12 is the template runtime. AWS CLI v2 is absent and is only needed for AWS account inspection; do not configure or expose access keys for local SAM validation/build.

After installing SAM and Docker, from the repository root:

```powershell
sam --version
sam validate --lint --template-file template.yaml --region ap-south-2
sam build --template-file template.yaml --region ap-south-2
sam local start-api --template-file template.yaml --env-vars docs/sam-local-env.example.json --region ap-south-2
```

In this workspace, SAM also needed a writable local configuration directory because the default user-level metadata path was inaccessible:

```powershell
$samConfigDir = Join-Path (Get-Location) '.aws-sam\samcli-config'
New-Item -ItemType Directory -Path $samConfigDir -Force | Out-Null
$env:__SAM_CLI_APP_DIR = $samConfigDir
$env:SAM_CLI_TELEMETRY = '0'
```

The example environment opts into development identity and memory storage for local Lambda execution. It cannot establish real Cognito auth or durable DynamoDB behavior. Do not run `sam deploy` as part of these checks.

For an actual local persistence integration test, run DynamoDB Local separately and point `JOURNEYS_TABLE` and `DYNAMODB_ENDPOINT_URL` at it, then verify create/list/get/update across server restarts. No such result is available yet.

## Deployment, limitations and demo evidence

- No services are deployed or verified in an AWS account. No resources were created, and no deployment command was run.
- No AWS credentials were read or printed.
- `ap-south-2` availability and current pricing were not revalidated in this audit. Review [Phase 4B region and cost notes](phase-4b-cost-and-region-notes.md) and recheck authoritative current AWS service tables/pricing before a future deployment decision.
- Existing deployed data/stack state cannot be independently inspected without AWS CLI/account access. The DynamoDB key schema changed; if an older stack exists, a migration/replacement review is required despite the table retention policy.
- Live Cognito sign-up, email verification, sign-in, access-token acceptance, refresh, and cross-user authorization are unverified.
- S3 evidence upload, EventBridge Scheduler check-ins, SNS opt-in notifications, Amplify Hosting and operational CloudWatch dashboards/alarms remain future work.

For a hackathon demo, capture honest terminal evidence: SAM version; successful `sam validate --lint` and `sam build`; a running `sam local start-api` terminal after Docker is working; create/list/get/status-update HTTP requests and responses; backend/frontend test outputs; and (only if later deployed with approval) AWS Console/API evidence for API Gateway, Lambda, DynamoDB persistence across invocations, Cognito flow, IAM policy and CloudWatch logs. Mark local and cloud screenshots separately and redact user data/account identifiers where appropriate.

## Cost / regional review gate

No cost-incurring resources were created. Official AWS references currently list the core services required (API Gateway, Lambda, DynamoDB, S3, EventBridge, SNS and CloudWatch) in regions; Cognito's regional guide includes Hyderabad, and the EventBridge Scheduler endpoint table specifically lists `ap-south-2`. Hyderabad is an opt-in AWS region, so the account itself must enable it before use. See [AWS regional services](https://aws.amazon.com/about-aws/global-infrastructure/regional-product-services/), [Cognito regional considerations](https://docs.aws.amazon.com/cognito/latest/developerguide/security-cognito-regional-data-considerations.html), [Scheduler endpoints](https://docs.aws.amazon.com/general/latest/gr/eventbridgescheduler.html) and [region opt-in reference](https://docs.aws.amazon.com/accounts/latest/reference/manage-acct-regions.html).

The repository's [existing region and cost notes](phase-4b-cost-and-region-notes.md) contain a rough monthly estimate, but the traffic assumptions in that document predate the currently stated initial target of 100 registered users, 50 MAU, 20 DAU, 10,000 API calls/month, 500 journeys/month and 3,000 weather calls/month. Treat that estimate as superseded. I reviewed current official service pricing pages and the AWS Pricing Calculator documentation, but did not generate a new calculator estimate in this audit. A current regional estimate must include API Gateway calls/data transfer, Lambda duration/requests, DynamoDB operations/storage, Cognito MAUs and email/SMS, future S3 storage/requests, Scheduler invocations, SNS delivery and CloudWatch ingestion/retention/alarms. Free-tier or credit eligibility is account-dependent; email/SMS, network/NAT, transfer, logs and add-on security features can create unexpected charges. Use the [AWS Pricing Calculator](https://calculator.aws/) for a refreshed estimate before any deployment approval; it supports estimates for service-supported regions and its estimates use AWS Price List data.
