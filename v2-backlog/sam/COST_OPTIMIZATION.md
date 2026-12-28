# Cost Optimization Guide

## Overview

This SAM template has been optimized to keep monthly AWS costs **under $5** for test/development environments while maintaining production-ready architecture.

## Cost Optimizations Applied

### 1. Lambda Memory Reduction ✅
- **Dev/Staging**: 128MB (minimum)
- **Production**: 512MB
- **Savings**: ~60% reduction in Lambda compute costs
- **Impact**: Adequate for test workloads, scales up for production

### 2. X-Ray Tracing Disabled (Non-Prod) ✅
- **Dev/Staging**: PassThrough (no tracing)
- **Production**: Active
- **Savings**: $0.50-2/month (eliminates trace storage costs)
- **Impact**: None for testing, full observability in production

### 3. KMS Key Removed ✅
- **Change**: Removed custom KMS key for CloudWatch Logs
- **Replacement**: AWS-managed encryption (still encrypted at rest)
- **Savings**: $1/month base cost + per-API-call charges
- **Impact**: Still encrypted, just not custom-managed keys

### 4. Log Retention Reduced ✅
- **Dev**: 1 day (down from 7)
- **Staging**: 7 days (down from 30)
- **Production**: 90 days (unchanged)
- **Audit Logs Dev**: 7 days (down from 30)
- **Audit Logs Prod**: 2555 days (7 years, compliance requirement)
- **Savings**: ~50-70% reduction in CloudWatch Logs storage
- **Impact**: Minimal for testing, adequate for debugging

### 5. DynamoDB Already Optimized ✅
- **Billing**: PAY_PER_REQUEST (on-demand)
- **Cost**: Only pay for actual reads/writes
- **Free Tier**: 25 GB storage, 25 WCU, 25 RCU
- **Estimated**: $0-2/month for low usage

### 6. Lambda Architecture ✅
- **Architecture**: ARM64 (Graviton2)
- **Savings**: 20% cheaper than x86
- **Impact**: None (transparent)

## Updated Cost Estimate

| Service | Dev/Test Cost | Production Cost |
|---------|--------------|-----------------|
| **Lambda** | $0-1 | $3-8 |
| **DynamoDB** | $0-2 (free tier) | $5-20 |
| **API Gateway** | $0-1 | $3-5 |
| **SQS** | $0-0.25 | $0.50-2 |
| **SNS** | $0-0.25 | $0.50-1 |
| **CloudWatch Logs** | $0.25-0.50 | $2-5 |
| **X-Ray** | $0 (disabled) | $1-3 |
| **KMS** | $0 (removed) | $0 (AWS-managed) |
| **Cognito** | $0 (< 50K MAU free) | $0-1 |
| **TOTAL** | **$0.50-5** ✅ | **$15-45** |

## AWS Free Tier Benefits

The following services have generous free tiers that cover test usage:

### Lambda
- **1M requests/month** free
- **400,000 GB-seconds** compute free
- For 128MB functions: ~52,000 invocations/month free

### DynamoDB
- **25 GB storage** free
- **25 WCU, 25 RCU** free
- Covers moderate test usage entirely

### API Gateway
- **1M API calls/month** free (first 12 months)
- After: $3.50 per million requests

### CloudWatch
- **5 GB log ingestion** free
- **5 GB log storage** free
- With 1-day retention, adequate for testing

### Cognito
- **50,000 monthly active users** free
- Far exceeds test requirements

## What's Still Secure?

Despite cost optimizations, security remains strong:

✅ **Encryption at Rest**: DynamoDB, SQS, SNS all use AWS-managed encryption  
✅ **Encryption in Transit**: TLS 1.2+ everywhere  
✅ **IAM**: Least-privilege policies on all Lambda functions  
✅ **Authentication**: Cognito with JWT validation  
✅ **Audit Trail**: Point-in-Time Recovery enabled on audit table  
✅ **Network**: VPC-compatible (can add later if needed)  

## Production Deployment

When moving to production, consider re-enabling:

1. **Custom KMS Keys**: For compliance/audit requirements
   ```bash
   # Uncomment LogsKMSKey resources in template.yaml
   ```

2. **X-Ray Tracing**: For distributed tracing and debugging
   ```yaml
   Tracing: Active
   TracingEnabled: true
   ```

3. **Increased Lambda Memory**: For better performance
   ```yaml
   MemorySize: 512  # or 1024 for high-traffic endpoints
   ```

4. **Extended Log Retention**: For compliance
   ```json
   "SessionLogRetentionDays": "90",
   "AuditLogRetentionDays": "2555"
   ```

5. **DynamoDB PITR**: Already enabled on audit table, consider for others
   ```yaml
   PointInTimeRecoveryEnabled: true
   ```

## Monitoring Costs

### AWS Cost Explorer
Monitor actual costs daily:
```bash
aws ce get-cost-and-usage \
  --time-period Start=2024-01-01,End=2024-01-31 \
  --granularity DAILY \
  --metrics BlendedCost \
  --filter file://filter.json
```

### CloudWatch Billing Alarms
The template can be extended to add billing alarms:
```yaml
CostAlarm:
  Type: AWS::CloudWatch::Alarm
  Properties:
    AlarmName: !Sub '${Environment}-MonthlyBudget'
    MetricName: EstimatedCharges
    Namespace: AWS/Billing
    Statistic: Maximum
    Period: 86400
    EvaluationPeriods: 1
    Threshold: 5.00  # $5 alert
    ComparisonOperator: GreaterThanThreshold
```

## Usage Tips for Staying Under $5/Month

1. **Delete test data regularly**: Empty DynamoDB tables when not testing
2. **Stop unused stacks**: Delete CloudFormation stack when not in use
3. **Use SAM local**: Test Lambda functions locally before deploying
4. **Batch operations**: Group API calls to reduce invocations
5. **Monitor the free tier**: Check AWS Free Tier page monthly

## Deployment Commands

### Deploy Cost-Optimized Dev Stack
```bash
cd infrastructure/sam
sam build
sam deploy --config-env dev --parameter-overrides \
  SessionLogRetentionDays=1 \
  AuditLogRetentionDays=7
```

### Validate Cost Savings
```bash
# Check stack resources
aws cloudformation describe-stack-resources \
  --stack-name dev-vvfgeofleet-agentcore

# Estimate monthly cost (requires AWS Pricing API)
aws pricing get-products \
  --service-code AWSLambda \
  --region ca-central-1
```

## Questions?

Contact: olivia-dru@example.com  
Cost estimates based on ca-central-1 pricing as of 2024-12-26.

**Note**: First-year accounts benefit from 12-month free tier. After that, expect costs to increase slightly ($1-2/month additional).
