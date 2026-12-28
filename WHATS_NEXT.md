# What's Next - Deploy V1.1

## ✅ Just Completed

Added 3 critical features from V2:

1. **Rate Limiting** - 60 requests/min, protects your AWS bill
2. **Audit Logging** - 90-day compliance trail  
3. **Position Confirmation** - Two-step safety check for updates

**Code:** 505 lines (was 325)  
**Tables:** 3 DynamoDB (was 1)  
**Cost:** +$2/month  

## 🚀 Ready to Deploy

```bash
cd infrastructure/vvfgeofleet-agentcore-sam
./deploy-v1.sh
```

SAM will:
- Build 4 Lambda functions
- Create 3 DynamoDB tables
- Set up API Gateway with Cognito
- Create CloudWatch log groups

## 🧪 How to Test Each Feature

### 1. Rate Limiting

Send 65 requests quickly:

```bash
TOKEN="your-jwt-token"
API_URL="your-api-gateway-url"

for i in {1..65}; do
  curl -X POST $API_URL/dev/chat \
    -H "Authorization: Bearer $TOKEN" \
    -H "Content-Type: application/json" \
    -d '{"message":"test '${i}'"}' &
done
wait
```

Expected:
- First 50: Normal responses
- 51-60: Responses with warning
- 61+: 429 Too Many Requests

### 2. Audit Logging

Generate some activity:

```bash
# Success
curl -X POST $API_URL/dev/chat \
  -H "Authorization: Bearer $TOKEN" \
  -d '{"message":"Show vehicle-123"}'

# Auth failure (no token)
curl -X POST $API_URL/dev/chat \
  -d '{"message":"test"}'
```

Check logs:

```bash
aws dynamodb query \
  --table-name dev-AuditLog \
  --key-condition-expression "PK = :pk" \
  --expression-attribute-values '{":pk":{"S":"USER#your-cognito-user-id"}}'
```

You should see:
- `CHAT_SUCCESS` events
- `AUTH_FAILED` events
- Timestamps, durations, request IDs

### 3. Position Confirmation

**Step 1:** Request position update

```bash
curl -X POST $API_URL/dev/chat \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"message":"Update vehicle-123 to 45.5, -73.6"}'
```

Expected response:
```json
{
  "sessionId": "SESSION#user-id#...",
  "response": "I will update vehicle vehicle-123 to position [45.5, -73.6] at 2024-12-27T...\nPlease confirm: Type 'yes' to proceed or 'no' to cancel."
}
```

**Step 2:** Confirm

```bash
curl -X POST $API_URL/dev/chat \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "message": "yes",
    "sessionId": "SESSION#user-id#..."
  }'
```

Expected: Position updated (or error from legacy API if it's not set up yet)

**Step 3:** Cancel alternative

```bash
curl -X POST $API_URL/dev/chat \
  -H "Authorization: Bearer $TOKEN" \
  -d '{
    "message": "no",
    "sessionId": "SESSION#user-id#..."
  }'
```

Expected: "Position update cancelled."

## 📊 Check CloudWatch Metrics

After testing:

```bash
# Get latest logs
aws logs tail /aws/lambda/dev-AgentCore-Invoker --follow

# Or in AWS Console:
# CloudWatch → Log Groups → /aws/lambda/dev-AgentCore-Invoker
```

Look for:
- Rate limit checks
- Audit log entries
- Confirmation flow logs

## 💰 Monitor Costs

First week after deploy:

```bash
# DynamoDB usage
aws cloudwatch get-metric-statistics \
  --namespace AWS/DynamoDB \
  --metric-name ConsumedReadCapacityUnits \
  --dimensions Name=TableName,Value=dev-AgentSessions \
  --start-time $(date -u -d '7 days ago' +%Y-%m-%dT%H:%M:%S) \
  --end-time $(date -u +%Y-%m-%dT%H:%M:%S) \
  --period 86400 \
  --statistics Sum

# Lambda invocations
aws cloudwatch get-metric-statistics \
  --namespace AWS/Lambda \
  --metric-name Invocations \
  --dimensions Name=FunctionName,Value=dev-AgentCore-Invoker \
  --start-time $(date -u -d '7 days ago' +%Y-%m-%dT%H:%M:%S) \
  --end-time $(date -u +%Y-%m-%dT%H:%M:%S) \
  --period 86400 \
  --statistics Sum
```

Expected costs for light testing:
- DynamoDB: $0.50-1/week
- Lambda: Free tier covers it
- API Gateway: Free tier covers it

## 🐛 If Something Goes Wrong

### Rate limit not working

Check:
```bash
aws dynamodb scan --table-name dev-RateLimits
```

Should see entries like `USER#your-id` with counts

### Audit logs empty

Check:
```bash
aws dynamodb scan --table-name dev-AuditLog --max-items 5
```

If empty, check Lambda logs for errors

### Position confirmation stuck

Check session for pending update:
```bash
aws dynamodb get-item \
  --table-name dev-AgentSessions \
  --key '{"PK":{"S":"SESSION#your-session-id"},"SK":{"S":"PENDING_UPDATE"}}'
```

If TTL expired (>5 min), just start new conversation

## 📈 What's Still Missing (V2)

- Idempotency for position updates (FR-24)
- Daily API quotas (200 calls/day) (NFR-03)
- Handoff to humans (FR-04, FR-19, FR-20)
- Position update rate limiting (10/min)
- Bulk operation detection
- Test suites

See `v2-backlog/README.md`

## 🎯 Success Criteria

V1.1 is working if:
1. ✅ Chat endpoint responds with valid JWT
2. ✅ 61st request in a minute returns 429
3. ✅ Audit log has entries
4. ✅ Position update asks for confirmation
5. ✅ CloudWatch shows all Lambda executions

## 💾 Backup Before Production

If moving beyond prototype:

```bash
# Enable point-in-time recovery
aws dynamodb update-continuous-backups \
  --table-name dev-AuditLog \
  --point-in-time-recovery-specification PointInTimeRecoveryEnabled=true

# Increase log retention
aws logs put-retention-policy \
  --log-group-name /aws/lambda/dev-AgentCore-Invoker \
  --retention-in-days 30
```

## 📚 Documentation

- **V1.1_FEATURES.md** - Detailed feature docs
- **README_V1.md** - Main overview
- **DEPLOY_V1.md** - Deployment guide
- **PRE_DEPLOY_CHECKLIST.md** - Prerequisites

You're all set! 🚀
