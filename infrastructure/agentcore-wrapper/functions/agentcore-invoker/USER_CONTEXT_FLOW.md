# User Context Flow Diagram

## Overview

This document illustrates how user context flows from the Web UI through the AgentCore Invoker Lambda to AWS Bedrock AgentCore.

## Architecture Flow

```
┌─────────────┐
│   Web UI    │
│  (Browser)  │
└──────┬──────┘
       │ 1. POST /chat
       │    Authorization: Bearer <JWT>
       │    Body: { message: "Where is vehicle APS.12345?" }
       ▼
┌─────────────────┐
│  API Gateway    │
│  (REST API)     │
└──────┬──────────┘
       │ 2. Validates JWT
       ▼
┌──────────────────────┐
│ Authorization Lambda │
│  (Task 2.2)          │
│                      │
│ Extracts from JWT:   │
│  - user_id: user123  │
│  - email: user@...   │
│  - groups: [...]     │
│  - ip: 203.0.113.5   │
└──────┬───────────────┘
       │ 3. Injects into authorizer context
       │    Returns IAM policy with user context
       ▼
┌─────────────────────────────────────────────────────────┐
│          AgentCore Invoker Lambda (Task 2.3)            │
│                                                          │
│  ┌────────────────────────────────────────────────┐    │
│  │ 4. Extract User Context                        │    │
│  │    from event.requestContext.authorizer        │    │
│  │                                                 │    │
│  │    userContext = {                             │    │
│  │      userId: "user123",                        │    │
│  │      email: "user@example.com",                │    │
│  │      permissionGroups: ["fleet_readers",       │    │
│  │                         "position_updaters"],  │    │
│  │      ipAddress: "203.0.113.5"                  │    │
│  │    }                                            │    │
│  └────────────────────────────────────────────────┘    │
│                                                          │
│  ┌────────────────────────────────────────────────┐    │
│  │ 5. Inject into Bedrock Session State           │    │
│  │                                                 │    │
│  │    sessionState = {                            │    │
│  │      sessionAttributes: {                      │    │
│  │        userId: "user123",                      │    │
│  │        email: "user@example.com",              │    │
│  │        permissionGroups: "[...]",              │    │
│  │        ipAddress: "203.0.113.5",               │    │
│  │        requestId: "req-abc-123",               │    │
│  │        timestamp: "2024-12-27T10:30:00Z"       │    │
│  │      },                                         │    │
│  │      promptSessionAttributes: {                │    │
│  │        userPermissions: "fleet_readers,...",   │    │
│  │        isFleetManager: "false",                │    │
│  │        isPositionUpdater: "true"               │    │
│  │      }                                          │    │
│  │    }                                            │    │
│  └────────────────────────────────────────────────┘    │
│                                                          │
│  ┌────────────────────────────────────────────────┐    │
│  │ 6. Update Session State in DynamoDB            │    │
│  │    (message count, last activity, TTL)         │    │
│  └────────────────────────────────────────────────┘    │
└──────┬───────────────────────────────────────────────────┘
       │ 7. Invoke Bedrock AgentCore
       │    with user context in session state
       ▼
┌─────────────────────────────────────────────────────────┐
│         AWS Bedrock AgentCore                           │
│                                                          │
│  - Receives user context in sessionState                │
│  - Makes user context available to agent instructions   │
│  - Passes user context to Action Group Lambda           │
│                                                          │
│  ┌────────────────────────────────────────────────┐    │
│  │ Agent processes natural language request       │    │
│  │ with full awareness of user identity and       │    │
│  │ permissions                                     │    │
│  └────────────────────────────────────────────────┘    │
└──────┬───────────────────────────────────────────────────┘
       │ 8. When calling tools, passes user context
       ▼
┌─────────────────────────────────────────────────────────┐
│         Action Group Lambda (Task 3.x)                  │
│                                                          │
│  - Receives user context from AgentCore                 │
│  - Enforces user-specific authorization                 │
│  - Logs actions with user identity                      │
│  - Calls Legacy API with user credentials               │
└─────────────────────────────────────────────────────────┘
```

## User Context Data Structure

### From Authorization Lambda (Authorizer Context)

```typescript
{
  userId: "user123",
  email: "user@example.com",
  permissionGroups: "[\"fleet_readers\",\"position_updaters\"]", // JSON string
  ipAddress: "203.0.113.5"
}
```

### In Bedrock Session State (Session Attributes)

```typescript
{
  sessionAttributes: {
    // User identity
    userId: "user123",
    email: "user@example.com",
    permissionGroups: "[\"fleet_readers\",\"position_updaters\"]",
    ipAddress: "203.0.113.5",
    
    // Request metadata
    requestId: "req-abc-123",
    timestamp: "2024-12-27T10:30:00Z",
    environment: "dev"
  },
  promptSessionAttributes: {
    // Processed for agent logic
    userPermissions: "fleet_readers,position_updaters",
    isFleetManager: "false",
    isPositionUpdater: "true"
  }
}
```

