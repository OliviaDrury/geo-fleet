# AgentCore Invoker Lambda Function

## Overview

This Lambda function is responsible for injecting user context into AWS Bedrock AgentCore sessions. It sits between the Authorization Lambda and the Bedrock AgentCore service, ensuring that every agent invocation includes the authenticated user's identity and permissions.

## Architecture Position

```
Web UI → API Gateway → Authorization Lambda → AgentCore Invoker (this) → Bedrock AgentCore → Action Group Lambda → Legacy API
```

## Responsibilities

1. **Extract User Context**: Extract user identity and permissions from API Gateway authorizer context
2. **Session Management**: Create and update conversation sessions in DynamoDB
3. **Context Injection**: Inject user context into Bedrock AgentCore session attributes
4. **Request Forwarding**: Forward natural language messages to AgentCore
5. **Response Processing**: Process streaming responses from AgentCore
6. **Error Handling**: Handle authentication, validation, and service errors

## Requirements Addressed

- **Requirement 4.1**: Execute every API call using the signed-in user's identity
- **Requirement 12.1**: Treat external data (user input, API responses) as data, not instructions

## User Context Format

The function receives user context from the Authorization Lambda via API Gateway authorizer context:

```json
{
  "userId": "user-123",
  "email": "user@example.com",
  "permissionGroups": ["fleet_readers", "position_updaters"],
  "ipAddress": "203.0.113.5"
}
```

This context is injected into every AgentCore invocation through session attributes:

```typescript
{
  sessionAttributes: {
    userId: "user-123",
    email: "user@example.com",
    permissionGroups: "[\"fleet_readers\",\"position_updaters\"]",
    ipAddress: "203.0.113.5",
    requestId: "req-abc-123",
    timestamp: "2024-12-27T10:30:00Z",
    environment: "dev"
  },
  promptSessionAttributes: {
    userPermissions: "fleet_readers,position_updaters",
    isFleetManager: "false",
    isPositionUpdater: "true"
  }
}
```

## API

### Request

**Endpoint**: `POST /chat`

**Headers**:
- `Authorization: Bearer <JWT_TOKEN>` (validated by Authorization Lambda)
- `Content-Type: application/json`

**Body**:
```json
{
  "message": "Where is vehicle APS.12345?",
  "sessionId": "SESSION#user-123#1234567890#abc" // optional
}
```

### Response

**Success (200)**:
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

**Error (401 Unauthorized)**:
```json
{
  "error": "Unauthorized: Missing user context",
  "requestId": "req-abc-123",
  "timestamp": "2024-12-27T10:30:00Z"
}
```

**Error (400 Bad Request)**:
```json
{
  "error": "Invalid request body. Expected: { message: string }",
  "requestId": "req-abc-123",
  "timestamp": "2024-12-27T10:30:00Z"
}
```

**Error (500 Internal Server Error)**:
```json
{
  "error": "Internal server error processing your request",
  "requestId": "req-abc-123",
  "timestamp": "2024-12-27T10:30:00Z"
}
```

## Environment Variables

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `AGENT_ID` | Yes | - | AWS Bedrock Agent ID |
| `AGENT_ALIAS_ID` | Yes | - | AWS Bedrock Agent Alias ID |
| `SESSIONS_TABLE` | Yes | - | DynamoDB table name for session state |
| `BEDROCK_REGION` | No | `us-west-2` | AWS region for Bedrock API calls |
| `REGION` | No | `ca-central-1` | AWS region for data storage (DynamoDB) |
| `ENVIRONMENT` | No | `dev` | Deployment environment (dev/staging/production) |
| `LOG_LEVEL` | No | `INFO` | Logging level (DEBUG/INFO/WARN/ERROR) |

## IAM Permissions Required

```yaml
- Effect: Allow
  Action:
    - bedrock:InvokeAgent
  Resource: 
    - arn:aws:bedrock:us-west-2:*:agent/*
    
- Effect: Allow
  Action:
    - dynamodb:UpdateItem
    - dynamodb:PutItem
  Resource:
    - arn:aws:dynamodb:ca-central-1:*:table/AgentSessions-*
    
- Effect: Allow
  Action:
    - logs:CreateLogGroup
    - logs:CreateLogStream
    - logs:PutLogEvents
  Resource: 
    - arn:aws:logs:*:*:*
    
- Effect: Allow
  Action:
    - xray:PutTraceSegments
    - xray:PutTelemetryRecords
  Resource:
    - "*"
```

## Session State Management

The function maintains conversation state in DynamoDB:

