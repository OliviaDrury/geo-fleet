# API Gateway Configuration

## Overview

The VVFGeoFleet AgentCore Wrapper API Gateway provides three REST endpoints for the web UI to interact with the natural language processing system. The API is secured with AWS Cognito JWT authentication and configured with CORS to allow cross-origin requests from the web UI.

## API Endpoints

### 1. POST /chat

**Purpose:** Send natural language messages to the AgentCore system

**Handler:** `AgentCoreInvokerFunction` Lambda

**Authentication:** Required (Cognito JWT)

**Request:**
```json
{
  "message": "Where is vehicle APS.12345?",
  "sessionId": "SESSION#user-123#1234567890#abc" // optional
}
```

**Response (200 OK):**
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

**Response (401 Unauthorized):**
```json
{
  "error": "Unauthorized: Missing user context",
  "requestId": "req-abc-123",
  "timestamp": "2024-12-27T10:30:00Z"
}
```

---

### 2. GET /session/{id}

**Purpose:** Retrieve conversation session state

**Handler:** `SessionManagerFunction` Lambda

**Authentication:** Required (Cognito JWT)

**Path Parameters:**
- `id` - Session ID (e.g., `SESSION#user-123#1234567890#abc`)

**Response (200 OK):**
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
  "clarificationHistory": [
    {
      "question": "Which vehicle did you mean?",
      "answer": "APS.12345"
    }
  ],
  "requestId": "req-abc-123",
  "timestamp": "2024-12-27T10:30:00Z"
}
```

**Response (404 Not Found):**
```json
{
  "error": "Session not found or expired",
  "requestId": "req-abc-123",
  "timestamp": "2024-12-27T10:30:00Z"
}
```

**Response (403 Forbidden):**
```json
{
  "error": "Forbidden: Cannot access another user's session",
  "requestId": "req-abc-123",
  "timestamp": "2024-12-27T10:30:00Z"
}
```

**Security:**
- Users can only access their own sessions
- Attempting to access another user's session returns 403 Forbidden
- Sessions automatically expire after 30 minutes of inactivity (DynamoDB TTL)

---

### 3. GET /handoff/{id}

**Purpose:** Query status of escalated requests

**Handler:** `HandoffQueryFunction` Lambda

**Authentication:** Required (Cognito JWT)

**Path Parameters:**
- `id` - Handoff ID (UUID)

**Response (200 OK):**
```json
{
  "handoffId": "550e8400-e29b-41d4-a716-446655440000",
  "userId": "user-123",
  "originalRequest": "What is the speed of vehicle XYZ?",
  "interpretedQuery": null,
  "clarificationAttempts": [
    {
      "question": "Which vehicle are you referring to?",
      "answer": "XYZ"
    }
  ],
  "escalationReason": "Vehicle code 'XYZ' not found after 3 clarification attempts",
  "escalationTime": "2024-12-27T10:25:00Z",
  "sessionId": "SESSION#user-123#1234567890#abc",
  "status": "pending",
  "resolution": null,
  "resolvedAt": null,
  "resolvedBy": null,
  "requestId": "req-abc-123",
  "timestamp": "2024-12-27T10:30:00Z"
}
```

**Response (200 OK - Resolved):**
```json
{
  "handoffId": "550e8400-e29b-41d4-a716-446655440000",
  "userId": "user-123",
  "originalRequest": "What is the speed of vehicle XYZ?",
  "escalationReason": "Vehicle code 'XYZ' not found after 3 clarification attempts",
  "status": "resolved",
  "resolution": "Vehicle code 'XYZ' is not in the system. Did you mean 'APS.XYZ'?",
  "resolvedAt": "2024-12-27T11:00:00Z",
  "resolvedBy": "fleet-manager-456",
  "requestId": "req-abc-123",
  "timestamp": "2024-12-27T10:30:00Z"
}
```

**Response (404 Not Found):**
```json
{
  "error": "Handoff not found",
  "requestId": "req-abc-123",
  "timestamp": "2024-12-27T10:30:00Z"
}
```

**Response (403 Forbidden):**
```json
{
  "error": "Forbidden: Cannot access another user's handoff",
  "requestId": "req-abc-123",
  "timestamp": "2024-12-27T10:30:00Z"
}
```

**Security:**
- Regular users can only access their own handoffs
- Fleet managers can access any handoff
- Access control verified via Cognito user groups

---

## CORS Configuration

The API Gateway is configured with CORS to allow requests from the web UI:

```yaml
Cors:
  AllowOrigin: "'*'"
  AllowHeaders: "'Content-Type,X-Amz-Date,Authorization,X-Api-Key,X-Amz-Security-Token'"
  AllowMethods: "'GET,POST,OPTIONS'"
  MaxAge: "'3600'"
