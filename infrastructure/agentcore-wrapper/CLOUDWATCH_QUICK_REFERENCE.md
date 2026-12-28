# CloudWatch and X-Ray Quick Reference

## Quick Access URLs (After Deployment)

Get dashboard URLs from CloudFormation outputs:

```bash
aws cloudformation describe-stacks \
  --stack-name vvfgeofleet-agentcore-wrapper-${ENVIRONMENT} \
  --query 'Stacks[0].Outputs[?contains(OutputKey, `Dashboard`)].{Name:OutputKey,URL:OutputValue}' \
  --output table
```

## Common CloudWatch Logs Insights Queries

### 1. Find all errors in the last hour
```sql
fields @timestamp, @message, level, userId, requestId
| filter level = "ERROR"
| sort @timestamp desc
| limit 100
```

### 2. Track API latency by endpoint
```sql
fields @timestamp, action, @duration
| filter @type = "REPORT"
| stats avg(@duration) as avg_duration, 
        max(@duration) as max_duration, 
        pct(@duration, 95) as p95_duration 
  by action
| sort p95_duration desc
```

### 3. Identify rate limit violations
```sql
fields @timestamp, userId, @message
| filter @message like /rate.*limit.*exceeded/
| stats count() as violations by userId
| sort violations desc
```

### 4. Monitor handoff rate
```sql
fields @timestamp, @message
| filter @message like /handoff/
| stats count() as handoffs by bin(5m)
```

### 5. Find slow Legacy API calls
```sql
fields @timestamp, requestId, legacyApiEndpoint, legacyApiDuration
| filter legacyApiDuration > 2000
| sort legacyApiDuration desc
| limit 50
```

### 6. Unauthorized access attempts
```sql
fields @timestamp, userId, sourceIp, @message
| filter @message like /unauthorized/ or @message like /forbidden/
| stats count() as attempts by sourceIp, userId
| sort attempts desc
```

### 7. Position updates audit trail
```sql
fields @timestamp, userId, vehicleCode, coordinates, idempotencyKey
| filter action = "position_update"
| sort @timestamp desc
```

### 8. Circuit breaker trips
```sql
fields @timestamp, @message
| filter @message like /circuit.*open/
| stats count() as trips by bin(5m)
```

## Common X-Ray Queries

### View traces for a specific user
```
annotation.userId = "user123"
```

### Find slow requests (> 3 seconds)
```
responsetime > 3
```

### Find failed requests
```
error = true
```

### Find requests to a specific endpoint
```
annotation.action = "get_vehicle_current_position"
```

### Combine filters
```
annotation.userId = "user123" AND responsetime > 3 AND error = true
```

## Alarm Response Checklist

### High Error Rate Alarm
1. [ ] Check Action Group Lambda logs for error messages
2. [ ] Verify Legacy API health (circuit breaker state)
3. [ ] Check DynamoDB throttling metrics
4. [ ] Review recent code deployments
5. [ ] Check X-Ray traces for failed requests
6. [ ] Escalate to on-call engineer if unresolved in 15 minutes

### High Latency Alarm
1. [ ] Check User Experience Dashboard → API Latency widget
2. [ ] Identify bottleneck: API Gateway, Lambda, or DynamoDB
3. [ ] Check X-Ray service map for slow components
4. [ ] Review Lambda cold start metrics
5. [ ] Check Legacy API response times
6. [ ] Consider scaling Lambda memory or concurrency

### High Handoff Queue Depth Alarm
1. [ ] Check handoff rate trend (increasing or stable?)
2. [ ] Review recent handoff messages in DynamoDB HandoffTable
3. [ ] Verify Handoff Processor Lambda is running
4. [ ] Check fleet manager response times
5. [ ] Alert fleet manager team if backlog > 100 messages
6. [ ] Consider improving agent prompts if many ambiguous requests

### DynamoDB Throttling Alarm
1. [ ] Identify which table is throttling
2. [ ] Verify PAY_PER_REQUEST mode is enabled
3. [ ] Check for hot partition keys
4. [ ] Review recent traffic spikes
5. [ ] Request AWS Service Limit increase if needed

## Metric Thresholds

| Metric | P95 Target | P99 Target | Alert Threshold |
|--------|------------|------------|-----------------|
| API Latency | < 3s | < 8s | P95 > 5s |
| Lambda Duration | < 2s | < 5s | P95 > 3s |
| Error Rate | < 1% | < 2% | > 10 errors/5min |
| Handoff Rate | < 5% | < 10% | > 50 messages in queue |
| DynamoDB Throttles | 0 | 0 | > 10 errors/5min |

