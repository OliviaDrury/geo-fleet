# VVFGeoFleet AgentCore Wrapper - AWS SAM Infrastructure

Natural language interface to the VVFGeoFleet vehicle tracking API using AWS Bedrock AgentCore with Claude 3.5 Sonnet.

## Architecture Overview

This AWS SAM application deploys:

- **3 TypeScript/Node.js Lambda Functions:**
  - `Authorizer`: JWT validation and user context enrichment
  - `Action Group`: AgentCore tool execution and Legacy API integration
  - `Handoff Processor`: Escalation queue processing and notifications

- **5 DynamoDB Tables:**
  - `SessionsTable`: Conversation state (30-min TTL)
  - `RateLimitsTable`: Per-user rate limit tracking
  - `AuditLogTable`: Tamper-resistant audit trail (7-year retention)
  - `IdempotencyKeysTable`: Position update deduplication (5-min TTL)
  - `HandoffTable`: Human escalation queue

- **API Gateway REST API** with Cognito authorization
- **SQS FIFO Queue** for handoff processing
- **SNS Topics** for user and fleet manager notifications
- **Cognito User Pool** for authentication (optional - can use existing)
- **CloudWatch** log groups, alarms, and dashboards

## Requirements

- **AWS CLI** v2.x or later
- **AWS SAM CLI** v1.100.0 or later
- **Node.js** v20.x or later
- **npm** v10.x or later
- **TypeScript** v5.x or later
- **AWS Account**: 887826233682
- **Region**: ca-central-1 (Canada)

## Setup Instructions

### 1. Install Dependencies

Install root dependencies and all function dependencies:

```bash
npm install
npm run install:all
```

### 2. Configure Environment

Edit `samconfig.toml` to set environment-specific parameters:

```toml
[dev.deploy.parameters]
parameter_overrides = [
    "Environment=dev",
    "LogLevel=DEBUG",
    "LegacyAPIEndpoint=https://test-api.vvfgeofleet.example.com",
    "AllowedOrigins=*"
]
```

### 3. Build Lambda Functions

Build all TypeScript Lambda functions:

```bash
npm run build
```

Or build individually:

```bash
npm run build:authorizer
npm run build:action-group
npm run build:handoff-processor
```

### 4. Validate SAM Template

Validate the CloudFormation template:

```bash
sam validate
```

Or use npm script:

```bash
npm run sam:validate
```

### 5. Build SAM Application

Build the SAM application (compiles functions and prepares for deployment):

```bash
sam build --config-env dev
```

Or use npm script:

```bash
npm run sam:build
```

## Deployment

### Development Environment

Deploy to development with auto-confirm (no changeset prompt):

```bash
sam deploy --config-env dev --no-confirm-changeset
```

Or use npm script:

```bash
npm run sam:deploy:dev
```

### Staging Environment

Deploy to staging with changeset confirmation:

```bash
sam deploy --config-env staging
```

Or use npm script:

```bash
npm run sam:deploy:staging
```

### Production Environment

Deploy to production with changeset confirmation and rollback on failure:

```bash
sam deploy --config-env production
```

Or use npm script:

```bash
npm run sam:deploy:production
```

## Local Development

### Start Local API Gateway

Run API Gateway locally (requires Docker):

```bash
sam local start-api --config-env dev
```

Or use npm script:

```bash
npm run sam:local
```

The API will be available at `http://localhost:3000`

### Invoke Function Locally

Invoke a specific function with test event:

```bash
sam local invoke AuthorizerFunction --event events/auth-event.json
```

### Watch Mode

Enable auto-rebuild on file changes:

```bash
npm run watch  # In one terminal
sam sync --watch --config-env dev  # In another terminal
```

## Testing

### Run All Tests

```bash
npm test
```

### Run Tests by Function

```bash
npm run test:authorizer
npm run test:action-group
npm run test:handoff-processor
```

### Test Coverage

Coverage reports are generated in `functions/*/coverage/`

Target: 80% line coverage (enforced by Jest)

### Linting

```bash
npm run lint
```

## Monitoring

### View CloudWatch Logs

Tail logs for all functions:

```bash
sam logs --stack-name dev-vvfgeofleet-agentcore --tail
```

Or use npm script:

```bash
npm run sam:logs
```

Tail specific function:

```bash
sam logs --name ActionGroupFunction --stack-name dev-vvfgeofleet-agentcore --tail
```

### CloudWatch Dashboards

After deployment, view dashboards in AWS Console:
- `${Environment}-AgentCore-UserExperience`: Request success rate, latency, clarification rate
- `${Environment}-AgentCore-SystemHealth`: Lambda errors, API throttling, cost per request
- `${Environment}-AgentCore-Security`: Unauthorized attempts, rate limit violations

## Stack Outputs

After deployment, retrieve stack outputs:

```bash
aws cloudformation describe-stacks \
  --stack-name dev-vvfgeofleet-agentcore \
  --region ca-central-1 \
  --query 'Stacks[0].Outputs'
```

Key outputs:
- `ApiEndpoint`: API Gateway endpoint URL
- `UserPoolId`: Cognito User Pool ID
- `UserPoolClientId`: Cognito User Pool Client ID
- `ActionGroupFunctionArn`: Action Group Lambda ARN (for AgentCore configuration)

## Cost Optimization