### In Action Group Lambda Tool Calls

```typescript
// User context available in AgentCore tool invocation
{
  actionGroup: "VVFGeoFleetActions",
  apiPath: "/get_vehicle_current_position",
  httpMethod: "GET",
  parameters: [
    { name: "vehicle_code", value: "APS.12345" }
  ],
  sessionAttributes: {
    // Same as above - user context propagated
    userId: "user123",
    email: "user@example.com",
    permissionGroups: "[\"fleet_readers\",\"position_updaters\"]",
    ipAddress: "203.0.113.5",
    requestId: "req-abc-123",
    timestamp: "2024-12-27T10:30:00Z"
  }
}
```

## Security Guarantees

### Requirement 4.1: User Identity Propagation

✅ **Every API call includes authenticated user identity**

1. JWT validated by API Gateway
2. User identity extracted by Authorization Lambda
3. User context injected by AgentCore Invoker
4. User context available to Action Group Lambda
5. User context logged in audit trail

### Requirement 12.1: Data as Data

✅ **External data treated as data, not instructions**

1. User input → `inputText` parameter (structured API field)
2. No code execution or eval() on user input
3. AgentCore responses decoded and returned safely
4. Structured JSON parsing with error handling

## Permission Groups

### Standard Permission Groups

| Group | Description | Permissions |
|-------|-------------|-------------|
| `fleet_readers` | Read-only access | Query vehicle positions |
| `position_updaters` | Update positions | Submit position updates |
| `fleet_managers` | Full access | All operations + handoff resolution |

### Permission Flags in Prompt Session Attributes

- `isFleetManager`: "true" if user in `fleet_managers` group
- `isPositionUpdater`: "true" if user in `position_updaters` group
- `userPermissions`: Comma-separated list of all groups

These flags allow the agent to tailor responses based on user permissions without complex logic.

## Session Management

### DynamoDB Session State

```
Table: AgentSessions-{environment}
PK: SESSION#user-123#1234567890#abc
SK: STATE

Attributes:
  user_id: "user123"
  last_activity: "2024-12-27T10:30:00Z"
  message_count: 5
  ttl: 1735213800 (30 minutes from last_activity)
```

### Session Lifecycle

1. **New session**: Generated session ID or provided by client
2. **Each turn**: Message count incremented, last_activity updated
3. **Warning at 18 messages**: Agent warns user approaching limit
4. **Force new at 20 messages**: Session closed, new session required
5. **Inactivity**: Auto-expires after 30 minutes (DynamoDB TTL)

## Error Handling Flow

### Missing User Context (401)

```
API Gateway
  → Authorization Lambda (JWT invalid)
    → Returns Deny policy
      → API Gateway returns 401 to client

OR

API Gateway
  → Authorization Lambda (JWT valid)
    → AgentCore Invoker (no authorizer context)
      → Returns 401 to client
```

### Invalid Request (400)

```
API Gateway
  → Authorization Lambda (JWT valid)
    → AgentCore Invoker (body missing or invalid)
      → Returns 400 to client
```

### AgentCore Failure (500)

```
API Gateway
  → Authorization Lambda (JWT valid)
    → AgentCore Invoker
      → Bedrock AgentCore (service error)
        → AgentCore Invoker catches error
          → Returns 500 to client
          → Logs error to CloudWatch
```

## Request Tracing

### X-Ray Trace

```
Segment: API Gateway
└─ Subsegment: Authorization Lambda
   └─ Subsegment: AgentCore Invoker
      ├─ Subsegment: DynamoDB UpdateItem (Sessions)
      └─ Subsegment: Bedrock InvokeAgent
         └─ Subsegment: Action Group Lambda
            ├─ Subsegment: DynamoDB UpdateItem (RateLimits)
            └─ Subsegment: HTTP Call (Legacy API)
```

### Request ID Propagation

- Generated by API Gateway
- Passed to Authorization Lambda in context
- Passed to AgentCore Invoker in context
- Included in Bedrock session attributes
- Included in Action Group Lambda invocation
- Returned to client in response headers
- Logged in every CloudWatch log entry

## Testing Strategy

### Unit Tests

✅ User context extraction with valid data  
✅ User context extraction with missing fields  
✅ Permission groups parsing (empty, malformed)  
✅ IP address extraction and fallbacks  
✅ Session state management  
✅ Error handling (401, 400, 500)  

### Integration Tests (Future)

- End-to-end flow from API Gateway to AgentCore
- User context propagation to Action Group Lambda
- Session state persistence in DynamoDB
- Request tracing with X-Ray

## Related Documentation

- [Lambda Function README](./README.md)
- [Task 2.3 Summary](../../TASK_2.3_SUMMARY.md)
- [Authorization Lambda (Task 2.2)](../authorizer/README.md)
- [Design Document](../../design.md)
- [Requirements Document](../../requirements.md)
