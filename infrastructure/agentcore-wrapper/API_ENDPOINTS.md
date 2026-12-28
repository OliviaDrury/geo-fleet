# API Gateway Endpoints Reference

## Quick Reference

| Endpoint | Method | Handler Function | Purpose | Auth Required |
|----------|--------|------------------|---------|---------------|
| `/chat` | POST | `AgentCoreInvokerFunction` | Send natural language messages | ✅ Yes |
| `/session/{id}` | GET | `SessionManagerFunction` | Retrieve session state | ✅ Yes |
| `/handoff/{id}` | GET | `HandoffQueryFunction` | Query handoff status | ✅ Yes |

## Base URL

```
https://{ApiId}.execute-api.{Region}.amazonaws.com/{Stage}
```

**Example (dev):**
```
https://abc123xyz.execute-api.ca-central-1.amazonaws.com/dev
```

## Endpoint Details

### POST /chat

Send natural language messages to the AgentCore system.

**Request:**
```json
{
  "message": "Where is vehicle APS.12345?",
  "sessionId": "SESSION#user-123#1234567890#abc" // optional
}
```

**Response (200):**
```json
{
  "sessionId": "SESSION#user-123#1234567890#abc",
  "response": "Vehicle APS.12345 is at coordinates (45.5, 9.2) as of 2024-12-26T10:30:00Z",
  "metadata": {
    "requestId": "req-abc-123",
    "userId": "user-123",
    "timestamp": "2024-12-27T10:30:00Z"
  }
}
```

---

### GET /session/{id}

Retrieve conversation session state from DynamoDB.

**Path Parameters:**
- `id` - Session ID (e.g., `SESSION#user-123#1234567890#abc`)

**Response (200):**
```json
{
  "sessionId": "SESSION#user-123#1234567890#abc",
  "userId": "user-123",
  "lastActivity": "2024-12-27T10:30:00Z",
  "messageCount": 5,
  "structuredQuery": {
    "endpoint": "get_vehicle_current_position",
    "parameters": {
      "vehicle_code": "APS.12345"
    }
  },
  "clarificationHistory": []
}
```

**Security:**
- Users can only access their own sessions
- 403 returned if attempting to access another user's session

---

### GET /handoff/{id}

Query the status of escalated requests.

**Path Parameters:**
- `id` - Handoff ID (UUID)

**Response (200):**
```json
{
  "handoffId": "550e8400-e29b-41d4-a716-446655440000",
  "userId": "user-123",
  "originalRequest": "What is the speed of vehicle XYZ?",
  "escalationReason": "Vehicle code 'XYZ' not found after 3 clarification attempts",
  "status": "pending",
  "resolution": null
}
```

**Security:**
- Regular users: own handoffs only
- Fleet managers: all handoffs

---

## CORS Configuration

```yaml
AllowOrigin: '*'  # Update to specific domain in production
AllowHeaders: 'Content-Type,X-Amz-Date,Authorization,X-Api-Key,X-Amz-Security-Token'
AllowMethods: 'GET,POST,OPTIONS'
MaxAge: '3600'  # 1 hour
```

**Production Recommendation:**
```yaml
AllowOrigin: 'https://fleet.vvfgeofleet.example.com'
```

---

## Authentication

All endpoints require Cognito JWT token:

```bash
Authorization: Bearer <JWT_TOKEN>
```

**Token Claims:**
- `sub` - User ID
- `email` - User email
- `cognito:groups` - Permission groups (fleet_readers, position_updaters, fleet_managers)

---

## Error Responses

### 401 Unauthorized
```json
{
  "error": "Unauthorized: Missing or invalid JWT token",
  "requestId": "req-abc-123"
}
```

### 403 Forbidden
```json
{
  "error": "Forbidden: Cannot access this resource",
  "requestId": "req-abc-123"
}
```

### 404 Not Found
```json
{
  "error": "Resource not found",
  "requestId": "req-abc-123"
}
```

### 429 Too Many Requests
```json
{
  "error": "Rate limit exceeded. Please try again shortly.",
  "requestId": "req-abc-123"
}
```

### 500 Internal Server Error
```json
{
  "error": "Internal server error. Please contact support.",
  "requestId": "req-abc-123"
}
```

---

## Rate Limits

**API Gateway Level:**
- Burst: 100 requests/second
- Rate: 50 requests/second

**Application Level (per user):**
- 60 requests/minute
- 200 API calls/day
- 10 position updates/minute

---

## Testing

### Get JWT Token
```bash
JWT_TOKEN=$(aws cognito-idp initiate-auth \
  --auth-flow USER_PASSWORD_AUTH \
  --client-id YOUR_CLIENT_ID \
  --auth-parameters USERNAME=test@example.com,PASSWORD=Pass123! \
  --query 'AuthenticationResult.IdToken' \
  --output text)
```

### Test POST /chat
```bash
curl -X POST https://YOUR_API_ID.execute-api.ca-central-1.amazonaws.com/dev/chat \
  -H "Authorization: Bearer $JWT_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"message": "Where is vehicle APS.12345?"}'
```

### Test GET /session/{id}
```bash
curl -X GET "https://YOUR_API_ID.execute-api.ca-central-1.amazonaws.com/dev/session/SESSION123" \
  -H "Authorization: Bearer $JWT_TOKEN"
```

### Test GET /handoff/{id}
```bash
curl -X GET "https://YOUR_API_ID.execute-api.ca-central-1.amazonaws.com/dev/handoff/550e8400-e29b-41d4-a716-446655440000" \
  -H "Authorization: Bearer $JWT_TOKEN"
```

---

## Monitoring

### CloudWatch Logs
- `/aws/apigateway/vvfgeofleet-agent-api-{environment}`

### X-Ray Tracing
- Enabled for all endpoints
- Traces propagate through Lambda functions

### Metrics
- Latency (P50, P95, P99)
- 4XXError, 5XXError
- Request count

---

## Related Documentation
- [API Gateway Configuration Guide](API_GATEWAY_CONFIGURATION.md)
- [Task 1.6 Summary](TASK_1.6_SUMMARY.md)
- [Design Document](../../.kiro/specs/vvfgeofleet-agentcore-wrapper/design.md)
