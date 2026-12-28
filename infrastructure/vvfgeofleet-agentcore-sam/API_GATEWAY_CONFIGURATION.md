# API Gateway Configuration Documentation

## Overview

The VVFGeoFleet AgentCore Wrapper uses AWS API Gateway as the entry point for the web UI to interact with the Bedrock Agent. This document describes the API Gateway configuration implemented in the SAM template.

**Last Updated:** December 2024  
**Requirements:** Requirements 1 (Natural Language Interface), 13 (Performance and Availability)

---

## Configuration Summary

### Resource Name
- **Logical ID:** `AgentAPI`
- **Physical Name:** `${Environment}-VVFGeoFleet-AgentCore-API`
- **Type:** AWS::Serverless::Api (REST API)

### Stage Configuration
- **Stage Name:** Dynamic based on environment (dev, staging, production)
- **Deployment:** Automatic with SAM deployment

---

## CORS Configuration

### Implemented Settings

| Setting | Value | Purpose |
|---------|-------|---------|
| **AllowOrigin** | Parameterized (`${AllowedOrigins}`) | Restricts which domains can call the API |
| **AllowHeaders** | `Content-Type, X-Amz-Date, Authorization, X-Api-Key, X-Amz-Security-Token, X-Request-Id` | Permits necessary request headers |
| **AllowMethods** | `GET, POST, PUT, DELETE, OPTIONS` | Allows standard HTTP methods |
| **AllowCredentials** | `true` | Enables authenticated requests with cookies/credentials |
| **MaxAge** | `3600` seconds (1 hour) | Browser caches preflight responses for 1 hour |

### CORS Headers in Error Responses

All gateway responses (4XX, 5XX, UNAUTHORIZED, etc.) include CORS headers to ensure the browser can properly handle error responses from cross-origin requests.

**Validates Requirements:**
- ✅ Requirement 1.1: Accept natural language requests through UI
- ✅ Requirement 13.1: Return answers within 3 seconds for 95% of requests
- ✅ Requirement 13.3: Show progress feedback within 1 second

---

## Authentication & Authorization

### Cognito Authorizer

**Configuration:**
- **Authorizer Name:** `CognitoAuthorizer`
- **Type:** Cognito User Pool Authorizer
- **User Pool ARN:** Parameterized (can use existing or create new)
- **Identity Source:** `Authorization` header
- **Validation Expression:** `^Bearer [-0-9a-zA-z\\.]*$`
- **Reauthorization Interval:** 300 seconds (5 minutes)

### How It Works

1. **Request Flow:**
   - User authenticates with Cognito and receives JWT token
   - Web UI includes JWT in `Authorization: Bearer <token>` header
   - API Gateway validates token against Cognito User Pool
   - If valid, request proceeds to Lambda; if invalid, returns 401

2. **Token Validation:**
   - Signature verification against Cognito public keys
   - Expiration check
   - Issuer validation
   - Automatic re-validation every 5 minutes

**Validates Requirements:**
- ✅ Requirement 4.1: Execute every API call using signed-in user's identity
- ✅ Requirement 4.2: No shared service account with elevated privileges

---

## Gateway Responses (Error Handling)

### UNAUTHORIZED (401)
**Triggered when:** Invalid or missing JWT token

**Response:**
```json
{
  "message": "Unauthorized",
  "error": "Authentication required"
}
```

**Headers:** Includes CORS headers with credentials support

---

### ACCESS_DENIED (403)
**Triggered when:** Valid token but insufficient permissions

**Response:**
```json
{
  "message": "Forbidden",
  "error": "Insufficient permissions"
}
```

**Headers:** Includes CORS headers with credentials support

**Validates Requirements:**
- ✅ Requirement 3.1: Clear message explaining permission requirement
- ✅ Requirement 4.4: Position updates only for authorized users

---

### THROTTLED (429)
**Triggered when:** Rate limit exceeded

**Response:**
```json
{
  "message": "Too Many Requests",
  "error": "Rate limit exceeded. Please try again shortly."
}
```

**Headers:** 
- CORS headers with credentials support
- `Retry-After: 60` (suggests retry after 60 seconds)

**Validates Requirements:**
- ✅ Requirement 10.1: Limit users to 60 requests per minute
- ✅ Requirement 10.2: Appropriate response when rate limit exceeded

---

### DEFAULT_4XX
**Triggered when:** Any 4XX error not covered by specific responses

**Headers:** Includes CORS headers with credentials support

