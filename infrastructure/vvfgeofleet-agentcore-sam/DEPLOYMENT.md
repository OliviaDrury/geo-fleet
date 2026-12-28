# Deployment Guide - VVFGeoFleet AgentCore Wrapper

This guide covers deployment procedures for all environments.

## Prerequisites

### AWS Credentials

Configure AWS credentials with appropriate permissions:

```bash
aws configure --profile vvfgeofleet
```

Required permissions:
- CloudFormation (full access)
- Lambda (full access)
- DynamoDB (create tables)
- API Gateway (create APIs)
- IAM (create roles/policies)
- S3 (upload artifacts)
- Cognito (create user pools)
- SQS/SNS (create queues/topics)

### Verify Region

Confirm you're deploying to Canada region:

```bash
aws configure get region --profile vvfgeofleet
# Should output: ca-central-1
```

### Install Dependencies

```bash
make install
# or
npm install && npm run install:all
```

## First-Time Deployment

### Step 1: Configure Parameters

Edit `samconfig.toml` and update:

1. **Legacy API Endpoint** - Set the correct VVFGeoFleet API URL:
   ```toml
   "LegacyAPIEndpoint=https://your-actual-api.example.com"
   ```

2. **Allowed Origins** - Set CORS origins for your frontend:
   ```toml
   "AllowedOrigins=https://your-frontend.example.com"
   ```

3. **Cognito User Pool** (Optional) - If using existing Cognito:
   ```toml
   "CognitoUserPoolArn=arn:aws:cognito-idp:ca-central-1:887826233682:userpool/ca-central-1_XXXXX"
   ```

### Step 2: Validate Template

```bash
make validate
# or
sam validate
```

### Step 3: Build and Test

```bash
make build
make test
make lint
```

### Step 4: Deploy to Development

```bash
make deploy-dev
# or
sam build --config-env dev
sam deploy --config-env dev --no-confirm-changeset
```

**Expected output:**
```
Successfully created/updated stack - dev-vvfgeofleet-agentcore in ca-central-1
```

### Step 5: Verify Deployment

Check stack outputs:

```bash
make outputs
# or
aws cloudformation describe-stacks \
  --stack-name dev-vvfgeofleet-agentcore \
  --region ca-central-1 \
  --query 'Stacks[0].Outputs'
```

Test API endpoint:

```bash
curl -X GET "$(make outputs | grep ApiEndpoint | awk '{print $4}')/health"
```

### Step 6: Configure Cognito Users

Create test users (if using new User Pool):

```bash
# Get User Pool ID from stack outputs
USER_POOL_ID=$(aws cloudformation describe-stacks \
  --stack-name dev-vvfgeofleet-agentcore \
  --region ca-central-1 \
  --query 'Stacks[0].Outputs[?OutputKey==`UserPoolId`].OutputValue' \
  --output text)

# Create a test user
aws cognito-idp admin-create-user \
  --user-pool-id $USER_POOL_ID \
  --username test-user@example.com \
  --user-attributes Name=email,Value=test-user@example.com \
  --region ca-central-1

# Add user to fleet_readers group
aws cognito-idp admin-add-user-to-group \
  --user-pool-id $USER_POOL_ID \
  --username test-user@example.com \
  --group-name fleet_readers \
  --region ca-central-1
```

### Step 7: Configure SNS Subscriptions

Subscribe to notification topics:

```bash
# Get topic ARNs from stack outputs
USER_TOPIC=$(aws cloudformation describe-stacks \
  --stack-name dev-vvfgeofleet-agentcore \
  --region ca-central-1 \
  --query 'Stacks[0].Outputs[?OutputKey==`UserNotificationTopicArn`].OutputValue' \
  --output text)

FLEET_TOPIC=$(aws cloudformation describe-stacks \
  --stack-name dev-vvfgeofleet-agentcore \
  --region ca-central-1 \
  --query 'Stacks[0].Outputs[?OutputKey==`FleetManagerTopicArn`].OutputValue' \
  --output text)

# Subscribe email addresses
aws sns subscribe \
  --topic-arn $USER_TOPIC \
  --protocol email \
  --notification-endpoint user-notifications@example.com \
  --region ca-central-1

aws sns subscribe \
  --topic-arn $FLEET_TOPIC \
  --protocol email \
  --notification-endpoint fleet-manager@example.com \
  --region ca-central-1
```