## Cost Tracking

### Monitor CloudWatch Costs
```bash
# View CloudWatch costs for the last 30 days
aws ce get-cost-and-usage \
  --time-period Start=$(date -d '30 days ago' +%Y-%m-%d),End=$(date +%Y-%m-%d) \
  --granularity MONTHLY \
  --metrics BlendedCost \
  --filter file://cloudwatch-filter.json
```

**cloudwatch-filter.json:**
```json
{
  "Dimensions": {
    "Key": "SERVICE",
    "Values": ["Amazon CloudWatch"]
  }
}
```

### Estimated Monthly Costs (Production)
- **CloudWatch Logs Ingestion:** ~$5 (10 GB)
- **CloudWatch Logs Storage:** ~$5 (10 GB × 90 days)
- **CloudWatch Dashboards:** $9 (3 dashboards × $3)
- **CloudWatch Alarms:** $0 (4 alarms, first 10 free)
- **X-Ray Traces:** ~$1 (43,200 traces/month at 5% sampling)
- **KMS Key:** ~$3 (key + API calls)

**Total:** ~$23-30/month

## Troubleshooting Commands

### Check if log encryption is working
```bash
aws logs describe-log-groups \
  --log-group-name-prefix /aws/lambda/vvfgeofleet-agent \
  --query 'logGroups[*].[logGroupName,kmsKeyId]' \
  --output table
```

### Verify X-Ray sampling rule is active
```bash
aws xray get-sampling-rules \
  --query 'SamplingRuleRecords[?SamplingRule.RuleName==`vvfgeofleet-agent-dev`]' \
  --output table
```

### Check CloudWatch dashboard status
```bash
aws cloudwatch list-dashboards \
  --query 'DashboardEntries[?contains(DashboardName, `VVFGeoFleet`)]' \
  --output table
```

### View alarm status
```bash
aws cloudwatch describe-alarms \
  --alarm-name-prefix vvfgeofleet-agent \
  --query 'MetricAlarms[*].[AlarmName,StateValue,StateReason]' \
  --output table
```

### Get recent alarm history
```bash
aws cloudwatch describe-alarm-history \
  --alarm-name vvfgeofleet-agent-action-group-errors-dev \
  --history-item-type StateUpdate \
  --max-records 10
```

## Log Retention Management

### Verify log retention is set correctly
```bash
aws logs describe-log-groups \
  --log-group-name-prefix /aws/lambda/vvfgeofleet-agent \
  --query 'logGroups[*].[logGroupName,retentionInDays]' \
  --output table
```

Expected output:
- **Production:** 90 days
- **Dev:** 7 days

### Manually set retention (if needed)
```bash
aws logs put-retention-policy \
  --log-group-name /aws/lambda/vvfgeofleet-agent-authorizer-dev \
  --retention-in-days 90
```

## Performance Optimization

### Check Lambda cold start impact
```sql
fields @timestamp, @duration, @initDuration
| filter @type = "REPORT" and ispresent(@initDuration)
| stats count() as cold_starts, 
        avg(@initDuration) as avg_cold_start, 
        max(@initDuration) as max_cold_start
```

### Identify high-usage users for quota management
```sql
fields userId, action
| stats count() as api_calls by userId
| sort api_calls desc
| limit 20
```

### Cache hit rate (if caching is implemented)
```sql
fields @timestamp, cacheHit
| stats count() as total, 
        sum(cacheHit) as hits 
| eval hit_rate = hits / total * 100
```

## Security Monitoring

### Detect prompt injection attempts
```sql
fields @timestamp, userId, userInput, @message
| filter @message like /suspicious/ or @message like /injection/
| sort @timestamp desc
```

### Monitor position update frequency by user
```sql
fields @timestamp, userId
| filter action = "position_update"
| stats count() as updates by userId, bin(1h)
| sort updates desc
```

### Cross-user data access attempts
```sql
fields @timestamp, userId, requestedUserId, @message
| filter @message like /unauthorized.*access/ and userId != requestedUserId
| sort @timestamp desc
```

## References

- **Full Guide:** [MONITORING_GUIDE.md](./MONITORING_GUIDE.md)
- **Template:** [template.yaml](./template.yaml)
- **Requirements:** Requirement 21 (Observability), NFR-17 (X-Ray), NFR-19 (Dashboards)