```

**Production Note:** Replace `AllowOrigin: "'*'"` with the specific web UI origin (e.g., `'https://fleet.example.com'`) for production deployments.

---

## Authentication

All endpoints require a valid Cognito JWT token in the `Authorization` header:

```
Authorization: Bearer <JWT_TOKEN>
```

The API Gateway validates the JWT using the Cognito authorizer configured in the CloudFormation template.

**User Context Extraction:**

The Authorization Lambda extracts the following user context from the JWT:
- User ID (`sub` claim)
- Email (`email` claim)
- Permission groups (Cognito user groups: `fleet_readers`, `position_updaters`, `fleet_managers`)
- IP address (from request context)

This context is passed to downstream Lambda functions via the `requestContext.authorizer` object.

---

## Logging and Monitoring

### CloudWatch Logs

API Gateway access logs are written to CloudWatch Logs:

**Log Group:** `/aws/apigateway/vvfgeofleet-agent-api-{environment}`

**Log Format:**
```
$context.requestId $context.identity.sourceIp $context.identity.userArn $context.requestTime $context.httpMethod $context.resourcePath $context.status $context.error.message $context.error.messageString $context.integrationLatency $context.responseLatency
```

**Retention:**
- Production: 90 days
- Development: 7 days

### X-Ray Tracing

X-Ray tracing is enabled for distributed tracing across API Gateway and Lambda functions.

### CloudWatch Metrics

The following metrics are automatically collected:
- **Latency** (P50, P95, P99)
- **4XXError** (client errors)
- **5XXError** (server errors)
- **Count** (request count)

### CloudWatch Alarms

**API Latency Alarm:**
- **Metric:** Latency (P95)
- **Threshold:** 5000ms
- **Evaluation Periods:** 2
- **Action:** Trigger CloudWatch alarm

---

## Rate Limiting

API Gateway throttling is configured at the method level:

**Default Throttle Settings:**
- **Burst limit:** 100 requests/second
- **Rate limit:** 50 requests/second

**Note:** Application-level rate limiting is enforced by the Action Group Lambda (per-user quotas).

---

## Deployment

### Deploy with AWS SAM

```bash
cd infrastructure/agentcore-wrapper

# Build Lambda functions
make build

# Deploy to dev environment
sam deploy \
  --template-file template.yaml \
  --stack-name vvfgeofleet-agentcore-dev \
  --parameter-overrides \
    Environment=dev \
    BedrockAgentId=YOUR_AGENT_ID \
    BedrockAgentAliasId=YOUR_ALIAS_ID \
  --capabilities CAPABILITY_IAM \
  --region ca-central-1

# Get API Gateway URL from outputs
aws cloudformation describe-stacks \
  --stack-name vvfgeofleet-agentcore-dev \
  --query "Stacks[0].Outputs[?OutputKey=='ApiGatewayUrl'].OutputValue" \
  --output text
```

### Environment Variables

The following parameters must be provided during deployment:

| Parameter | Required | Description |
|-----------|----------|-------------|
| `Environment` | Yes | Deployment environment (dev/staging/production) |
| `BedrockAgentId` | Yes | AWS Bedrock Agent ID |
| `BedrockAgentAliasId` | Yes | AWS Bedrock Agent Alias ID |
| `LegacyApiBaseUrl` | No | Base URL for VVFGeoFleet Legacy API |
| `CognitoUserPoolArn` | No | Cognito User Pool ARN (leave empty to create new) |

---

## Testing

### Manual Testing with curl

**1. Authenticate with Cognito:**

```bash
# Get JWT token (example using Cognito User Pool)
JWT_TOKEN=$(aws cognito-idp initiate-auth \
  --auth-flow USER_PASSWORD_AUTH \
  --client-id YOUR_CLIENT_ID \
  --auth-parameters USERNAME=test@example.com,PASSWORD=TestPassword123! \
  --query 'AuthenticationResult.IdToken' \
  --output text)