Confirm subscriptions via email.

## Subsequent Deployments

### Development Updates

For rapid iteration:

```bash
# Quick deploy (skips tests)
make quick-deploy

# Full deploy (with tests)
make rebuild
make deploy-dev
```

### Code-Only Updates (No Infrastructure Changes)

Use SAM sync for fast code updates:

```bash
sam sync --config-env dev --watch
```

This watches for file changes and auto-deploys code without full CloudFormation updates.

## Staging Deployment

### Prerequisites

1. Successful dev deployment
2. All tests passing
3. Code review approved
4. Staging API endpoint configured

### Deploy to Staging

```bash
make deploy-staging
# or
sam build --config-env staging
sam deploy --config-env staging
```

**Review changeset** before confirming.

### Post-Deployment Validation

1. **Smoke Test**: Test critical paths
2. **Golden Test Set**: Run full UAT suite
3. **Load Test**: Verify performance under load
4. **Security Scan**: Run security tests

## Production Deployment

### Prerequisites

1. Successful staging deployment
2. Golden test set ≥80% success rate
3. Performance tests passed
4. Security review completed
5. Change approval from stakeholders

### Pre-Deployment Checklist

- [ ] Backup production DynamoDB tables (if applicable)
- [ ] Review CloudFormation changeset
- [ ] Schedule maintenance window (if needed)
- [ ] Notify stakeholders of deployment
- [ ] Prepare rollback plan

### Deploy to Production

```bash
make deploy-production
# or
sam build --config-env production
sam deploy --config-env production
```

**Carefully review changeset** before confirming.

### Post-Deployment Monitoring

Monitor for 30 minutes after deployment:

1. **CloudWatch Alarms**: Check no alarms triggered
2. **Error Rates**: Lambda errors should be <1%
3. **Latency**: P95 latency should be <3s
4. **API Gateway**: No 5xx responses

```bash
# Watch CloudWatch logs
aws logs tail /aws/lambda/production-AgentCore-ActionGroup --follow

# Check error metrics
aws cloudwatch get-metric-statistics \
  --namespace AWS/Lambda \
  --metric-name Errors \
  --dimensions Name=FunctionName,Value=production-AgentCore-ActionGroup \
  --start-time $(date -u -d '10 minutes ago' +%Y-%m-%dT%H:%M:%S) \
  --end-time $(date -u +%Y-%m-%dT%H:%M:%S) \
  --period 300 \
  --statistics Sum \
  --region ca-central-1
```

## Rollback Procedures

### Emergency Rollback

If critical issues detected, rollback immediately:

```bash
# Get previous stack version
aws cloudformation describe-stacks \
  --stack-name prod-vvfgeofleet-agentcore \
  --region ca-central-1

# Rollback to previous version
aws cloudformation cancel-update-stack \
  --stack-name prod-vvfgeofleet-agentcore \
  --region ca-central-1
```

Or redeploy previous version from Git:

```bash
# Checkout previous version
git checkout <previous-commit-hash>

# Deploy
sam build --config-env production
sam deploy --config-env production --no-confirm-changeset
```

### Partial Rollback (Code Only)

If only Lambda code has issues:

```bash
# Get previous function version
aws lambda list-versions-by-function \
  --function-name production-AgentCore-ActionGroup \
  --region ca-central-1

# Update alias to point to previous version
aws lambda update-alias \
  --function-name production-AgentCore-ActionGroup \
  --name live \
  --function-version <previous-version> \
  --region ca-central-1
```

## Monitoring and Alerting

### CloudWatch Dashboards

Access dashboards after deployment:

1. **User Experience Dashboard**
   - Request success rate
   - P95/P99 latency
   - Clarification rate
   - Handoff rate

2. **System Health Dashboard**
   - Lambda error rates
   - DynamoDB throttling
   - API Gateway metrics
   - Cost per request

3. **Security Dashboard**
   - Unauthorized access attempts
   - Rate limit violations
   - Position update audit trail

### Setting Up Alarms

Configure CloudWatch Alarms for production:

```bash
# High error rate alarm
aws cloudwatch put-metric-alarm \
  --alarm-name prod-ActionGroup-HighErrorRate \
  --alarm-description "Action Group error rate >10%" \
  --metric-name Errors \
  --namespace AWS/Lambda \
  --statistic Sum \
  --period 300 \
  --evaluation-periods 2 \
  --threshold 10 \
  --comparison-operator GreaterThanThreshold \
  --dimensions Name=FunctionName,Value=production-AgentCore-ActionGroup \
  --region ca-central-1
```

## Troubleshooting

### Deployment Failures

**CloudFormation stack stuck in UPDATE_ROLLBACK_IN_PROGRESS:**

```bash
# Cancel update and stabilize
aws cloudformation cancel-update-stack \
  --stack-name dev-vvfgeofleet-agentcore \
  --region ca-central-1

# Wait for rollback to complete
aws cloudformation wait stack-rollback-complete \
  --stack-name dev-vvfgeofleet-agentcore \
  --region ca-central-1
```

**Insufficient IAM permissions:**

Ensure deployment role has all required permissions. Check CloudFormation events:

```bash
aws cloudformation describe-stack-events \
  --stack-name dev-vvfgeofleet-agentcore \
  --region ca-central-1 \
  --max-items 20
```

### Lambda Errors After Deployment

**Check function logs:**

```bash
sam logs --name ActionGroupFunction \
  --stack-name dev-vvfgeofleet-agentcore \
  --tail
```

**Test function locally:**

```bash
sam local invoke ActionGroupFunction \
  --event events/action-group-event.json \
  --config-env dev
```

**Invoke function remotely:**

```bash
aws lambda invoke \
  --function-name dev-AgentCore-ActionGroup \
  --payload file://events/action-group-event.json \
  --region ca-central-1 \
  response.json

cat response.json
```

### DynamoDB Issues

**Check table status:**

```bash
aws dynamodb describe-table \
  --table-name dev-AgentSessions \
  --region ca-central-1
```

**Check for throttling:**

```bash
aws cloudwatch get-metric-statistics \
  --namespace AWS/DynamoDB \
  --metric-name UserErrors \
  --dimensions Name=TableName,Value=dev-AgentSessions \
  --start-time $(date -u -d '1 hour ago' +%Y-%m-%dT%H:%M:%S) \
  --end-time $(date -u +%Y-%m-%dT%H:%M:%S) \
  --period 300 \
  --statistics Sum \
  --region ca-central-1
```

## Stack Deletion

### Delete Development Stack

```bash
make delete-dev
# or
sam delete --stack-name dev-vvfgeofleet-agentcore --region ca-central-1 --no-prompts
```

**Warning**: This deletes all resources including DynamoDB data.

### Delete Specific Resources

If you need to delete only specific resources, use AWS Console or CLI to delete individual resources.

## CI/CD Integration

### GitHub Actions Example

Create `.github/workflows/deploy.yml`:

```yaml
name: Deploy to AWS

on:
  push:
    branches:
      - main
      - staging

jobs:
  deploy:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v3
      
      - uses: actions/setup-node@v3
        with:
          node-version: '20'
      
      - name: Install dependencies
        run: |
          cd infrastructure/vvfgeofleet-agentcore-sam
          make install
      
      - name: Build and test
        run: |
          cd infrastructure/vvfgeofleet-agentcore-sam
          make build
          make test
          make lint
      
      - name: Configure AWS credentials
        uses: aws-actions/configure-aws-credentials@v2
        with:
          aws-access-key-id: ${{ secrets.AWS_ACCESS_KEY_ID }}
          aws-secret-access-key: ${{ secrets.AWS_SECRET_ACCESS_KEY }}
          aws-region: ca-central-1
      
      - name: Deploy to staging
        if: github.ref == 'refs/heads/staging'
        run: |
          cd infrastructure/vvfgeofleet-agentcore-sam
          make deploy-staging
      
      - name: Deploy to production
        if: github.ref == 'refs/heads/main'
        run: |
          cd infrastructure/vvfgeofleet-agentcore-sam
          make deploy-production
```

## Support

For deployment issues, contact: olivia-dru@example.com

## References

- AWS SAM CLI: https://docs.aws.amazon.com/serverless-application-model/latest/developerguide/serverless-sam-cli-command-reference.html
- CloudFormation: https://docs.aws.amazon.com/AWSCloudFormation/latest/UserGuide/
- Lambda with TypeScript: https://docs.aws.amazon.com/lambda/latest/dg/lambda-typescript.html
