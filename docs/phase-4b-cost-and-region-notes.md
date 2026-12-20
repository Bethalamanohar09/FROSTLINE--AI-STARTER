# Phase 4B region and monthly cost notes

> **Superseded for current pilot sizing:** the estimates below use the earlier medium-scale assumptions (1,000 users/100,000 API requests). The current initial target is 100 registered users, 50 MAU, 20 DAU, 10,000 API requests, 500 journeys, and 3,000 weather requests monthly. Rebuild this estimate in AWS Pricing Calculator before deployment approval; the old total should not be used as the current pilot budget.

Planning only; no AWS resources were created. The values below are rough monthly USD order-of-magnitude estimates for the medium-scale profile, not an AWS quote. Regional price tables, taxes, account age/free-tier eligibility, payloads and actual execution time change the bill. Confirm in the AWS Pricing Calculator for `ap-south-2` before any deployment approval.

## Usage model

- 1,000 registered users, 300 MAU, 100 DAU.
- 100,000 API Gateway requests and 30,000 weather requests per month.
- 5,000 journey writes and 1,000 community report writes per month.
- 5 GB object storage, seven-day CloudWatch log retention.
- API Gateway is the current SAM REST API. Lambda estimate assumes 128 MB and about one second average execution across 100,000 calls. CloudWatch assumes about 0.25 GB logs ingested monthly. EventBridge assumes no more than 5,000 custom events/month; SNS assumes up to 1,000 email deliveries and no SMS.

## Approximate monthly service costs

| Service | Planning estimate (USD/month) | Main assumption / cost caveat |
|---|---:|---|
| API Gateway REST | $0.00–$0.50 | 100k calls; current standard REST list example is $3.50 per million in the first tier, with eligible new-account free tier up to 1M calls/month for 12 months. Region-specific rate and transfer may differ. |
| Lambda | $0.00–$0.35 | About 100k × 128 MB × 1 second (12,500 GB-seconds) plus requests; AWS currently lists 1M requests and 400k GB-seconds in its Lambda free tier. |
| DynamoDB on-demand | $0.00–$1.50 | 6k writes plus low tens of thousands of reads; assume DynamoDB item storage remains small. If the entire 5 GB is DynamoDB, storage may add roughly $1–$2/month without an applicable storage allowance. |
| Cognito user pool | $0.00 base | 300 MAU is below the current 10k-MAU free tier for eligible user-pool tiers. Advanced security, SMS, or email delivery are separate cost dimensions. |
| S3 Standard | $0.12–$0.20 | 5 GB stored, storage only. Requests, data retrieval, transfer, replication and versioned-object accumulation are extra. |
| EventBridge | $0.00–$0.01 | Up to 5k custom events at roughly $1/million; AWS service state-change events have separate free treatment. |
| SNS | $0.00–$0.10 | Request/email assumptions are within published free allocations; SMS is excluded and can vary significantly by destination and carrier. |
| CloudWatch | $0.00–$0.25 | 0.25 GB log ingestion, seven-day retention, basic service metrics only. Custom metrics, alarms, dashboards, traces, queries and higher log volume add charges. |
| **Indicative total** | **about $0.25–$2.90/month** | Excludes tax, domain, frontend CDN, outbound transfer, support, SMS, advanced security, and unexpected traffic. Treat as a small pilot estimate, not a budget cap. |

Free-tier offers depend on account and plan eligibility; they are not assumed guaranteed. New AWS accounts created after July 15, 2025 use the newer Free/Paid plan and credit model for some services. Set AWS Budgets and billing alerts before deployment, and test a realistic forecast call because the external weather call lengthens Lambda execution. Avoiding a VPC NAT Gateway is important: a NAT Gateway can cost more than this entire low-volume monthly estimate.

Pricing references: [API Gateway](https://aws.amazon.com/api-gateway/pricing/), [Lambda](https://aws.amazon.com/lambda/pricing/), [DynamoDB](https://aws.amazon.com/dynamodb/pricing/), [Cognito](https://aws.amazon.com/cognito/pricing/), [S3](https://aws.amazon.com/s3/pricing/), [EventBridge](https://aws.amazon.com/eventbridge/pricing/), [SNS](https://aws.amazon.com/sns/pricing/), [CloudWatch](https://aws.amazon.com/cloudwatch/pricing/), and [AWS Pricing Calculator](https://calculator.aws/).

## Hyderabad region check

AWS General Reference endpoint tables list API Gateway, Lambda, DynamoDB, Cognito, S3, EventBridge, SNS and CloudWatch endpoints for `ap-south-2` (Asia Pacific, Hyderabad): [API Gateway](https://docs.aws.amazon.com/general/latest/gr/apigateway.html), [Lambda](https://docs.aws.amazon.com/general/latest/gr/lambda-service.html), [DynamoDB](https://docs.aws.amazon.com/general/latest/gr/ddb.html), [Cognito](https://docs.aws.amazon.com/general/latest/gr/cognito.html), [S3](https://docs.aws.amazon.com/general/latest/gr/s3.html), [EventBridge](https://docs.aws.amazon.com/general/latest/gr/ev.html), [SNS](https://docs.aws.amazon.com/general/latest/gr/sns.html), [CloudWatch](https://docs.aws.amazon.com/general/latest/gr/cw_region.html), [CloudWatch Logs](https://docs.aws.amazon.com/general/latest/gr/cwl_region.html). This confirms published regional endpoints, not this account's opt-in status, quotas, feature availability or deployment readiness. Verify those in the target account before proposing deployment.

## Open-Meteo operating and license notes

Open-Meteo's free API is limited to non-commercial use and currently documents fewer than 10,000 calls/day, 5,000/hour and 600/minute. The 30,000 forecast calls/month assumption averages roughly 1,000/day, but search calls and bursts count too. Their terms disclaim service-level, uptime, accuracy and completeness guarantees. Attribution is displayed in the weather experience; geocoding results use GeoNames attribution. See [Open-Meteo terms](https://open-meteo.com/en/terms), [data license](https://open-meteo.com/en/license) and [geocoding documentation](https://open-meteo.com/en/docs/geocoding-api). A commercial launch requires a new provider and licensing review.
