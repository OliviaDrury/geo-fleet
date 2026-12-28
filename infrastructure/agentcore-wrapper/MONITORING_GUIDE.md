# VVFGeoFleet AgentCore Wrapper - Monitoring and Observability Guide

## Overview

This document describes the monitoring and observability configuration for the VVFGeoFleet AgentCore Wrapper system. The system includes comprehensive CloudWatch dashboards, alarms, X-Ray tracing, and encrypted log management.

## Table of Contents

1. [CloudWatch Log Groups](#cloudwatch-log-groups)
2. [CloudWatch Dashboards](#cloudwatch-dashboards)
3. [CloudWatch Alarms](#cloudwatch-alarms)
4. [X-Ray Tracing](#x-ray-tracing)
5. [Log Encryption](#log-encryption)
6. [Accessing Monitoring Resources](#accessing-monitoring-resources)
7. [Alert Response Procedures](#alert-response-procedures)

---

## CloudWatch Log Groups

### Configuration

All log groups are configured with:
- **90-day retention** in production environments (7 days in dev)
- **KMS encryption** at rest using a dedicated CloudWatch Logs encryption key
- **Structured logging** with request IDs for trace correlation

### Log Groups

| Log Group | Purpose | Retention | Encryption |
|-----------|---------|-----------|------------|
| `/aws/lambda/vvfgeofleet-agent-authorizer-{Environment}` | Authorization Lambda logs | 90d (prod) / 7d (dev) | KMS |
| `/aws/lambda/vvfgeofleet-agent-action-group-{Environment}` | Action Group Lambda logs | 90d (prod) / 7d (dev) | KMS |
| `/aws/lambda/vvfgeofleet-agent-handoff-processor-{Environment}` | Handoff Processor Lambda logs | 90d (prod) / 7d (dev) | KMS |
| `/aws/apigateway/vvfgeofleet-agent-api-{Environment}` | API Gateway access logs | 90d (prod) / 7d (dev) | KMS |
| `/aws/sns/{Region}/{AccountId}/AgentUserNotifications-{Environment}/*` | SNS delivery logs | 90d (prod) / 7d (dev) | KMS |
| `/aws/sns/{Region}/{AccountId}/AgentFleetManagerAlerts-{Environment}/*` | SNS delivery logs | 90d (prod) / 7d (dev) | KMS |

### Log Format

API Gateway logs use the following format:
```
$context.requestId $context.identity.sourceIp $context.identity.userArn $context.requestTime $context.httpMethod $context.resourcePath $context.status $context.error.message $context.error.messageString $context.integrationLatency $context.responseLatency
```

Lambda logs should include structured JSON with these fields:
- `requestId`: Unique request identifier (propagated through X-Ray)
- `userId`: Authenticated user ID
- `action`: Action performed (e.g., "get_vehicle_position", "position_update")
- `timestamp`: ISO-8601 timestamp
- `level`: Log level (DEBUG, INFO, WARN, ERROR)
- `message`: Human-readable message

---

## CloudWatch Dashboards

### 1. User Experience Dashboard

**Name:** `VVFGeoFleet-UserExperience-{Environment}`

**Purpose:** Monitor end-user experience metrics to ensure the system meets performance and reliability targets.

**Widgets:**

- **Request Volume and Errors**
  - Metrics: Total requests, 5XX errors, 4XX errors
  - Source: API Gateway metrics
  - Use: Identify traffic patterns and error spikes

- **API Latency**
  - Metrics: P50, P95, P99 latency
  - Thresholds: P95 < 3s (success), P99 < 8s (success)
  - Source: API Gateway metrics
  - Use: Ensure performance SLOs are met

- **Lambda Execution Duration**
  - Metrics: Average duration, P95 duration
  - Source: Lambda metrics
  - Use: Identify slow Lambda executions

- **Handoff Rate**
  - Query: Count of handoff events over 5-minute intervals
  - Source: Action Group Lambda logs
  - Use: Track how often requests escalate to human handling

- **Clarification Rate**
  - Query: Count of clarification events over 5-minute intervals
  - Source: Action Group Lambda logs
  - Use: Identify ambiguous request patterns

- **Handoff Queue Depth**
  - Metric: ApproximateNumberOfMessagesVisible
  - Source: SQS queue
  - Use: Monitor backlog of requests awaiting human review

### 2. System Health Dashboard

**Name:** `VVFGeoFleet-SystemHealth-{Environment}`

**Purpose:** Monitor infrastructure health and resource utilization.

**Widgets:**

- **Lambda Errors**
  - Metrics: Error counts for all Lambda functions
  - Source: Lambda metrics by function
  - Use: Identify failing Lambda functions

- **Lambda Throttles**
  - Metric: Throttle count across all Lambdas
  - Source: Lambda metrics
  - Use: Detect concurrency limit issues

- **DynamoDB Capacity Consumption**
  - Metrics: Read/write capacity units consumed
  - Source: DynamoDB metrics
  - Use: Monitor DynamoDB usage patterns

- **DynamoDB Throttling**
  - Metric: UserErrors (throttles)
  - Threshold: > 10 errors in 5 minutes
  - Source: DynamoDB metrics
  - Use: Identify capacity issues

- **Circuit Breaker State**
  - Query: Count of circuit breaker trips
  - Source: Action Group Lambda logs
  - Use: Monitor Legacy API health

- **Queue Depths**
  - Metrics: Handoff queue and DLQ message counts
  - Source: SQS metrics
  - Use: Monitor queue backlogs

- **Lambda Concurrent Executions**
  - Metric: Maximum concurrent executions
  - Source: Lambda metrics
  - Use: Track Lambda scaling

- **Lambda Performance Metrics**
  - Query: Average, max, and P95 duration from REPORT logs
  - Source: Lambda logs
  - Use: Detailed performance analysis

### 3. Security Metrics Dashboard

**Name:** `VVFGeoFleet-Security-{Environment}`

**Purpose:** Monitor security-related events and potential threats.

**Widgets:**

- **Unauthorized Access Attempts**
  - Query: Count of unauthorized attempts over 5-minute intervals
  - Source: Authorizer Lambda logs
  - Use: Detect potential security threats

- **Rate Limit Violations**
  - Query: Count of rate limit violations
  - Source: Action Group Lambda logs
  - Use: Identify users exceeding quotas

- **API Gateway Authentication Errors**
  - Metric: 4XX errors
  - Source: API Gateway metrics
  - Use: Monitor authentication failures

- **Position Updates by User**
  - Query: Count of position updates grouped by user
  - Source: Action Group Lambda logs
  - Use: Audit position update activity

- **Potential Prompt Injection Attempts**
  - Query: Count of suspicious input patterns
  - Source: Action Group Lambda logs
  - Use: Detect prompt injection attacks

- **Users Exceeding 90% API Call Limit**
  - Query: Users with > 180 API calls per day
  - Source: Action Group Lambda logs
  - Use: Identify high-usage users

---

## CloudWatch Alarms

### Critical Alarms

| Alarm Name | Metric | Threshold | Evaluation Period | Action |
|------------|--------|-----------|-------------------|--------|
| `vvfgeofleet-agent-action-group-errors-{Environment}` | Lambda Errors | > 10 errors | 5 minutes | Investigate Lambda function logs |
| `vvfgeofleet-agent-api-latency-{Environment}` | API Gateway P95 Latency | > 5000ms | 10 minutes (2x 5min) | Check Lambda performance, Legacy API health |
| `vvfgeofleet-agent-handoff-queue-depth-{Environment}` | SQS Queue Depth | > 50 messages | 5 minutes | Alert fleet managers, check Handoff Processor |
| `vvfgeofleet-agent-dynamodb-throttle-{Environment}` | DynamoDB UserErrors | > 10 errors | 5 minutes | Review DynamoDB capacity, consider on-demand |

### Alarm Actions

In production, alarms should be configured to send notifications via:
- **SNS Topic:** Create a dedicated `AgentAlertsOps-{Environment}` topic
- **Email:** Operations team email list
- **PagerDuty/OpsGenie:** For critical alarms (optional)

**Example alarm action configuration:**
```yaml
AlarmActions:
  - !Ref OpsAlertsTopic
OKActions:
  - !Ref OpsAlertsTopic
```

---

## X-Ray Tracing

### Configuration

X-Ray tracing is enabled for:
- **API Gateway:** All requests are traced
- **Lambda Functions:** All Lambda functions have `Tracing: Active`
- **Custom Sampling:** A sampling rule is configured to control trace volume

### Sampling Rule

**Rule Name:** `vvfgeofleet-agent-{Environment}`

**Configuration:**
- **Priority:** 1000
- **Reservoir Size:** 10 traces/second (production), 1 trace/second (dev)
- **Fixed Rate:** 5% (production), 10% (dev)
- **Service Name:** `vvfgeofleet-agent-{Environment}`

**Purpose:** 
- Capture a representative sample of requests while controlling costs
- Always capture the first N requests per second (reservoir)
- Sample additional requests at the fixed rate

### Request ID Propagation

Request IDs are propagated through the system using X-Ray trace IDs:

1. **API Gateway** generates initial trace ID
2. **Authorization Lambda** inherits trace ID from API Gateway
3. **AgentCore** receives trace ID in session metadata
4. **Action Group Lambda** inherits trace ID and logs it
5. **Legacy API calls** include trace ID in headers (`X-Amzn-Trace-Id`)
6. **Audit Log** stores trace ID for forensic analysis

### Accessing X-Ray Traces

1. Navigate to AWS X-Ray console: https://console.aws.amazon.com/xray
2. Select region (e.g., `ca-central-1` for data storage)
3. View Service Map to see request flow
4. Query traces by:
   - User ID: `annotation.userId = "user123"`
   - Request ID: `trace.id = "1-5f8f7d2e-..."`
   - Error status: `error = true`
   - Latency: `responsetime > 3`

---

## Log Encryption

### KMS Key Configuration

**Key Name:** `vvfgeofleet-logs-{Environment}`

**Purpose:** Encrypt all CloudWatch Logs at rest to meet compliance requirements (Requirement 12.3, NFR-10)

**Key Policy:**
- **Full access:** Account root user
- **CloudWatch Logs access:** `logs.{region}.amazonaws.com` service principal can encrypt/decrypt logs

**Key Usage:**
- All log groups reference this KMS key via `KmsKeyId` property
- Logs are encrypted at rest automatically
- No application code changes required

**Cost:**
- KMS key: $1/month
- API calls: First 20,000 free, then $0.03 per 10,000 requests
- Estimated monthly cost: ~$2-5 depending on log volume

### Accessing Encrypted Logs

Users need the following IAM permissions to view encrypted logs:

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": [
        "kms:Decrypt",
        "kms:DescribeKey"
      ],
      "Resource": "arn:aws:kms:{region}:{account-id}:key/{key-id}"
    },
    {
      "Effect": "Allow",
      "Action": [
        "logs:GetLogEvents",
        "logs:FilterLogEvents"
      ],
      "Resource": "arn:aws:logs:{region}:{account-id}:log-group:/aws/lambda/vvfgeofleet-*"
    }
  ]
}
```

---

## Accessing Monitoring Resources

### CloudWatch Console

After deployment, the SAM stack outputs include direct URLs to the dashboards:

```bash
# Get dashboard URLs
aws cloudformation describe-stacks \
  --stack-name vvfgeofleet-agentcore-wrapper-dev \
  --query 'Stacks[0].Outputs[?contains(OutputKey, `Dashboard`)].{Name:OutputKey,URL:OutputValue}' \
  --output table
```

**Example output:**
```
|-------------------------+----------------------------------------------------------------|
|          Name           |                              URL                               |
|-------------------------+----------------------------------------------------------------|
| UserExperienceDashboardUrl | https://console.aws.amazon.com/cloudwatch/home?region=... |
| SystemHealthDashboardUrl   | https://console.aws.amazon.com/cloudwatch/home?region=... |
| SecurityMetricsDashboardUrl| https://console.aws.amazon.com/cloudwatch/home?region=... |
|-------------------------+----------------------------------------------------------------|
```

### CloudWatch Logs Insights

Useful queries for log analysis:

**1. Top 10 slowest requests:**
```sql
fields @timestamp, requestId, @duration
| filter @type = "REPORT"
| sort @duration desc
| limit 10
```

**2. Error rate by user:**
```sql
fields @timestamp, userId, level, message
| filter level = "ERROR"
| stats count() as error_count by userId
| sort error_count desc
```

**3. API calls per endpoint:**
```sql
fields @timestamp, action
| stats count() as call_count by action
| sort call_count desc
```

**4. Rate limit violations:**
```sql
fields @timestamp, userId, message
| filter @message like /rate.*limit.*exceeded/
| stats count() as violations by userId
```

### X-Ray Service Map

Access the X-Ray service map:
1. AWS Console → X-Ray → Service Map
2. Filter by service name: `vvfgeofleet-agent-{Environment}`
3. View request flow: API Gateway → Lambda → DynamoDB/Legacy API

---

## Alert Response Procedures

### High Error Rate (Action Group Lambda)

**Alarm:** `vvfgeofleet-agent-action-group-errors-{Environment}`

**Response:**
1. Check CloudWatch Logs for the Action Group Lambda
2. Identify error patterns:
   - Legacy API failures? → Check circuit breaker state, verify Legacy API health
   - DynamoDB errors? → Check DynamoDB throttling metrics
   - Input validation errors? → Review recent requests in audit log
3. If Legacy API is down:
   - Verify circuit breaker has opened
   - Check handoff queue for escalated requests
   - Contact Legacy API team
4. If DynamoDB throttles:
   - Review DynamoDB capacity metrics
   - Consider increasing provisioned capacity or switching to on-demand

### High API Latency

**Alarm:** `vvfgeofleet-agent-api-latency-{Environment}`

**Response:**
1. Check User Experience Dashboard for latency breakdown
2. Identify bottleneck:
   - API Gateway integration latency high? → Lambda cold starts or slow execution
   - Lambda duration high? → Check Action Group Lambda performance metrics
   - Response latency high? → Network or response serialization issue
3. Check X-Ray traces for slow requests:
   - Filter by `responsetime > 3`
   - Identify which service is slow (Lambda, DynamoDB, Legacy API)
4. If Lambda cold starts:
   - Consider provisioned concurrency for critical functions
   - Review memory allocation (higher memory = faster CPU)
5. If Legacy API is slow:
   - Check circuit breaker metrics
   - Contact Legacy API team

### High Handoff Queue Depth

**Alarm:** `vvfgeofleet-agent-handoff-queue-depth-{Environment}`

**Response:**
1. Check Security Metrics Dashboard for clarification rate and handoff rate
2. Identify cause:
   - Many ambiguous requests? → Review AgentCore prompts, improve tool descriptions
   - Handoff Processor Lambda failing? → Check HandoffProcessor logs for errors
   - Fleet managers not responding? → Send notification to fleet manager team
3. Review recent handoff records in DynamoDB HandoffTable
4. Consider:
   - Scaling Handoff Processor Lambda concurrency
   - Improving agent prompts to reduce clarification loops
   - Training users on effective request phrasing

### DynamoDB Throttling

**Alarm:** `vvfgeofleet-agent-dynamodb-throttle-{Environment}`

**Response:**
1. Identify which table is throttling:
   - Check System Health Dashboard → DynamoDB Throttling widget
   - Review CloudWatch Metrics for each table
2. Check table utilization:
   - Pay-per-request mode: Should not throttle (investigate burst patterns)
   - Provisioned mode: Check consumed vs provisioned capacity
3. Mitigation:
   - Ensure tables are using PAY_PER_REQUEST billing mode (default in template)
   - If burst exceeds account limits, request limit increase from AWS Support
4. Long-term:
   - Review access patterns for hot partition keys
   - Consider caching frequently accessed data

---

## Monitoring Best Practices

### Regular Reviews

- **Daily:** Check User Experience Dashboard for anomalies
- **Weekly:** Review Security Metrics Dashboard for unauthorized access patterns
- **Monthly:** Analyze cost per request trends, review high-usage users
- **Quarterly:** Review and update alarm thresholds based on actual traffic patterns

### Cost Optimization

- **X-Ray Tracing:** Sampling rates reduce costs while maintaining observability
  - Production: 5% sampling captures ~43,200 traces/month for 10 req/sec sustained
  - Cost: ~$0.50-2.00/month depending on trace complexity
- **CloudWatch Logs:** 90-day retention balances compliance with storage costs
  - Production estimated: 10 GB/month → ~$5/month storage, ~$5/month ingestion
- **CloudWatch Dashboards:** 3 custom dashboards = $9/month ($3 each)
- **CloudWatch Alarms:** 4 alarms (first 10 are free in AWS Free Tier)

**Total estimated monitoring cost:** ~$20-30/month

### Compliance and Audit

- **Requirement 12.3 (NFR-10):** ✅ All logs encrypted with KMS
- **Requirement 12.5 (NFR-12):** ✅ 90-day retention configured for production
- **Requirement 21 (NFR-19):** ✅ Dashboards track latency, errors, handoffs, and costs
- **NFR-17:** ✅ X-Ray tracing with request ID propagation enabled
- **NFR-19:** ✅ Alarms configured for latency and error thresholds

---

## Troubleshooting

### Cannot View CloudWatch Dashboards

**Issue:** "Access Denied" when opening dashboard URL

**Solution:**
1. Verify IAM permissions:
   ```json
   {
     "Effect": "Allow",
     "Action": [
       "cloudwatch:GetDashboard",
       "cloudwatch:ListDashboards",
       "cloudwatch:GetMetricData",
       "cloudwatch:GetMetricStatistics"
     ],
     "Resource": "*"
   }
   ```
2. Ensure correct AWS region is selected (dashboards are region-specific)

### Cannot View Encrypted Logs

**Issue:** "Access Denied" when querying CloudWatch Logs

**Solution:**
1. Add KMS decrypt permissions (see [Accessing Encrypted Logs](#accessing-encrypted-logs))
2. Verify log group exists and has correct encryption key

### X-Ray Traces Not Appearing

**Issue:** No traces visible in X-Ray console

**Solution:**
1. Verify Lambda functions have `Tracing: Active` in template
2. Check IAM permissions for Lambda execution role:
   ```json
   {
     "Effect": "Allow",
     "Action": [
       "xray:PutTraceSegments",
       "xray:PutTelemetryRecords"
     ],
     "Resource": "*"
   }
   ```
3. Verify sampling rule is active and not set to 0% sampling
4. Wait 1-2 minutes for traces to propagate to X-Ray service

---

## Validation Checklist

After deployment, verify monitoring configuration:

- [ ] All log groups created with 90-day retention (production)
- [ ] All log groups encrypted with KMS key
- [ ] User Experience Dashboard accessible and showing metrics
- [ ] System Health Dashboard accessible and showing metrics
- [ ] Security Metrics Dashboard accessible and showing metrics
- [ ] CloudWatch alarms created and in OK state
- [ ] X-Ray sampling rule active
- [ ] X-Ray traces appearing in console (after sending test requests)
- [ ] API Gateway access logs being written
- [ ] Lambda function logs structured with request IDs
- [ ] Dashboard URLs available in CloudFormation outputs

---

## References

- **Requirements:** Requirement 21 (Observability and Monitoring)
- **NFRs:** NFR-17 (X-Ray tracing), NFR-19 (Dashboards and alarms), NFR-10 (Encryption), NFR-12 (Log retention)
- **Design Document:** #[[file:design.md]] - Observability section
- **Template:** `template.yaml` - CloudWatch and X-Ray resources

---

## Support

For questions or issues with monitoring:
- **CloudWatch Logs:** AWS Support or internal DevOps team
- **Dashboard customization:** Modify `template.yaml` dashboard definitions
- **Alarm threshold tuning:** Adjust thresholds in `template.yaml` based on observed traffic patterns
- **X-Ray sampling:** Adjust `FixedRate` and `ReservoirSize` in `XRaySamplingRule` resource
