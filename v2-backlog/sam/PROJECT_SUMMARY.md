# VVFGeoFleet AgentCore Wrapper - Infrastructure Project Summary

## Overview

This AWS SAM project provides Infrastructure as Code (IaC) for the VVFGeoFleet AgentCore Wrapper, a natural language interface to the existing VVFGeoFleet vehicle tracking API.

**Created**: 2024-12-26  
**Version**: 1.0.0 (Initial Structure)  
**AWS Account**: 887826233682  
**Region**: ca-central-1 (Canada Central)  

## Project Structure

```
infrastructure/sam/
├── template.yaml                    # Main SAM template (AWS resources)
├── samconfig.toml                   # Multi-environment deployment config
├── README.md                        # Setup and usage documentation
├── DEPLOYMENT.md                    # Detailed deployment procedures
├── CHANGELOG.md                     # Infrastructure version history
├── Makefile                         # Convenience commands
├── .gitignore                       # Git ignore patterns
├── PROJECT_SUMMARY.md               # This file
│
├── functions/                       # Lambda function code
│   ├── authorization/
│   │   ├── index.js                 # JWT validation and user context
│   │   └── package.json
│   ├── action-group/
│   │   ├── index.js                 # API execution and rate limiting
│   │   └── package.json
│   └── handoff-processor/
│       ├── index.js                 # Handoff queue processing
│       └── package.json
│
├── config/                          # Environment-specific parameters
│   ├── dev-parameters.json
│   ├── staging-parameters.json
│   └── production-parameters.json
│
├── events/                          # Sample events for local testing
│   ├── auth-event.json
│   ├── action-group-event.json
│   └── handoff-event.json
│
└── scripts/
    └── validate-structure.sh        # Project structure validator
```

## Resources Defined

### DynamoDB Tables (5)
- **AgentSessions**: Conversation state and structured queries (30-min TTL)
- **RateLimits**: Per-user rate limit tracking with GSI
- **AuditLog**: Tamper-resistant audit trail (7-year retention for position updates)
- **IdempotencyKeys**: Position update deduplication (5-min TTL)
- **HandoffTable**: Escalated request tracking with status index

**Billing Mode**: PAY_PER_REQUEST (cost-optimized)  
**Encryption**: AWS-managed KMS keys  
**Backup**: Point-in-Time Recovery enabled in production

### Lambda Functions (3)
- **AuthorizationFunction**: Validates JWT tokens, extracts user context (512MB, ARM64)
- **ActionGroupFunction**: Executes Legacy API calls, enforces rate limits (512MB, ARM64)
- **HandoffProcessorFunction**: Processes handoff queue, sends notifications (512MB, ARM64)

**Runtime**: Node.js 20.x  
**Architecture**: ARM64 (Graviton2 for cost savings)  
**Tracing**: X-Ray enabled  

### API Gateway (1)
- **AgentApi**: REST API with Cognito authorization
- **CORS**: Configured per environment
- **Stages**: dev, staging, production

### Queues (2)
- **HandoffQueue**: FIFO queue for escalated requests (14-day retention)
- **HandoffDLQ**: Dead letter queue (3 retries)

### SNS Topics (2)
- **UserNotificationTopic**: User handoff notifications
- **FleetManagerTopic**: Fleet manager alerts (email subscription)

### Cognito (Optional)
- **UserPool**: User authentication with MFA support
- **UserPoolClient**: Web client configuration
- **User Groups**: fleet_readers, position_updaters, fleet_managers

### CloudWatch
- **Log Groups**: One per Lambda function + API Gateway
- **Retention**: Environment-specific (7-90 days, 2555 for audit)
- **Encryption**: Custom KMS key

### KMS Keys
- **LogsKMSKey**: Encrypts CloudWatch Logs

## Cost Optimization

This infrastructure is designed for **minimal cost** (test/proof-of-concept):

| Resource | Optimization | Estimated Monthly Cost (Dev) |
|----------|--------------|------------------------------|
| DynamoDB (5 tables) | PAY_PER_REQUEST | $0-2 (free tier covers most) |
| Lambda (3 functions) | 128MB ARM64, minimal invocations | $0-1 (free tier) |
| API Gateway | REST API, low traffic | $0-1 (free tier) |
| SQS (2 queues) | FIFO, low volume | $0-0.25 |
| SNS (2 topics) | Email only | $0-0.25 |
| CloudWatch Logs | 1-day retention | $0.25-0.50 |
| KMS | Disabled (AWS-managed encryption) | $0 |
| X-Ray Tracing | Disabled in dev/staging | $0 |
| **TOTAL** | | **$0.50-5/month** ✅ |

