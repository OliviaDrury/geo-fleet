# VVFGeoFleet AgentCore Wrapper - AWS SAM Infrastructure

This directory contains the Infrastructure as Code (IaC) for the VVFGeoFleet AgentCore Wrapper using AWS SAM (Serverless Application Model).

## Overview

The infrastructure provides:
- **DynamoDB Tables**: Sessions, rate limits, audit logs, idempotency cache, handoff tracking
- **Lambda Functions**: Authorization, Action Group, Handoff Processor
- **API Gateway**: REST API with Cognito authorization
- **SQS Queues**: FIFO queues for handoff processing with DLQ
- **SNS Topics**: User and fleet manager notifications
- **Cognito User Pool**: User authentication and authorization (optional)
- **CloudWatch**: Log groups with AWS-managed encryption and retention policies

**💰 Cost-Optimized**: Dev/test environment configured to stay **under $5/month**. See [COST_OPTIMIZATION.md](COST_OPTIMIZATION.md) for details.

## Prerequisites

1. **AWS CLI** configured with credentials for account `887826233682`
   ```bash
   aws configure
   ```

2. **AWS SAM CLI** installed
   ```bash
   # macOS
   brew install aws-sam-cli
   
   # Verify installation
   sam --version
   ```

3. **Node.js** 20.x for Lambda functions
   ```bash
   node --version  # Should be v20.x
   ```

4. **Docker** (for local testing with SAM Local)
   ```bash
   docker --version
   ```

## Project Structure

```
infrastructure/sam/
├── template.yaml              # Main SAM template
├── samconfig.toml             # Environment-specific configurations
├── functions/
│   ├── authorization/         # JWT validation and user context injection
│   │   ├── index.js
│   │   └── package.json
│   ├── action-group/          # API call execution and rate limiting
│   │   ├── index.js
│   │   └── package.json
│   └── handoff-processor/     # Handoff queue processing
│       ├── index.js
│       └── package.json
├── README.md                  # This file
└── .gitignore                 # Git ignore patterns
```

## Configuration

### Environment Parameters

The infrastructure supports three environments: `dev`, `staging`, and `production`.

Key parameters configured in `samconfig.toml`:
- **Environment**: dev | staging | production
- **Region**: ca-central-1 (Canada - for data residency compliance)
- **LegacyAPIEndpoint**: URL of the existing VVFGeoFleet API
- **LogLevel**: DEBUG | INFO | WARN | ERROR
- **AllowedOrigins**: CORS configuration for frontend
- **NotificationEmail**: Email for fleet manager notifications
- **Log Retention**: Different retention periods per environment

### Cost Optimization

This infrastructure is **optimized for minimal cost** (experimental/proof-of-concept):
- **DynamoDB**: PAY_PER_REQUEST billing (no provisioned capacity)
- **Lambda**: 512MB memory, ARM64 (Graviton2) architecture
- **ElastiCache**: Disabled (using DynamoDB for idempotency cache)
- **CloudWatch Logs**: Short retention (7-90 days, except audit logs)
- **API Gateway**: REST API (not using private endpoints)

## Deployment

### 1. Build Lambda Functions

Install dependencies for each function:

```bash
cd functions/authorization && npm install && cd ../..
cd functions/action-group && npm install && cd ../..
cd functions/handoff-processor && npm install && cd ../..
```

Build the SAM application:

```bash
sam build
```

### 2. Deploy to Development

```bash
sam deploy --config-env dev
```

This will:
- Create/update the CloudFormation stack `dev-vvfgeofleet-agentcore`
- Deploy all resources to `ca-central-1` region
- Show a changeset for review before applying

### 3. Deploy to Staging

```bash
sam deploy --config-env staging
```

### 4. Deploy to Production

```bash
sam deploy --config-env production
```

**Important**: Production deployments have:
- 7-year audit log retention (2555 days)
- Point-in-time recovery enabled on critical tables
- Stricter CORS origins

## First-Time Setup

### Create Cognito User Pool (if not using existing)

The template will create a new Cognito User Pool if `CognitoUserPoolId` parameter is empty (default).

To use an existing user pool, override the parameter:

```bash
sam deploy --config-env dev \
  --parameter-overrides CognitoUserPoolId=ca-central-1_XXXXXXXXX
```

### Configure SNS Email Subscription

After first deployment, confirm the SNS email subscription:
1. Check the email inbox for `olivia-dru@example.com`
2. Click the confirmation link in the AWS SNS subscription email

### Create Initial Users

Add users to the Cognito User Pool and assign to groups:

```bash
# Set variables
USER_POOL_ID=$(aws cloudformation describe-stacks \
  --stack-name dev-vvfgeofleet-agentcore \
  --query 'Stacks[0].Outputs[?OutputKey==`UserPoolId`].OutputValue' \
  --output text \
  --region ca-central-1)

# Create a user
aws cognito-idp admin-create-user \
  --user-pool-id $USER_POOL_ID \
  --username user@example.com \
  --user-attributes Name=email,Value=user@example.com \
  --temporary-password 'TempPassword123!' \
  --region ca-central-1

# Add user to fleet_readers group
aws cognito-idp admin-add-user-to-group \
  --user-pool-id $USER_POOL_ID \
  --username user@example.com \
  --group-name fleet_readers \
  --region ca-central-1

# For position update permissions, add to position_updaters
aws cognito-idp admin-add-user-to-group \
  --user-pool-id $USER_POOL_ID \
  --username user@example.com \
  --group-name position_updaters \
  --region ca-central-1
```

## Local Testing

SAM CLI provides local testing capabilities:

### Invoke Lambda Function Locally

```bash
# Test Authorization function
sam local invoke AuthorizationFunction \
  --event events/auth-event.json \
  --env-vars local-env.json

# Test Action Group function
sam local invoke ActionGroupFunction \
  --event events/action-group-event.json
```

### Start API Gateway Locally

```bash
sam local start-api --port 3001
```

Then test with curl:
```bash
curl http://localhost:3001/chat -X POST -H "Content-Type: application/json" \
  -d '{"message": "Where is vehicle APS.12345?"}'
```

## Monitoring and Logs

### View CloudWatch Logs

```bash
# Authorization function logs
sam logs --stack-name dev-vvfgeofleet-agentcore \
  --name AuthorizationFunction \
  --tail

# Action Group function logs
sam logs --stack-name dev-vvfgeofleet-agentcore \
  --name ActionGroupFunction \
  --tail
```

### View Stack Outputs

```bash
aws cloudformation describe-stacks \
  --stack-name dev-vvfgeofleet-agentcore \
  --query 'Stacks[0].Outputs' \
  --output table \
  --region ca-central-1
```

### Check DynamoDB Tables

```bash
# List all tables
aws dynamodb list-tables --region ca-central-1

# Describe specific table
aws dynamodb describe-table \
  --table-name dev-AgentSessions \
  --region ca-central-1
```

## Cleanup

To delete all resources (use with caution):

```bash
sam delete --stack-name dev-vvfgeofleet-agentcore --region ca-central-1
```

**Note**: This will delete:
- All DynamoDB tables (and their data)
- Lambda functions
- API Gateway
- SQS queues
- SNS topics
- CloudWatch log groups
- Cognito User Pool (if created by this stack)

Audit logs with Point-in-Time Recovery enabled may allow data restoration within 35 days.

## Troubleshooting

### SAM Build Fails

```bash
# Clean build artifacts
rm -rf .aws-sam

# Rebuild
sam build --use-container
```

### Deployment Fails with Permission Errors

Ensure your AWS credentials have the following permissions:
- CloudFormation: Full access
- DynamoDB: Create tables, manage indexes
- Lambda: Create functions, manage policies
- IAM: Create roles and policies
- API Gateway: Create APIs
- SQS: Create queues
- SNS: Create topics
- Cognito: Create user pools (if applicable)
- CloudWatch: Create log groups
- KMS: Create keys

### Stack Stuck in UPDATE_ROLLBACK_FAILED

```bash
# Continue rollback
aws cloudformation continue-update-rollback \
  --stack-name dev-vvfgeofleet-agentcore \
  --region ca-central-1
```

## Security Considerations

1. **Encryption**: All data encrypted at rest (DynamoDB, SQS, SNS, CloudWatch Logs)
2. **TLS**: All communication uses TLS 1.2+
3. **IAM**: Least-privilege policies for Lambda execution roles
4. **Audit Logs**: Point-in-Time Recovery enabled for compliance
5. **Secrets**: Store sensitive values in AWS Secrets Manager (not in template)

## Next Steps

1. **Task 1.2**: Implement Lambda function code
2. **Task 1.3**: Configure AWS Bedrock Agent
3. **Task 1.4**: Set up API Gateway routes
4. **Task 1.5**: Configure monitoring dashboards

## References

- [AWS SAM Documentation](https://docs.aws.amazon.com/serverless-application-model/)
- [Design Document](../../.kiro/specs/vvfgeofleet-agentcore-wrapper/design.md)
- [Requirements Document](../../.kiro/specs/vvfgeofleet-agentcore-wrapper/requirements.md)
- [API Catalog](../../API_CATALOG.md)

## Support

For questions or issues, contact: olivia-dru@example.com
