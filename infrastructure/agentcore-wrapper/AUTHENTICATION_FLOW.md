# VVFGeoFleet Authentication Flow

## Overview

This document illustrates how AWS Cognito authentication integrates with the VVFGeoFleet AgentCore Wrapper.

---

## High-Level Authentication Flow

```
┌──────────┐
│   User   │
└────┬─────┘
     │ 1. Enter email/password
     ▼
┌─────────────────┐
│    Web UI       │
└────┬────────────┘
     │ 2. Authenticate with Cognito
     ▼
┌──────────────────────────┐
│  AWS Cognito User Pool   │
│  - Verify credentials    │
│  - Issue JWT tokens      │
│  - Include groups claim  │
└────┬─────────────────────┘
     │ 3. Return JWT (ID + Access + Refresh)
     ▼
┌─────────────────┐
│    Web UI       │
│  - Store tokens │
└────┬────────────┘
     │ 4. API request with JWT
     ▼
┌─────────────────────────┐
│   API Gateway           │
│  - Validate JWT sig     │
│  - Check expiration     │
└────┬────────────────────┘
     │ 5. Valid JWT → pass to Lambda
     ▼
┌──────────────────────────┐
│  Authorization Lambda    │
│  - Extract user_id       │
│  - Query group membership│
│  - Check permissions     │
└────┬─────────────────────┘
     │ 6. Inject user context
     ▼
┌──────────────────────────┐
│  Bedrock AgentCore       │
│  - Process NL request    │
│  - Include user context  │
└────┬─────────────────────┘
     │ 7. Tool invocation with user_context
     ▼
┌──────────────────────────┐
│  Action Group Lambda     │
│  - Check permissions     │
│  - Execute API call      │
│  - Log user action       │
└────┬─────────────────────┘
     │ 8. API call with user identity
     ▼
┌──────────────────────────┐
│  Legacy API              │
│  - Execute operation     │
└──────────────────────────┘
```

---

## JWT Token Structure

### ID Token (Identity)
```json
{
  "sub": "a1b2c3d4-5678-90ab-cdef-1234567890ab",
  "cognito:username": "user@example.com",
  "email": "user@example.com",
  "email_verified": true,
  "cognito:groups": ["fleet_readers", "position_updaters"],
  "iss": "https://cognito-idp.ca-central-1.amazonaws.com/ca-central-1_XXXXX",
  "aud": "client-id-1234567890",
  "iat": 1703577600,
  "exp": 1703581200
}
```

### Access Token (Authorization)
```json
{
  "sub": "a1b2c3d4-5678-90ab-cdef-1234567890ab",
  "cognito:groups": ["fleet_readers", "position_updaters"],
  "scope": "aws.cognito.signin.user.admin",
  "iss": "https://cognito-idp.ca-central-1.amazonaws.com/ca-central-1_XXXXX",
  "client_id": "client-id-1234567890",
  "iat": 1703577600,
  "exp": 1703581200
}
```

### Key Claims
- **sub:** Unique user identifier (never changes)
- **email:** User's email address
- **cognito:groups:** List of permission groups
- **iat:** Issued at timestamp
- **exp:** Expiration timestamp (1 hour after iat)

---

## Permission Groups and Access Control

### Group Hierarchy

```
┌────────────────────────────────────────┐
│          fleet_managers                │
│    (Precedence: 1 - Highest)          │
│                                        │
│  ✓ All GET operations                 │
│  ✓ Position updates (POST)            │
│  ✓ Handoff queue access               │
│  ✓ View all users' data               │
│  ✓ Rate limit overrides (future)      │
└────────────────────────────────────────┘
              ▲
              │
┌────────────────────────────────────────┐
│        position_updaters               │
│      (Precedence: 5 - Medium)          │
│                                        │
│  ✓ All GET operations                 │
│  ✓ Position updates (POST)            │
│  ✗ Handoff queue access               │
│  ✗ View other users' data             │
└────────────────────────────────────────┘
              ▲
              │
┌────────────────────────────────────────┐
│          fleet_readers                 │
│       (Precedence: 10 - Lowest)        │
│                                        │
│  ✓ All GET operations                 │
│  ✗ Position updates                   │
│  ✗ Handoff queue access               │
│  ✗ View other users' data             │
└────────────────────────────────────────┘
```

---

## Authorization Decision Flow

### Authorization Lambda Logic

```
┌─────────────────────────┐
│  Receive API request    │
│  with JWT token         │
└───────────┬─────────────┘
            │
            ▼
┌─────────────────────────┐
│  Validate JWT signature │
│  using Cognito JWKS     │
└───────────┬─────────────┘
            │
            ▼
      ┌─────────┐
      │ Valid?  │
      └────┬────┘
           │
    ┌──────┴───────┐
    │              │
   NO             YES
    │              │
    ▼              ▼
┌────────┐   ┌──────────────────┐
│ Reject │   │ Extract user_id  │
│  401   │   │ from 'sub' claim │
└────────┘   └────────┬─────────┘
                      │
                      ▼
            ┌──────────────────────┐
            │ Query Cognito for    │
            │ group membership     │
            └────────┬─────────────┘
                     │
                     ▼
            ┌──────────────────────┐
            │ Extract operation    │
            │ from API path/method │
            └────────┬─────────────┘
                     │
                     ▼
            ┌──────────────────────┐
            │ Check permissions:   │
            │                      │
            │ GET → fleet_readers  │
            │ POST → pos_updaters  │
            │ Handoff → managers   │
            └────────┬─────────────┘
                     │
                     ▼
               ┌─────────┐
               │Allowed? │
               └────┬────┘
                    │
         ┌──────────┴──────────┐
         │                     │
        NO                    YES
         │                     │
         ▼                     ▼
    ┌────────┐          ┌──────────────┐
    │ Reject │          │ Inject user  │
    │  403   │          │ context and  │
    └────────┘          │ continue     │
                        └──────────────┘
```