This project uses **minimal cost tier** configuration:

- **DynamoDB**: PAY_PER_REQUEST billing (no provisioned capacity)
- **Lambda**: 256-512 MB memory, ARM64 architecture
- **CloudWatch**: 7-day retention (dev), 30-day (production)
- **ElastiCache**: DISABLED (using DynamoDB for idempotency)
- **API Gateway**: REST API (cheaper than HTTP API for this use case)

Estimated cost for **50 concurrent users**: $20-50/month (excluding Bedrock API calls)

## Project Structure

```
infrastructure/vvfgeofleet-agentcore-sam/
├── template.yaml                 # SAM CloudFormation template
├── samconfig.toml               # Environment-specific deployment config
├── package.json                 # Root package with build scripts
├── tsconfig.json                # Shared TypeScript configuration
├── README.md                    # This file
├── .gitignore                   # Git ignore patterns
│
├── functions/
│   ├── authorizer/
│   │   ├── src/
│   │   │   └── index.ts        # JWT authorizer handler
│   │   ├── package.json
│   │   ├── tsconfig.json
│   │   └── jest.config.js
│   │
│   ├── action-group/
│   │   ├── src/
│   │   │   └── index.ts        # Action group handler
│   │   ├── package.json
│   │   ├── tsconfig.json
│   │   └── jest.config.js
│   │
│   └── handoff-processor/
│       ├── src/
│       │   └── index.ts        # Handoff processor handler
│       ├── package.json
│       ├── tsconfig.json
│       └── jest.config.js
│
└── events/                      # Test event payloads (create as needed)
    ├── auth-event.json
    ├── action-group-event.json
    └── handoff-event.json
```

## Environment Variables

Lambda functions receive these environment variables from SAM template:

**All Functions:**
- `NODE_ENV`: Environment name (dev/staging/production)
- `LOG_LEVEL`: Log level (DEBUG/INFO/WARN/ERROR)

**Authorizer Function:**
- `USER_POOL_ID`: Cognito User Pool ID
- `SESSIONS_TABLE`: DynamoDB Sessions table name

**Action Group Function:**
- `LEGACY_API_ENDPOINT`: VVFGeoFleet Legacy API base URL
- `RATE_LIMITS_TABLE`: DynamoDB RateLimits table name
- `AUDIT_LOG_TABLE`: DynamoDB AuditLog table name
- `IDEMPOTENCY_TABLE`: DynamoDB IdempotencyKeys table name
- `HANDOFF_QUEUE_URL`: SQS Handoff Queue URL
- `ENVIRONMENT`: Environment name

**Handoff Processor Function:**
- `HANDOFF_TABLE`: DynamoDB HandoffTable table name
- `USER_NOTIFICATION_TOPIC`: SNS User Notification Topic ARN
- `FLEET_MANAGER_TOPIC`: SNS Fleet Manager Topic ARN

## Cleanup

Delete the CloudFormation stack:

```bash
aws cloudformation delete-stack \
  --stack-name dev-vvfgeofleet-agentcore \
  --region ca-central-1
```

Or use SAM CLI:

```bash
sam delete --stack-name dev-vvfgeofleet-agentcore --region ca-central-1
```

**Warning:** This will delete all resources including DynamoDB tables and their data.

## Troubleshooting

### Build Errors

If TypeScript compilation fails:

```bash
npm run clean
npm run install:all
npm run build
```

### Deployment Errors

Check CloudFormation events:

```bash
aws cloudformation describe-stack-events \
  --stack-name dev-vvfgeofleet-agentcore \
  --region ca-central-1 \
  --max-items 20
```

### Lambda Errors

View function logs:

```bash
sam logs --name ActionGroupFunction \
  --stack-name dev-vvfgeofleet-agentcore \
  --tail
```

### Permission Errors

Ensure your AWS credentials have permissions for:
- CloudFormation (create/update/delete stacks)
- Lambda (create/update functions)
- DynamoDB (create tables)
- API Gateway (create APIs)
- IAM (create roles and policies)
- S3 (upload deployment artifacts)
- Cognito (create user pools)
- SQS (create queues)
- SNS (create topics)

## Next Steps

After successful deployment:

1. **Configure Cognito Users**: Create test users and assign to permission groups
2. **Implement Lambda Functions**: Replace placeholder code with actual implementation
3. **Configure AWS Bedrock AgentCore**: Use `ActionGroupFunctionArn` output
4. **Set up SNS Subscriptions**: Subscribe email addresses to notification topics
5. **Run Integration Tests**: Test end-to-end with golden test set
6. **Configure CloudWatch Alarms**: Set up PagerDuty/email notifications
7. **Review IAM Policies**: Ensure least-privilege access

## References

- **Requirements**: `../../.kiro/specs/vvfgeofleet-agentcore-wrapper/requirements.md`
- **Design**: `../../.kiro/specs/vvfgeofleet-agentcore-wrapper/design.md`
- **API Catalog**: `../../API_CATALOG.md`
- **AWS SAM Documentation**: https://docs.aws.amazon.com/serverless-application-model/
- **TypeScript Lambda Guide**: https://docs.aws.amazon.com/lambda/latest/dg/lambda-typescript.html

## Support

For issues or questions, contact: olivia-dru@example.com

## License

PROPRIETARY - Internal use only