```

**2. Test POST /chat:**

```bash
curl -X POST https://YOUR_API_ID.execute-api.ca-central-1.amazonaws.com/dev/chat \
  -H "Authorization: Bearer $JWT_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "message": "Where is vehicle APS.12345?"
  }'
```

**3. Test GET /session/{id}:**

```bash
SESSION_ID="SESSION#user-123#1234567890#abc"
curl -X GET "https://YOUR_API_ID.execute-api.ca-central-1.amazonaws.com/dev/session/$SESSION_ID" \
  -H "Authorization: Bearer $JWT_TOKEN"
```

**4. Test GET /handoff/{id}:**

```bash
HANDOFF_ID="550e8400-e29b-41d4-a716-446655440000"
curl -X GET "https://YOUR_API_ID.execute-api.ca-central-1.amazonaws.com/dev/handoff/$HANDOFF_ID" \
  -H "Authorization: Bearer $JWT_TOKEN"
```

### Integration Tests

Integration tests for the API Gateway are located in:
```
infrastructure/agentcore-wrapper/tests/integration/api-gateway.test.ts
```

Run with:
```bash
cd infrastructure/agentcore-wrapper
npm run test:integration
```

---

## Troubleshooting

### "Unauthorized" Error

**Symptom:** 401 Unauthorized response from API Gateway

**Causes:**
1. Missing or invalid JWT token
2. JWT token expired (tokens valid for 1 hour by default)
3. Cognito authorizer misconfigured

**Solutions:**
1. Verify JWT token is present in `Authorization: Bearer <token>` header
2. Obtain a fresh JWT token from Cognito
3. Check CloudWatch Logs for authorizer errors

---

### CORS Errors in Browser

**Symptom:** Browser console shows CORS error

**Causes:**
1. API Gateway CORS not configured correctly
2. Web UI origin not in allowed origins list
3. OPTIONS preflight request failing

**Solutions:**
1. Verify CORS configuration in API Gateway console
2. Update `AllowOrigin` to include web UI domain
3. Ensure OPTIONS method returns 200 OK with CORS headers

---

### High Latency (>5 seconds)

**Symptom:** API Gateway P95 latency exceeds 5 seconds

**Causes:**
1. Bedrock AgentCore taking too long to process request
2. Lambda cold starts
3. DynamoDB throttling

**Solutions:**
1. Check Bedrock AgentCore timeout configuration (should be 15s max)
2. Enable Lambda Provisioned Concurrency for critical functions
3. Review DynamoDB CloudWatch metrics for throttling events

---

## Security Best Practices

1. **Use specific CORS origins in production** - Replace `'*'` with actual web UI domain
2. **Enable WAF** - Add AWS WAF rules to protect against common attacks
3. **Implement API keys** - Add API key requirement for additional security layer
4. **Monitor for anomalies** - Set up CloudWatch alarms for unusual traffic patterns
5. **Use VPC endpoints** - Consider VPC endpoints for private API access

---

## Related Documentation

- [Authorization Lambda Documentation](functions/authorizer/README.md)
- [AgentCore Invoker Documentation](functions/agentcore-invoker/README.md)
- [Design Document](../../.kiro/specs/vvfgeofleet-agentcore-wrapper/design.md)
- [Requirements Document](../../.kiro/specs/vvfgeofleet-agentcore-wrapper/requirements.md)

---

## Validation

**Requirements Addressed:**
- **Requirement 1:** Natural language interface (POST /chat endpoint)
- **Requirement 13:** Performance targets (logging and monitoring configured)
- **Requirement NFR-02:** Response time visibility (CloudWatch Logs and X-Ray)

**Task 1.6 Complete:** ✅
- API Gateway REST API created with SAM
- CORS configuration enabled
- Three endpoints configured: POST /chat, GET /session/{id}, GET /handoff/{id}
- JWT authentication validation configured
- Request/response logging to CloudWatch enabled
- Infrastructure as code (SAM template)