---

## User Context Injection

### Authorization Lambda Output

```json
{
  "user_context": {
    "user_id": "a1b2c3d4-5678-90ab-cdef-1234567890ab",
    "email": "user@example.com",
    "permission_groups": ["fleet_readers", "position_updaters"],
    "ip_address": "203.0.113.5",
    "request_id": "req-abc123"
  },
  "original_request": {
    "body": "{ \"query\": \"Where is vehicle APS.12345?\" }",
    "headers": { ... }
  }
}
```

### AgentCore Session Metadata

```json
{
  "sessionId": "session-xyz789",
  "user_id": "a1b2c3d4-5678-90ab-cdef-1234567890ab",
  "email": "user@example.com",
  "permission_groups": ["fleet_readers", "position_updaters"],
  "request_id": "req-abc123"
}
```

### Action Group Lambda Receives

```json
{
  "tool": "get_vehicle_current_position",
  "parameters": {
    "vehicle_code": "APS.12345"
  },
  "user_context": {
    "user_id": "a1b2c3d4-5678-90ab-cdef-1234567890ab",
    "email": "user@example.com",
    "permission_groups": ["fleet_readers", "position_updaters"]
  }
}
```

---

## Security Features

### 1. JWT Signature Verification
- API Gateway validates JWT using Cognito's public JWKS keys
- Keys fetched from: `https://cognito-idp.<region>.amazonaws.com/<user-pool-id>/.well-known/jwks.json`
- Invalid signature → 401 Unauthorized

### 2. Token Expiration
- Access tokens expire after 1 hour
- Web UI uses refresh token to obtain new access token
- Expired token → 401 Unauthorized

### 3. User Enumeration Prevention
- `PreventUserExistenceErrors: ENABLED`
- Failed login: "Incorrect username or password" (generic)
- Prevents attackers from determining valid usernames

### 4. Password Security
- Minimum 8 characters
- Requires: uppercase, lowercase, numbers, symbols
- Cognito enforces at account creation
- Failed attempts can trigger account lockout

### 5. SRP Authentication
- Password never transmitted over network
- Uses Secure Remote Password protocol
- Prevents man-in-the-middle attacks

### 6. No Client Secret
- Public client (web applications cannot securely store secrets)
- Uses PKCE (Proof Key for Code Exchange) for OAuth flows
- Appropriate for Single Page Applications (SPAs)

---

## Token Refresh Flow

```
┌──────────┐
│  Web UI  │
└────┬─────┘
     │ Access token expired
     ▼
┌──────────────────┐
│ Check if refresh │
│ token available  │
└────┬─────────────┘
     │
     ▼
┌──────────────────────┐
│ POST to Cognito:     │
│ /oauth2/token        │
│                      │
│ grant_type=refresh   │
│ refresh_token=...    │
└────┬─────────────────┘
     │
     ▼
┌──────────────────────┐
│ Cognito validates    │
│ refresh token        │
└────┬─────────────────┘
     │
     ▼
┌──────────────────────┐
│ Return new tokens:   │
│ - New access token   │
│ - New ID token       │
│ - Same refresh token │
└────┬─────────────────┘
     │
     ▼
┌──────────────────┐
│ Web UI updates   │
│ stored tokens    │
└──────────────────┘
```

**Refresh Token Validity:** 30 days
**Recommendation:** Refresh access token at 75% of lifetime (45 minutes)

---

## Audit Trail

### Logged at Authorization Lambda

```json
{
  "timestamp": "2024-12-26T10:30:00Z",
  "event": "authentication_success",
  "user_id": "a1b2c3d4-5678-90ab-cdef-1234567890ab",
  "email": "user@example.com",
  "groups": ["fleet_readers", "position_updaters"],
  "ip_address": "203.0.113.5",
  "request_id": "req-abc123"
}
```

### Logged at Action Group Lambda

```json
{
  "PK": "AUDIT#a1b2c3d4-5678-90ab-cdef-1234567890ab",
  "SK": "UPDATE#2024-12-26T10:30:00Z",
  "event_type": "position_update",
  "user_id": "a1b2c3d4-5678-90ab-cdef-1234567890ab",
  "email": "user@example.com",
  "vehicle_code": "APS.12345",
  "new_coordinates": {"lat": 45.5, "lon": 9.2},
  "api_response_code": 201,
  "request_id": "req-abc123"
}
```

**Requirement 8.4 Satisfied:** Every action logged with user identity

---

## References

- Task 2.1 Summary: `TASK_2.1_SUMMARY.md`
- Configuration Guide: `COGNITO_CONFIGURATION.md`
- Validation Script: `validate-cognito-config.sh`
- Design Document: `/.kiro/specs/vvfgeofleet-agentcore-wrapper/design.md`