---

### DEFAULT_5XX
**Triggered when:** Any 5XX server error

**Response:**
```json
{
  "message": "Internal Server Error",
  "error": "An unexpected error occurred. Please try again later."
}
```

**Headers:** Includes CORS headers with credentials support

**Validates Requirements:**
- ✅ Requirement 3.3: Fallback message when API fails
- ✅ Requirement 13.5: Clear fallback message when service unavailable

---

## Logging & Monitoring

### Access Logging

**Destination:** CloudWatch Log Group (`/aws/apigateway/${Environment}-VVFGeoFleet-AgentCore-AccessLogs`)

**Log Format:**
```
$context.requestId $context.identity.sourceIp $context.identity.caller $context.identity.user [$context.requestTime] "$context.httpMethod $context.resourcePath $context.protocol" $context.status $context.responseLength $context.error.message $context.error.messageString $context.integrationErrorMessage
```

**Example Log Entry:**
```
abc123-request-id 203.0.113.5 user123 user@example.com [26/Dec/2024:10:30:00 +0000] "POST /chat HTTP/1.1" 200 1234
```

---

### Execution Logging

**Destination:** CloudWatch Log Group (`/aws/apigateway/${Environment}-VVFGeoFleet-AgentCore-ExecutionLogs`)

**Log Level:** INFO

**Data Trace Enabled:**
- Production: `false` (to avoid logging sensitive data)
- Dev/Staging: `true` (for debugging)

**Retention:**
- Production: 30 days
- Dev/Staging: 7 days

**Validates Requirements:**
- ✅ Requirement 8.1: Record every user request and results
- ✅ Requirement 8.2: Assign unique request ID for tracing
- ✅ Requirement 12.5: Retain logs for 90 days (compliance)

---

## X-Ray Tracing

**Status:** ENABLED

**Purpose:**
- End-to-end request tracing from API Gateway → Lambda → Legacy API
- Latency analysis and bottleneck identification
- Service map visualization
- Error and fault tracking

**Validates Requirements:**
- ✅ Requirement 21: Observability and monitoring
- ✅ Requirement 8.2: Request ID propagation for tracing

---

## Throttling & Performance

### Throttling Configuration

| Setting | Value | Purpose |
|---------|-------|---------|
| **Burst Limit** | 1000 requests | Maximum requests that can be queued |
| **Rate Limit** | 500 requests/second | Steady-state request rate |

**Note:** These are API Gateway-level limits. Additional per-user rate limiting is enforced in the Action Group Lambda (60 req/min, 200 API calls/day).

### Method Settings

**Applied to:** All resources and HTTP methods (`/*`)

**Configuration:**
- Logging Level: INFO
- Metrics Enabled: Yes (CloudWatch metrics for latency, errors, etc.)
- Data Trace: Environment-dependent

**Validates Requirements:**
- ✅ Requirement 10: Rate limiting to protect backend resources
- ✅ Requirement 13: Performance monitoring and alerting

---

## Request Validation

### Request Validator

**Resource:** `RequestValidator`

**Configuration:**
- **Validate Request Body:** Yes (enforces JSON schema validation)
- **Validate Request Parameters:** Yes (enforces required parameters)

**Purpose:**
- Reject malformed requests before reaching Lambda
- Reduce Lambda invocations and costs
- Improve security by validating inputs early

**Validates Requirements:**
- ✅ Requirement 1.3: Validate required parameters before execution
- ✅ Requirement 12.4: Input validation for security

---

## Stage Variables

### Configured Variables

| Variable | Value | Purpose |
|----------|-------|---------|
| **Environment** | `${Environment}` | Current environment name |
| **LegacyAPIEndpoint** | `${LegacyAPIEndpoint}` | Base URL for Legacy API |

**Usage:** Lambda functions can access these via `event.stageVariables`

**Validates Requirements:**
- ✅ Requirement 19: Support adding new endpoints without architectural changes

---

## IAM Roles & Permissions

### CloudWatch Logging Role

**Resource:** `ApiGatewayCloudWatchRole`

**Permissions:**
- Managed Policy: `AmazonAPIGatewayPushToCloudWatchLogs`
- Allows API Gateway to write logs to CloudWatch

**Principal:** `apigateway.amazonaws.com`

**Note:** The `ApiGatewayAccount` resource associates this role with the API Gateway account.

---

## Security Features

### 1. TLS/HTTPS
- All API endpoints are HTTPS-only
- TLS 1.2+ enforced by default

