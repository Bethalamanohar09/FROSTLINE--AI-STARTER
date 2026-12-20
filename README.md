# Frostline AI

Frostline AI is a winter travel safety and safe-handoff project. The current backend phase provides a Python 3.12 AWS Lambda API, an AWS SAM template, a local development server, and clearly labelled demo-only safe-point data plus an evidence-incomplete risk assessment.

## Phase 4A–4B product experience

The frontend now has a custom winter mobility design system, an atmospheric winter landing page, a responsive workspace shell, and focused screens for journeys, weather, locations, risk, reports, transport, check-ins, contacts, notifications, assistant status, profile, privacy and preferences. This redesign preserves the existing Cognito routes and backend API client. “Hyderabad pilot” is the initial product target, not a claim of live local-data coverage.

Journey creation, API health, India location search, weather retrieval, incomplete risk assessment and safe-point response are connected. Transport, verified safe locations, community reporting, journey history, monitoring, reminders, trusted-contact notifications and AI responses are unavailable. Safe-point records are fictional and marked demo/unverified. The risk endpoint withholds a score because verified transport, waiting-point and community evidence plus a validated scoring policy are unavailable.

Phase 4B adds a replaceable backend weather provider, explicit location consent, attribution, provenance, freshness and incomplete-data handling. Phase 4C implements owner-scoped journey CRUD/status operations with DynamoDB in the AWS configuration and a separate volatile in-memory adapter for local development. The preferred AWS region is `ap-south-2`; service availability and costs must be checked before deployment. See [the implementation checklist](docs/implementation-checklist.md) and [AWS integration evidence](docs/aws-integration-evidence.md). No AWS resources have been created or deployed.

## Current backend endpoints

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/health` | Basic process health response |
| `GET` | `/locations/search?q=...` | Explicit India location search (authenticated) |
| `GET` | `/weather?latitude=...&longitude=...` | Open-Meteo model forecast (authenticated, user-confirmed location) |
| `POST` | `/risk` | Evidence completeness and precautions; no score unless requirements are met (authenticated) |
| `POST` | `/journeys` | Validate and store a planned journey |
| `GET` | `/journeys` | List the signed-in owner's saved journeys (up to 100 per page) |
| `GET` | `/journeys/{journey_id}` | Retrieve one journey only for its owner |
| `PATCH` | `/journeys/{journey_id}` | Mark a planned journey completed or cancelled |
| `GET` | `/safe-points` | Fictional, unverified sample records |

JSON responses use a `data` object on success and an `error` object on failure. Weather is obtained server-side from Open-Meteo's free endpoint for non-commercial use. The UI labels it a model forecast (not a direct observation), displays provider, data/retrieval timestamps, unavailable values, freshness and attribution. Open-Meteo's current free terms document fewer than 10,000 calls/day, 5,000/hour and 600/minute, with no uptime or accuracy guarantee; review [current terms](https://open-meteo.com/en/terms) and [data license](https://open-meteo.com/en/license) before use. The planning volume of 30,000 weather calls/month averages about 1,000/day, but burst patterns, retries and geocoding also consume allowance. GeoNames attribution is shown for geocoding. Commercial use requires a separately approved provider/license review. Weather results are cached in process for five minutes with a bounded 256-entry cache. API Gateway has a stage-wide 10 request/second and 20 request burst throttle in the SAM template; it is a shared protective throttle, not a per-user or daily quota. Demo safe points are fictional and must not be used for real travel decisions.

## Local setup

The local server uses Python's standard library and keeps journey data in memory for the life of the process. Python 3.12 is the target runtime; these instructions also work with newer compatible Python versions.

```powershell
cd backend
python -m venv .venv
.venv\Scripts\Activate.ps1
python -m pip install -r requirements-dev.txt
$env:AUTH_MODE = 'development'
$env:JOURNEYS_STORE = 'memory'
python local_server.py
```

The API listens at `http://127.0.0.1:8000`. Weather defaults are documented in `backend/.env.example`; set them in the terminal environment because the standard-library local server does not load `.env` files. Example requests:

```powershell
Invoke-RestMethod http://127.0.0.1:8000/health

$env:WEATHER_HTTP_TIMEOUT_SECONDS = '4'
$env:WEATHER_CACHE_TTL_SECONDS = '300'
$env:WEATHER_STALE_AFTER_MINUTES = '120'
# Local development auth automatically supplies the development identity.
Invoke-RestMethod 'http://127.0.0.1:8000/locations/search?q=Hyderabad'
Invoke-RestMethod 'http://127.0.0.1:8000/weather?latitude=17.385&longitude=78.486'
$risk = @{ latitude = 17.385; longitude = 78.486 } | ConvertTo-Json
Invoke-RestMethod -Method Post -Uri http://127.0.0.1:8000/risk -ContentType 'application/json' -Body $risk

$journey = @{
  origin = 'Campus'
  destination = 'Home'
  departure_at = '2026-12-17T21:00:00+05:30'
} | ConvertTo-Json
Invoke-RestMethod -Method Post -Uri http://127.0.0.1:8000/journeys -ContentType 'application/json' -Body $journey

Invoke-RestMethod http://127.0.0.1:8000/safe-points
```

## Run the frontend with the backend

Keep the backend running in its terminal. In a second PowerShell terminal, configure the browser API URL and start Vite:

```powershell
cd frontend
Copy-Item .env.example .env.local
npm.cmd install
npm.cmd run dev
```

Open the local URL printed by Vite (normally `http://localhost:5173`). `VITE_API_BASE_URL` in `frontend/.env.local` points to the local Python API. `VITE_AUTH_MODE=development` enables an explicitly labelled local demo identity; it is not Cognito authentication. Restart Vite after changing environment values. These are public client settings; never put credentials, AWS keys, or a Cognito app-client secret in any `VITE_*` variable. For a non-default browser origin, set the same exact origin as `CORS_ALLOWED_ORIGIN` in the backend environment and the SAM `AllowedOrigin` parameter.

The dashboard checks both `GET /health` and `GET /safe-points` on load and periodically. Risk assessment, journey creation, and safe-point data use the Python API. API requests carry the Cognito access token when Cognito mode is configured. If the backend is stopped, the connection state and affected sections show an error with a retry option rather than pretending a request succeeded.

## Authentication

The public routes `/auth/sign-in` and `/auth/sign-up` use Amplify Auth with email/password and email confirmation when Cognito is configured. Forgot-password and confirmation-code reset are also supported. The `/app/*` routes require an authenticated Cognito session or the explicitly enabled local development identity. Amplify manages the Cognito session and refreshes tokens through `fetchAuthSession`.

For AWS SAM, the template defines a Cognito User Pool and a public app client with no client secret. The API Gateway Cognito authorizer protects journey create/list/get/update routes using the Cognito access-token scope, and the Lambda independently verifies the access token signature, issuer, client ID, token type, subject and expiry against the pool JWKS. The verified Cognito `sub` becomes the journey owner. Local development must explicitly use `AUTH_MODE=development`, `JOURNEYS_STORE=memory` and `VITE_AUTH_MODE=development`. That mode creates only a local demo identity and volatile local journey store; neither is production authentication or persistence.

No Cognito User Pool has been created and no authentication flow has been tested against a real pool. To enable it later, deploy the SAM stack only after approval, copy its User Pool ID and app client ID to `frontend/.env.local`, set `VITE_AUTH_MODE=cognito`, and configure the matching API URL and CORS origin. Cognito signup email delivery, reset, and token behavior must then be verified against that actual pool.

## Frontend production build

```powershell
cd frontend
npm.cmd run build
```

Run the frontend component tests with:

```powershell
cd frontend
npm.cmd test
```

## Tests

From the `backend` directory, install the development requirements and run:

```powershell
python -m pytest
```

Tests exercise validation, error responses, risk factor explanations, journey storage, and demo safe-point labelling. They do not call AWS.

## AWS SAM architecture

`template.yaml` defines a Python 3.12 Lambda, API Gateway routes, a Cognito User Pool and client, and a pay-per-request DynamoDB table keyed by `(owner_id, journey_id)`. The Lambda has only `PutItem`, `Query`, `GetItem` and `UpdateItem` access to that table. With `JOURNEYS_TABLE` set, journey operations use boto3 and fail with a service error if storage is unavailable; deployed code never silently switches to memory. The local HTTP server explicitly injects an in-memory adapter for local development. The table key change can require CloudFormation replacement if an older table was already deployed; retain policies are configured, but a data migration and stack review would still be required before any deployment.

AWS SAM CLI 1.175.0 is installed in this workspace. `sam validate` and `sam build` pass. Docker Desktop's executable is present, but the Docker engine is not accessible, so `sam local start-api` cannot start until Docker Desktop is running and its engine is reachable. AWS CLI is not installed, and no account inspection or cloud deployment was performed. No AWS credentials are needed for SAM validation/build or the Python local development server; do not run deployment commands.

With SAM CLI installed and Python 3.12 available, validate and build from the project root:

```powershell
sam validate --template-file template.yaml --region ap-south-2
sam build --template-file template.yaml --region ap-south-2
sam local start-api --template-file template.yaml --env-vars docs/sam-local-env.example.json --region ap-south-2
```

The example environment uses the explicitly local development identity and volatile memory store, so SAM's local API can exercise the real Lambda handler without Cognito credentials or AWS resources. The local API command was attempted but could not start because Docker's engine was inaccessible. To test DynamoDB persistence locally, run DynamoDB Local separately and set `JOURNEYS_TABLE` and `DYNAMODB_ENDPOINT_URL`; that configuration has not yet been run here. These commands do not deploy or create AWS resources. **Do not run `sam deploy` for this phase.**

## Scope and limitations

- No real Cognito pool has been configured or tested. Local development authentication is a clearly labelled bypass, not a production login. Do not expose it or store real journey/location information. User-confirmed coordinates are held in page memory; weather calls send coordinates to Frostline and Open-Meteo.
- Journey create/list/get/status update are owner-scoped in code. Check-ins, deletion, export and a deployed DynamoDB/Cognito stack are not implemented or verified.
- Safe-point entries remain fictional demo data and are not verified real-world safe locations. Weather is a real third-party model forecast, not a ground observation; risk scores remain suppressed until evidence and a validated policy exist. No transit or verified safe-location source is connected.
- The local store is volatile and is not shared between processes.
- AWS resource costs depend on usage and region. The table uses on-demand billing; review current AWS pricing before any deployment, and deploy only after explicit approval.



DEPLOYED LINK : https://frostline-ai.vercel.app/?utm_source=chatgpt.com
