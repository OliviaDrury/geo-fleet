# Deployment Guide - VVFGeoFleet AgentCore Wrapper

This guide provides step-by-step instructions for deploying the VVFGeoFleet AgentCore Wrapper infrastructure to AWS.

## Table of Contents

1. [Prerequisites](#prerequisites)
2. [Initial Setup](#initial-setup)
3. [Development Deployment](#development-deployment)
4. [Staging Deployment](#staging-deployment)
5. [Production Deployment](#production-deployment)
6. [Post-Deployment Configuration](#post-deployment-configuration)
7. [Rollback Procedures](#rollback-procedures)
8. [Troubleshooting](#troubleshooting)

## Prerequisites

### Required Tools

- **AWS CLI** v2.x or higher
- **AWS SAM CLI** v1.100.0 or higher
- **Node.js** v20.x
- **Docker** (for local testing)
- **Make** (optional, for convenience commands)

### AWS Account Setup

1. **AWS Account**: 887826233682
2. **Region**: ca-central-1 (Canada Central - for data residency)
3. **IAM Permissions**: Deploy user/role needs:
   - CloudFormation full access
   - Lambda full access
   - DynamoDB full access
   - API Gateway full access
   - SQS full access
   - SNS full access
   - Cognito full access
   - IAM role creation
   - KMS key management
   - CloudWatch Logs management

### Configure AWS Credentials

```bash
# Configure AWS CLI
aws configure

# Verify configuration
aws sts get-caller-identity
aws s3 ls  # Should list S3 buckets in your account
```

## Initial Setup

### 1. Clone and Navigate to Infrastructure

```bash
cd /Users/oliviadrury/Documents/Workspace/vvfgeofleet/infrastructure/sam
```

### 2. Install Lambda Dependencies

```bash
# Option 1: Using Make
make install

# Option 2: Manual installation
cd functions/authorization && npm install && cd ../..
cd functions/action-group && npm install && cd ../..
cd functions/handoff-processor && npm install && cd ../..
```

### 3. Validate Template

```bash
# Option 1: Using Make
make validate

# Option 2: Direct SAM command
sam validate
```

Expected output:
```
/path/to/template.yaml is a valid SAM Template
```

### 4. Review Configuration

Edit `samconfig.toml` and verify:
- Email addresses for notifications
- CORS origins for your frontend
- Log retention periods
- Legacy API endpoints

## Development Deployment

### Step 1: Build

```bash
# Using Make
make build

# Or directly
sam build
```

### Step 2: Deploy

```bash
# Using Make
make deploy-dev

# Or directly
sam deploy --config-env dev
```

### Step 3: Confirm Changeset

SAM will display a changeset preview. Review the resources being created:
- 5 DynamoDB tables
- 3 Lambda functions
- 1 API Gateway
- 2 SQS queues
- 2 SNS topics
- Cognito User Pool (optional)
- CloudWatch Log Groups

Type `y` to confirm deployment.

### Step 4: Monitor Deployment

The deployment typically takes 3-5 minutes. Watch for:
- Stack status: `CREATE_IN_PROGRESS` → `CREATE_COMPLETE`
- Any errors or warnings

### Step 5: Verify Deployment

```bash
# View stack outputs
make outputs

# Or directly
aws cloudformation describe-stacks \
  --stack-name dev-vvfgeofleet-agentcore \
  --query 'Stacks[0].Outputs' \
  --output table \
  --region ca-central-1
```

Expected outputs:
- API URL
- DynamoDB table names
- Lambda function ARNs
- Cognito User Pool ID

## Staging Deployment

### Prerequisites
- Dev deployment successful and tested
- Code changes merged to `staging` branch (if using git flow)

### Deploy

```bash
make deploy-staging

# Or
sam deploy --config-env staging
```

### Key Differences from Dev

- Stack name: `staging-vvfgeofleet-agentcore`
- Longer log retention (30 days)
- Production-like settings
- Different CORS origins

## Production Deployment

### Prerequisites
- Staging deployment successful
- All tests passing
- Stakeholder approval obtained
- Backup plan ready

### Pre-Deployment Checklist

- [ ] Code reviewed and approved
- [ ] Golden test set passes (80%+ success rate)
- [ ] Security testing completed
- [ ] Load testing completed
- [ ] Audit log retention verified (7 years = 2555 days)
- [ ] Notification email confirmed
- [ ] Rollback plan documented
- [ ] On-call engineer available

### Deploy

```bash
make deploy-production

# Or
sam deploy --config-env production
```

You'll be prompted for confirmation before proceeding.

### Post-Deployment Verification

1. **Check API Health**
   ```bash
   curl https://[API-URL]/health
   ```

2. **Monitor CloudWatch Logs**
   ```bash
   make logs-auth
   ```

3. **Test a Simple Query**
   ```bash
   curl -X POST https://[API-URL]/chat \
     -H "Authorization: Bearer [JWT]" \
     -H "Content-Type: application/json" \
     -d '{"message": "Show me fleet status"}'
   ```

4. **Check DynamoDB Tables**
   ```bash
   aws dynamodb describe-table \
     --table-name production-AgentSessions \
     --region ca-central-1
   ```

## Post-Deployment Configuration

### 1. Confirm SNS Email Subscription

After first deployment:
1. Check email: `olivia-dru@example.com`
2. Find AWS SNS subscription confirmation email
3. Click the confirmation link

### 2. Create Initial Users

```bash
# Get User Pool ID from outputs
USER_POOL_ID=$(aws cloudformation describe-stacks \
  --stack-name dev-vvfgeofleet-agentcore \
  --query 'Stacks[0].Outputs[?OutputKey==`UserPoolId`].OutputValue' \
  --output text \
  --region ca-central-1)

# Create user
aws cognito-idp admin-create-user \
  --user-pool-id $USER_POOL_ID \
  --username user@example.com \
  --user-attributes Name=email,Value=user@example.com \
  --temporary-password 'TempPassword123!' \
  --region ca-central-1

# Add to fleet_readers group
aws cognito-idp admin-add-user-to-group \
  --user-pool-id $USER_POOL_ID \
  --username user@example.com \
  --group-name fleet_readers \
  --region ca-central-1
```

### 3. Configure CloudWatch Alarms

(To be implemented in subsequent tasks)

### 4. Set Up Cost Monitoring

```bash
# Enable AWS Cost Explorer (if not already enabled)
# Then create budget alerts via AWS Console or CLI
```

## Rollback Procedures

### Rollback to Previous Version

If issues occur after deployment:

```bash
# Option 1: Redeploy previous version
git checkout [previous-commit]
sam deploy --config-env production

# Option 2: Use CloudFormation to rollback
aws cloudformation cancel-update-stack \
  --stack-name prod-vvfgeofleet-agentcore \
  --region ca-central-1
```

### Emergency Rollback (< 10 minutes target)

1. **Stop incoming traffic**
   ```bash
   # Disable API Gateway stage
   aws apigateway update-stage \
     --rest-api-id [API-ID] \
     --stage-name production \
     --patch-operations op=replace,path=/deploymentId,value=[previous-deployment-id]
   ```

2. **Redeploy previous version**
   ```bash
   git checkout [previous-stable-commit]
   sam deploy --config-env production --no-confirm-changeset
   ```

3. **Verify rollback**
   ```bash
   # Test health endpoint
   curl https://[API-URL]/health
   
   # Check Lambda versions
   aws lambda get-function --function-name prod-AgentCore-ActionGroup
   ```

### Data Recovery

If data loss occurs:

1. **Restore from Point-in-Time Recovery** (DynamoDB)
   ```bash
   aws dynamodb restore-table-to-point-in-time \
     --source-table-name production-AuditLog \
     --target-table-name production-AuditLog-restored \
     --restore-date-time [timestamp] \
     --region ca-central-1
   ```

2. **Restore from DynamoDB Streams** (if configured)

## Troubleshooting

### Deployment Fails: "Stack already exists"

```bash
# If stack exists in failed state, delete it
aws cloudformation delete-stack \
  --stack-name dev-vvfgeofleet-agentcore \
  --region ca-central-1

# Wait for deletion
aws cloudformation wait stack-delete-complete \
  --stack-name dev-vvfgeofleet-agentcore \
  --region ca-central-1

# Retry deployment
make deploy-dev
```

### Deployment Fails: "Insufficient Permissions"

Ensure your IAM user/role has all required permissions (see Prerequisites).

```bash
# Check current identity
aws sts get-caller-identity

# Test specific permission
aws dynamodb list-tables --region ca-central-1
```

### Lambda Function Times Out

1. **Increase timeout in template.yaml**
   ```yaml
   Globals:
     Function:
       Timeout: 60  # Increase from 30
   ```

2. **Redeploy**
   ```bash
   sam deploy --config-env dev
   ```

### DynamoDB Throttling

If you see throttling errors:

1. **Check CloudWatch metrics**
   ```bash
   aws cloudwatch get-metric-statistics \
     --namespace AWS/DynamoDB \
     --metric-name ConsumedReadCapacityUnits \
     --dimensions Name=TableName,Value=dev-AgentSessions \
     --start-time 2024-12-26T00:00:00Z \
     --end-time 2024-12-26T23:59:59Z \
     --period 3600 \
     --statistics Average \
     --region ca-central-1
   ```

2. **Tables use PAY_PER_REQUEST** - no provisioned capacity to adjust

3. **Implement exponential backoff** in Lambda code

### Stack Stuck in UPDATE_ROLLBACK_FAILED

```bash
# Continue rollback
aws cloudformation continue-update-rollback \
  --stack-name dev-vvfgeofleet-agentcore \
  --region ca-central-1

# If that fails, delete and recreate
aws cloudformation delete-stack \
  --stack-name dev-vvfgeofleet-agentcore \
  --region ca-central-1
```

### Cost Exceeds Budget

1. **Review CloudWatch Logs retention**
   - Reduce retention periods for non-production

2. **Check DynamoDB usage**
   ```bash
   # View table metrics
   aws dynamodb describe-table \
     --table-name dev-AgentSessions \
     --region ca-central-1
   ```

3. **Review Lambda invocations**
   ```bash
   aws cloudwatch get-metric-statistics \
     --namespace AWS/Lambda \
     --metric-name Invocations \
     --dimensions Name=FunctionName,Value=dev-AgentCore-ActionGroup \
     --start-time 2024-12-01T00:00:00Z \
     --end-time 2024-12-31T23:59:59Z \
     --period 86400 \
     --statistics Sum \
     --region ca-central-1
   ```

## Monitoring Post-Deployment

### Key Metrics to Watch

1. **Lambda Errors**
   ```bash
   aws cloudwatch get-metric-statistics \
     --namespace AWS/Lambda \
     --metric-name Errors \
     --dimensions Name=FunctionName,Value=dev-AgentCore-ActionGroup \
     --start-time [start] \
     --end-time [end] \
     --period 300 \
     --statistics Sum \
     --region ca-central-1
   ```

2. **API Gateway Latency**
   ```bash
   aws cloudwatch get-metric-statistics \
     --namespace AWS/ApiGateway \
     --metric-name Latency \
     --dimensions Name=ApiName,Value=dev-AgentCore-API \
     --start-time [start] \
     --end-time [end] \
     --period 300 \
     --statistics Average \
     --region ca-central-1
   ```

3. **DynamoDB Throttles**
   ```bash
   aws cloudwatch get-metric-statistics \
     --namespace AWS/DynamoDB \
     --metric-name UserErrors \
     --dimensions Name=TableName,Value=dev-RateLimits \
     --start-time [start] \
     --end-time [end] \
     --period 300 \
     --statistics Sum \
     --region ca-central-1
   ```

## Support

For deployment issues:
- Contact: olivia-dru@example.com
- Review: [Design Document](../../.kiro/specs/vvfgeofleet-agentcore-wrapper/design.md)
- Check: [AWS SAM Troubleshooting](https://docs.aws.amazon.com/serverless-application-model/latest/developerguide/sam-cli-troubleshooting.html)