**Table**: `AgentSessions-{environment}`

**Schema**:
```
PK: SESSION#user-123#1234567890#abc (session ID)
SK: STATE
Attributes:
  - user_id: string
  - last_activity: ISO-8601 timestamp
  - message_count: number
  - ttl: epoch seconds (30 minutes from last_activity)
```

Sessions automatically expire after 30 minutes of inactivity via DynamoDB TTL.

## Security Considerations

### 1. User Identity Propagation (Requirement 4.1)

Every AgentCore invocation includes the authenticated user's identity in session attributes. This ensures that:
- The Action Group Lambda can enforce user-specific authorization
- Audit logs contain the actual user who made the request
- No shared service account with elevated privileges is used

### 2. Data as Data (Requirement 12.1)

User input and AgentCore responses are treated as pure data:
- User messages are passed to `inputText` parameter (not injected into prompts)
- AgentCore responses are decoded and returned without interpretation
- No code execution or eval() on external data
- Structured JSON parsing with error handling

### 3. Error Information Disclosure

Error messages returned to users do not contain:
- Internal AWS resource names or ARNs
- Stack traces or implementation details
- Sensitive user information from other users

Detailed error information is logged to CloudWatch for debugging.

## Development

### Setup

```bash
cd functions/agentcore-invoker
npm install
```

### Build

```bash
npm run build
```

### Test

```bash
# Run all tests
npm test

# Run tests in watch mode
npm run test:watch

# Run tests with coverage
npm test -- --coverage
```

### Local Testing

The function requires AWS credentials and access to:
- AWS Bedrock service (us-west-2 region)
- DynamoDB table (ca-central-1 region)

Set environment variables before testing:

```bash
export AGENT_ID=your-agent-id
export AGENT_ALIAS_ID=your-alias-id
export SESSIONS_TABLE=AgentSessions-dev
export AWS_REGION=ca-central-1
export LOG_LEVEL=DEBUG
```

## Monitoring

### CloudWatch Metrics

- **Invocations**: Number of function invocations
- **Errors**: Number of function errors
- **Duration**: Function execution time
- **ConcurrentExecutions**: Number of concurrent executions

### CloudWatch Logs

Log entries include:
- Request ID for tracing
- User ID (not email, to minimize PII in logs)
- Session ID
- Error messages with stack traces
- AgentCore traces (when LOG_LEVEL=DEBUG)

### X-Ray Tracing

The function is instrumented with AWS X-Ray for distributed tracing:
- Trace from API Gateway through to Bedrock AgentCore
- Subsegments for DynamoDB operations
- Subsegments for Bedrock invocations
- Request ID propagation throughout the trace

## Troubleshooting

### "Unauthorized: Missing user context"

**Cause**: Authorization Lambda did not set user context in authorizer context

**Solutions**:
1. Verify Authorization Lambda is configured as API Gateway authorizer
2. Check Authorization Lambda logs for JWT validation errors
3. Ensure JWT token includes required claims (sub, email)

### "AgentCore service unavailable"

**Cause**: Bedrock AgentCore invocation failed

**Solutions**:
1. Verify AGENT_ID and AGENT_ALIAS_ID are correct
2. Check IAM permissions for bedrock:InvokeAgent
3. Verify Bedrock service availability in us-west-2 region
4. Check CloudWatch logs for detailed error messages

### Empty or incomplete responses

**Cause**: AgentCore response stream processing error

**Solutions**:
1. Enable DEBUG logging to see agent traces
2. Check if agent is hitting timeout limits
3. Verify Action Group Lambda is responding correctly
4. Review AgentCore configuration and prompts

### Session state not persisting

**Cause**: DynamoDB update failures

**Solutions**:
1. Verify SESSIONS_TABLE exists and is accessible
2. Check IAM permissions for dynamodb:UpdateItem
3. Verify DynamoDB table is in ca-central-1 region
4. Check DynamoDB table capacity (PAY_PER_REQUEST mode should auto-scale)

## Related Components

- **Authorization Lambda** (`functions/authorizer`): Validates JWT and extracts user context
- **Action Group Lambda** (`functions/action-group`): Executes API calls on behalf of AgentCore
- **Handoff Processor Lambda** (`functions/handoff-processor`): Processes escalations to human handlers

## References

- [AWS Bedrock Agent Runtime API](https://docs.aws.amazon.com/bedrock/latest/APIReference/API_Operations_Agents_for_Amazon_Bedrock_Runtime.html)
- [Design Document](../../design.md)
- [Requirements Document](../../requirements.md)
