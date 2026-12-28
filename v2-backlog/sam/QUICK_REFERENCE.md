# Quick Reference - VVFGeoFleet AgentCore Infrastructure

## Common Commands

### Deployment
```bash
# Development
make deploy-dev

# Staging
make deploy-staging

# Production
make deploy-production
```

### Build & Validate
```bash
# Install dependencies
make install

# Build SAM app
make build

# Validate template
make validate

# Validate project structure
./scripts/validate-structure.sh
```

### Monitoring
```bash
# View stack outputs
make outputs

# Tail logs (dev)
make logs-auth        # Authorization function
make logs-action      # Action Group function
make logs-handoff     # Handoff Processor function

# Describe stack
make describe-stack
```

### Local Testing
```bash
# Test Lambda functions locally
make test-local-auth
make test-local-action
make test-local-handoff

# Start API locally
make start-api        # Runs on port 3001
```

### Cleanup
```bash
# Remove build artifacts
make clean

# Delete dev stack (DANGEROUS)
make delete-dev

# Delete staging stack (DANGEROUS)
make delete-staging
```

## Key Resources

### DynamoDB Tables
| Table | Purpose | TTL |
|-------|---------|-----|
| `{env}-AgentSessions` | Conversation state | 30 min |
| `{env}-RateLimits` | Rate limit tracking | 24 hours |
| `{env}-AuditLog` | Audit trail | None (position updates), 90 days (queries) |
| `{env}-IdempotencyKeys` | Deduplication | 5 min |
| `{env}-HandoffTable` | Escalated requests | 90 days |

### Lambda Functions
| Function | Purpose | Timeout |
|----------|---------|---------|
| `{env}-AgentCore-Authorization` | JWT validation | 30s |
| `{env}-AgentCore-ActionGroup` | API execution | 60s |
| `{env}-AgentCore-HandoffProcessor` | Handoff processing | 30s |

### Queues & Topics
- **Queue**: `{env}-AgentHandoffQueue.fifo`
- **DLQ**: `{env}-AgentHandoffQueue-DLQ.fifo`
- **User SNS**: `{env}-UserNotifications`
- **Manager SNS**: `{env}-FleetManagerNotifications`

## AWS CLI Quick Commands

### View Stack Status
```bash
aws cloudformation describe-stacks \
  --stack-name dev-vvfgeofleet-agentcore \
  --region ca-central-1 \
  --query 'Stacks[0].StackStatus' \
  --output text
```

### Get API URL
```bash
aws cloudformation describe-stacks \
  --stack-name dev-vvfgeofleet-agentcore \
  --region ca-central-1 \
  --query 'Stacks[0].Outputs[?OutputKey==`ApiUrl`].OutputValue' \
  --output text
```

### List DynamoDB Tables
```bash
aws dynamodb list-tables --region ca-central-1 | grep -E "(dev|staging|prod)-"
```

### Invoke Lambda Directly
```bash
aws lambda invoke \
  --function-name dev-AgentCore-Authorization \
  --payload file://events/auth-event.json \
  --region ca-central-1 \
  response.json
```

### Check CloudWatch Logs
```bash
aws logs tail /aws/lambda/dev-AgentCore-ActionGroup --follow --region ca-central-1
```

## Cognito User Management

### Create User
```bash
USER_POOL_ID="[from outputs]"

aws cognito-idp admin-create-user \
  --user-pool-id $USER_POOL_ID \
  --username user@example.com \
  --user-attributes Name=email,Value=user@example.com \
  --temporary-password 'TempPassword123!' \
  --region ca-central-1
```

### Add to Group
```bash
aws cognito-idp admin-add-user-to-group \
  --user-pool-id $USER_POOL_ID \
  --username user@example.com \
  --group-name fleet_readers \
  --region ca-central-1
```

### List Users in Group
```bash
aws cognito-idp list-users-in-group \
  --user-pool-id $USER_POOL_ID \
  --group-name fleet_readers \
  --region ca-central-1
```

## Environment Variables

### Key Environment Variables in Lambda
| Variable | Description |
|----------|-------------|
| `NODE_ENV` | Environment (dev/staging/production) |
| `AWS_ACCOUNT_ID` | AWS Account ID |
| `REGION` | AWS Region (ca-central-1) |
| `LOG_LEVEL` | Logging verbosity |
| `LEGACY_API_ENDPOINT` | Legacy API base URL |
| `SESSIONS_TABLE` | AgentSessions table name |
| `RATE_LIMITS_TABLE` | RateLimits table name |
| `AUDIT_LOG_TABLE` | AuditLog table name |
| `IDEMPOTENCY_TABLE` | IdempotencyKeys table name |
| `HANDOFF_QUEUE_URL` | SQS queue URL |
| `USER_POOL_ID` | Cognito User Pool ID |

## Cost Estimates (Low Usage)

| Resource | Monthly Cost |
|----------|--------------|
| DynamoDB (5 tables, PAY_PER_REQUEST) | $1-10 |
| Lambda (3 functions, 512MB ARM64) | $0-5 |
| API Gateway (REST) | $0-5 |
| SQS (2 FIFO queues) | $0-1 |
| SNS (2 topics) | $0-1 |
| CloudWatch Logs | $1-5 |
| KMS | $1 |
| **TOTAL** | **~$5-30** |

## Troubleshooting Quick Fixes

### Stack Stuck in UPDATE_ROLLBACK_FAILED
```bash
aws cloudformation continue-update-rollback \
  --stack-name dev-vvfgeofleet-agentcore \
  --region ca-central-1
```

### Lambda Function Not Found
```bash
# Check function exists
aws lambda get-function \
  --function-name dev-AgentCore-ActionGroup \
  --region ca-central-1
```

### DynamoDB Table Not Found
```bash
# List all tables
aws dynamodb list-tables --region ca-central-1
```

### SNS Subscription Not Confirmed
Check email and click confirmation link in AWS SNS email.

## File Locations

| File | Purpose |
|------|---------|
| `template.yaml` | Main SAM template |
| `samconfig.toml` | Deployment configuration |
| `README.md` | Setup guide |
| `DEPLOYMENT.md` | Deployment procedures |
| `PROJECT_SUMMARY.md` | Project overview |
| `Makefile` | Common commands |
| `functions/*/index.js` | Lambda code |
| `events/*.json` | Test events |
| `config/*-parameters.json` | Environment configs |

## Important Links

- **AWS Console**: https://ca-central-1.console.aws.amazon.com/
- **CloudFormation**: https://ca-central-1.console.aws.amazon.com/cloudformation/
- **DynamoDB**: https://ca-central-1.console.aws.amazon.com/dynamodbv2/
- **Lambda**: https://ca-central-1.console.aws.amazon.com/lambda/
- **API Gateway**: https://ca-central-1.console.aws.amazon.com/apigateway/
- **Cognito**: https://ca-central-1.console.aws.amazon.com/cognito/
- **CloudWatch**: https://ca-central-1.console.aws.amazon.com/cloudwatch/

## Support

**Email**: olivia-dru@example.com  
**Region**: ca-central-1  
**Account**: 887826233682
