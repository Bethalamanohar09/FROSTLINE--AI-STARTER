# Frostline AI implementation checklist

## Current status

The repository includes the Phase 1 backend foundation, Phase 2 API-connected frontend, Phase 3 Cognito authentication structure, Phase 4A product experience, and Phase 4B weather integration. No AWS resources have been created or deployed.

### Complete in Phase 4A

- [x] Custom winter mobility design system, responsive public landing page, application shell and reusable interface components.
- [x] Keyboard-operable navigation, visible focus, skip link, reduced-motion preference, local high-contrast preference, and loading/error/empty states.
- [x] Existing Cognito routes and API client preserved; journey creation and API health remain connected.
- [x] Demo risk assessment is isolated to local Vite development with explicit development auth.
- [x] Fictional safe-point fixtures are hidden from production-facing pages and explicitly marked in local development.
- [x] Community, disruption, monitoring, history, check-in, trusted-contact and assistant pages explain their current service status without simulated data.
- [x] Profile, privacy and local accessibility settings have useful behavior.
- [x] Frontend component tests cover every navigation destination, the mobile navigation state and the demo/production location boundary.

### Current functional limits

- [x] User-selected location, provider weather forecasts and incomplete weather-informed evidence inventory (Phase 4B).
- [ ] Hyderabad transport data adapter and verified current feed/licensing (Phase 5 planning; do not infer live status from static schedules).
- [x] Owner-scoped journey create/list/read/status update APIs and DynamoDB adapter (Phase 4C implementation; AWS not deployed).
- [ ] Verified safe-location workflow, map, community report submission/moderation, check-in scheduling, trusted-contact notifications, grounded assistant and admin console (later phases).

## Confirmed product planning assumptions

- Initial target region: Hyderabad, Telangana; longer-term coverage goal: India-wide.
- Initial business model: non-commercial public-interest project, with a replaceable provider architecture suitable for a future commercial review.
- Medium-scale planning assumptions: 1,000 registered users, 300 monthly active users, 100 daily active users, 100,000 API requests/month, 30,000 weather requests/month, 5,000 journeys/month, 1,000 community reports/month, 5 GB storage and seven-day log retention.
- Preferred AWS region: Asia Pacific (Hyderabad), `ap-south-2`. Verify each service and feature before proposing deployment; do not assume regional availability.
- Current cost and region planning notes: [Phase 4B cost and region notes](phase-4b-cost-and-region-notes.md). These are indicative estimates, not a quote or budget cap.
- No deployment, cloud resource creation, paid subscription or external notification is authorized by this checklist.

## Phase 4B — Weather and explainable assessments

- [x] Add a Python weather-provider protocol and backend-only Open-Meteo adapter; no provider credentials are required.
- [x] Check current non-commercial terms, API limits and attribution requirements; keep the provider replaceable. Obtain fresh licensing review before commercial use.
- [x] Accept location only after explicit search result/device geolocation selection and confirmation. Do not infer coordinates from journey text; selection remains in page memory.
- [x] Return model forecast classification, provider/source, timestamps, units, freshness and unavailable fields. Do not label forecasts as direct observations.
- [x] Add bounded process-local TTL caching, backend request timeouts, API Gateway shared stage throttling, consistent provider errors and structured logs without coordinates.
- [x] Return assessment completeness, missing evidence, uncertainty, source/time and precautions; suppress risk score while required evidence/policy is unavailable. Preserve original weights as unvalidated assumptions only.
- [x] Add mocked provider tests for success, missing fields, invalid coordinates, stale data, timeout, unavailable/malformed responses, cache behavior, incomplete risk and attribution.
- [x] Extend the frontend with user-controlled location selection, geolocation permission states, forecast details, freshness, attribution, loading/retry/error states and responsive layout.
- [x] Add weather and risk routes to SAM; preserve Cognito authentication. Add shared API stage throttle. No AWS resources created or deployed.
- [x] Update local setup and environment documentation. Frontend production build, frontend tests and backend tests pass (see completion report).

### Phase 4B operating limits

- Open-Meteo's free API terms are for non-commercial use and document per-minute/hour/day limits. The planning usage of 30,000 monthly weather requests averages about 1,000/day; actual burst patterns, retries, and geocoding calls also consume provider allowance.
- Provider terms specify attribution and provide no service-level, uptime, completeness or accuracy guarantee. Weather is a model forecast; users should check authoritative sources for consequential decisions.
- Cache is per Lambda/runtime process and does not coordinate across instances; it reduces repeat calls but is not a quota enforcement system. API Gateway throttle is shared at the API stage, not per-user or a daily Open-Meteo quota.
- Geocoding is limited to India and uses GeoNames-based results; the interface displays attribution. Location queries and confirmed coordinates are sent through the backend to Open-Meteo only after user action.
- AWS endpoint tables list API Gateway, Lambda, DynamoDB, Cognito, S3, EventBridge, SNS and CloudWatch for `ap-south-2`; links and verification caveats are in the [region notes](phase-4b-cost-and-region-notes.md). Account opt-in, quotas and feature availability still require verification before deployment.

## Phase 4C — Owner-scoped journey persistence

- [x] Use an owner-partitioned DynamoDB table keyed by `owner_id` and `journey_id`; add no unneeded index.
- [x] Add authenticated create/list/get/status update routes. Derive owner only from the verified Cognito `sub` and check ownership on every operation.
- [x] Verify access-token signature, issuer, expiry, token type and app-client binding in Lambda; configure API Gateway's Cognito authorizer with an access-token scope.
- [x] Fail closed when production table/auth configuration is absent; keep explicit development identity and volatile memory storage limited to local development.
- [x] Add table-scoped DynamoDB IAM permissions and mocked repository/API tests for persistence behavior, owner isolation and failures.
- [x] Run `sam validate --lint` and `sam build` locally: passed with SAM CLI 1.175.0.
- [ ] Run `sam local start-api`: attempted, but Docker engine is inaccessible; no Lambda container was started. Exact result is in [AWS evidence](aws-integration-evidence.md).
- [ ] Verify Cognito sign-up, email verification, sign-in, API token validation and owner authorization against a deployed pool. No AWS deployment is authorized or performed.
- [ ] Verify DynamoDB persistence across Lambda invocations/restarts against AWS or DynamoDB Local. The adapter is covered by mocked tests only so far.
- [ ] Add profile, retention/deletion and audit design after defining the data lifecycle.
- [ ] Recheck API Gateway, Lambda, DynamoDB, Cognito, S3, EventBridge Scheduler, SNS and CloudWatch feature/quotas in target region/account before any deployment proposal.

## Later product phases

- [ ] Verify Hyderabad sources for TGSRTC, Hyderabad Metro and other operators; separately identify static GTFS schedules and realtime feeds with terms, source and freshness. A missing verified feed means “Transport information unavailable.”
- [ ] Implement safe-location evidence, verification and re-review before displaying any real location as verified.
- [ ] Add moderated community reports with timestamp/expiry, privacy controls, consent-based location, abuse handling and private evidence storage.
- [ ] Build scheduled check-ins and consent-based trusted-contact escalation with idempotency, retry, cancellation and audit history. No emergency dispatch claims.
- [ ] Evaluate Bedrock for grounded assistance and costs; deterministic fallback must be labeled as fallback, not live AI.
- [ ] Add server-enforced admin permissions, operations monitoring, security review and end-to-end tests.
- [ ] Prepare a region-specific cost model, billing alerts, data retention plan, deployment/rollback steps and demo materials. Deployment remains a separate approval step.
