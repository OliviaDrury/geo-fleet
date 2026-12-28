# Authorization Lambda Function

## Overview

This Lambda function implements JWT-based authorization for the VVFGeoFleet AgentCore Wrapper. It acts as an API Gateway TOKEN authorizer that validates JWT tokens from AWS Cognito, extracts user identity and permission groups, and returns an IAM policy document.

## Responsibilities

- **JWT Validation**: Verify JWT signature using Cognito's public keys (JWKS)
- **User Identity Extraction**: Extract user_id, email from JWT claims
- **Permission Checking**: Query Cognito to retrieve user's permission groups
- **User Context Injection**: Pass user context to downstream Lambda functions via IAM policy context
- **Security**: Implement fail-safe authorization (deny by default)

## Requirements Validated

- **4.1**: Execute every API call using the signed-in user's identity
- **4.2**: Check permission groups from Cognito
- **4.4**: Identify users authorized for position updates
- **4.5**: Identify fleet managers for elevated permissions
- **NFR-08**: Secure JWT validation with signature verification

## Permission Groups

- `fleet_readers` - Can query vehicle positions (all GET operations)
- `position_updaters` - Can submit position updates (POST operations)
- `fleet_managers` - Can access handoff queues (elevated permissions)

## User Context Structure

The authorizer injects the following context into downstream Lambda functions:

```json
{
  "userId": "user-123",
  "email": "user@example.com",
  "permissionGroups": "[\"fleet_readers\", \"position_updaters\"]",
  "ipAddress": "not-available-in-token-authorizer"
}
```

Note: IP address is not available in TOKEN authorizer events. It can be accessed by downstream Lambda functions via `event.requestContext.identity.sourceIp`.

## Environment Variables

- `USER_POOL_ID` - AWS Cognito User Pool ID (required)
- `AWS_REGION` - AWS region for Cognito (default: `ca-central-1`)
- `LOG_LEVEL` - Logging verbosity: DEBUG, INFO, WARN, ERROR (default: `INFO`)

## JWT Validation Process

1. Extract token from `Authorization` header (supports "Bearer <token>" format)
2. Decode JWT to get the `kid` (key ID) from header
3. Fetch the public signing key from Cognito's JWKS endpoint
4. Verify JWT signature using the public key
5. Validate token expiration and issuer
6. Extract user claims (`sub`, `cognito:username`, `email`)
7. Query Cognito to get user's permission groups
8. Generate IAM policy document with user context

## IAM Policy Document

The authorizer returns an IAM policy document in the following format:

```json
{
  "principalId": "user-123",
  "policyDocument": {
    "Version": "2012-10-17",
    "Statement": [
      {
        "Action": "execute-api:Invoke",
        "Effect": "Allow",
        "Resource": "arn:aws:execute-api:..."
      }
    ]
  },
  "context": {
    "userId": "user-123",
    "email": "user@example.com",
    "permissionGroups": "[\"fleet_readers\"]",
    "ipAddress": "not-available-in-token-authorizer"
  }
}
```

## Error Handling

- **Missing/Invalid Token**: Throws "Unauthorized" error (API Gateway returns 401)
- **Expired Token**: Throws "Unauthorized" error
- **Invalid Signature**: Throws "Unauthorized" error
- **Cognito API Error**: Returns empty permission groups (fail-safe default)

## Security Considerations

- JWT signature is verified using Cognito's public keys
- Token expiration is validated
- Issuer claim is validated against expected Cognito User Pool
- JWKS keys are cached for 10 minutes to reduce latency
- Fail-safe defaults: missing groups = no special permissions

## Testing

The function includes comprehensive unit tests covering:

- Valid JWT token authorization
- Invalid/expired/malformed JWT rejection
- Token format handling (Bearer prefix, case-insensitive)
- Cognito group fetching and error handling
- IAM policy generation
- Requirements validation

Run tests:

```bash
npm test
```

## Build

Build the TypeScript source:

```bash
npm run build
```

Output: `dist/index.js`

## Dependencies

- `@aws-sdk/client-cognito-identity-provider` - Query Cognito for user groups
- `jsonwebtoken` - JWT decoding and verification
- `jwks-rsa` - Fetch and cache Cognito's public signing keys

## Integration

This function is configured as an API Gateway TOKEN authorizer. The API Gateway automatically:

1. Calls this Lambda function for each request
2. Passes the JWT token from the `Authorization` header
3. Caches the authorization result (IAM policy) for the token
4. Injects the context into downstream Lambda function events

Downstream Lambda functions can access the user context via:

```typescript
const userId = event.requestContext.authorizer.userId;
const email = event.requestContext.authorizer.email;
const permissionGroups = JSON.parse(event.requestContext.authorizer.permissionGroups);
const ipAddress = event.requestContext.identity.sourceIp;
```