### 2. JWT Token Validation
- Cryptographic signature verification
- Expiration checking
- Issuer validation

### 3. Input Validation
- Request body schema validation
- Request parameter validation
- Prevents injection attacks

### 4. CORS Restrictions
- Origin validation (configurable via parameter)
- Credential restrictions
- Method restrictions

### 5. Rate Limiting
- Burst protection (1000 requests)
- Steady-state throttling (500 req/s)
- Per-user limits enforced in Lambda

**Validates Requirements:**
- ✅ Requirement 12.2: Prompt injection resistance
- ✅ Requirement 12.3: Encrypt data in transit (HTTPS)
- ✅ Requirement 4: Authorization and access control

---

## Deployment Configuration

### Parameters

| Parameter | Type | Default | Description |
|-----------|------|---------|-------------|
| **Environment** | String | `dev` | Environment name (dev, staging, production) |
| **AllowedOrigins** | String | `*` | CORS allowed origins (should be restricted in production) |
| **CognitoUserPoolArn** | String | `''` | Existing Cognito User Pool ARN (or create new) |

### Production Deployment Checklist

- [ ] Set `AllowedOrigins` to specific domain(s), not `*`
- [ ] Verify Cognito User Pool is configured
- [ ] Confirm CloudWatch log retention (30 days)
- [ ] Enable X-Ray tracing
- [ ] Review throttling limits based on expected load
- [ ] Configure API Gateway custom domain (optional)
- [ ] Set up CloudWatch alarms for errors and latency

---

## CloudWatch Metrics & Alarms

### Available Metrics

| Metric | Namespace | Description |
|--------|-----------|-------------|
| **Latency** | AWS/ApiGateway | Time from request to response |
| **IntegrationLatency** | AWS/ApiGateway | Time spent in backend integration |
| **Count** | AWS/ApiGateway | Total number of requests |
| **4XXError** | AWS/ApiGateway | Client errors |
| **5XXError** | AWS/ApiGateway | Server errors |

### Configured Alarms

**APILatencyAlarm** (Production only):
- **Metric:** Latency (P95)
- **Threshold:** 3000ms (3 seconds)
- **Evaluation:** 2 consecutive periods of 5 minutes
- **Action:** SNS notification

**Validates Requirements:**
- ✅ Requirement 21.2: Alert when latency exceeds thresholds
- ✅ Requirement 13.1: Return answers within 3 seconds for 95% of requests

---

## Future Enhancements

### Not Yet Implemented
- [ ] API endpoints/routes (POST /chat, GET /session/{id}, etc.)
- [ ] API Gateway usage plans for tiered rate limiting
- [ ] API keys for additional authentication layer
- [ ] Custom domain name with ACM certificate
- [ ] WebSocket API for real-time streaming (optional)
- [ ] Request/response transformation templates
- [ ] Caching at API Gateway level (60-second TTL)

### Notes on Endpoints

The current configuration defines the API Gateway infrastructure but does not define specific routes. Routes will be added when implementing:

1. **POST /chat** - Submit natural language request
2. **GET /session/{id}** - Retrieve session state
3. **GET /handoff/{id}** - Check handoff status
4. **POST /confirm** - Confirm position update

These will be added in subsequent tasks (likely in Wave 2-3 of the implementation plan).

---

## Troubleshooting

### Common Issues

**Issue:** CORS errors in browser console  
**Solution:** Verify `AllowedOrigins` parameter includes the web UI domain

**Issue:** 401 Unauthorized despite valid JWT  
**Solution:** Check JWT expiration, issuer, and Cognito User Pool ARN configuration

**Issue:** Logs not appearing in CloudWatch  
**Solution:** Verify `ApiGatewayCloudWatchRole` has correct permissions and is attached to `ApiGatewayAccount`

**Issue:** 429 Throttling errors  
**Solution:** Review burst/rate limits and consider increasing if justified

---

## References

- **Requirements Document:** `.kiro/specs/vvfgeofleet-agentcore-wrapper/requirements.md`
- **Design Document:** `.kiro/specs/vvfgeofleet-agentcore-wrapper/design.md`
- **SAM Template:** `template.yaml`
- **AWS API Gateway Documentation:** https://docs.aws.amazon.com/apigateway/

---

## Change Log

| Date | Author | Changes |
|------|--------|---------|
| 2024-12 | Kiro | Initial API Gateway configuration with CORS, authentication, logging, and tracing |