**Production costs**: ~$15-45/month with 512MB Lambda, X-Ray enabled, 90-day logs

See **COST_OPTIMIZATION.md** for detailed breakdown and tips.

## Compliance and Security

### Data Residency
- All data stored in **ca-central-1** (Canada)
- Complies with Canadian privacy law requirements (Requirement 16.1)

### Encryption
- **At Rest**: All DynamoDB tables, SQS queues, SNS topics, CloudWatch Logs
- **In Transit**: TLS 1.2+ for all communications

### Audit Trail
- Position updates: 7-year retention (2555 days)
- Point-in-Time Recovery enabled
- Tamper-resistant DynamoDB table

### Authentication & Authorization
- JWT-based authentication via Cognito
- Three permission groups (readers, updaters, managers)
- User identity propagated to all API calls

## Multi-Environment Support

### Development (dev)
- Stack: `dev-vvfgeofleet-agentcore`
- Log Level: DEBUG
- Log Retention: 7 days
- Audit Retention: 30 days
- CORS: localhost origins
- Purpose: Active development and testing

### Staging (staging)
- Stack: `staging-vvfgeofleet-agentcore`
- Log Level: INFO
- Log Retention: 30 days
- Audit Retention: 365 days
- CORS: staging domain
- Purpose: Pre-production validation

### Production (production)
- Stack: `prod-vvfgeofleet-agentcore`
- Log Level: INFO
- Log Retention: 90 days
- Audit Retention: 2555 days (7 years)
- CORS: production domain
- Point-in-Time Recovery: Enabled on all tables
- Purpose: Live production system

## Quick Start

### Install Dependencies
```bash
cd infrastructure/sam
make install
```

### Validate Template
```bash
make validate
```

### Deploy to Development
```bash
make deploy-dev
```

### View Outputs
```bash
make outputs
```

### Test Locally
```bash
make test-local-auth
make test-local-action
```

### Clean Build Artifacts
```bash
make clean
```

## Requirements Validation

This infrastructure satisfies the following requirements:

| Requirement | Description | Implementation |
|-------------|-------------|----------------|
| 15 | Model Configuration and Determinism | Version-controlled SAM templates, pinned configurations |
| 19 | Maintainability | Modular structure, easy to add new endpoints |
| NFR-25 | Infrastructure as Code | Complete AWS SAM implementation |
| NFR-27 | Version Control | All templates in Git, rollback support |
| 16.1 | Data Residency | ca-central-1 region for all resources |
| 8 | Audit Logging | Dedicated DynamoDB table with 7-year retention |
| 12 | Security | Encryption at rest and in transit, KMS keys |
| 4 | Authorization | Cognito with permission groups |
| 10 | Rate Limiting | DynamoDB table with TTL and GSI |
| 7 | Idempotency | Dedicated cache table with 5-min TTL |

## Next Steps

1. **Task 1.2**: Implement Lambda function code
   - Authorization logic (JWT validation)
   - Action Group logic (API calls, rate limits)
   - Handoff Processor logic (notifications)

2. **Task 1.3**: Configure AWS Bedrock Agent
   - Create Bedrock Agent
   - Define tool schemas
   - Configure action groups

3. **Task 1.4**: Set up API Gateway routes
   - Define endpoints
   - Configure request/response mappings
   - Set up CORS

4. **Task 1.5**: Configure monitoring
   - CloudWatch dashboards
   - Alarms and alerts
   - Cost monitoring

5. **Testing**: Deploy to dev and validate functionality

## Documentation References

- **Main README**: Setup and deployment instructions
- **DEPLOYMENT.md**: Detailed deployment procedures and troubleshooting
- **CHANGELOG.md**: Infrastructure version history
- **Design Document**: `../../.kiro/specs/vvfgeofleet-agentcore-wrapper/design.md`
- **Requirements**: `../../.kiro/specs/vvfgeofleet-agentcore-wrapper/requirements.md`

## Support

**Contact**: olivia-dru@example.com  
**Project**: VVFGeoFleet AgentCore Wrapper  
**Repository**: vvfgeofleet  
**License**: AGPL-3.0

## Notes

- SAM CLI required for deployment (install with `brew install aws-sam-cli`)
- AWS credentials must be configured for account 887826233682
- Lambda functions are placeholders - implementation in subsequent tasks
- Bedrock Agent configuration not included (requires separate setup)
- Cost estimates based on minimal usage (experimental deployment)
