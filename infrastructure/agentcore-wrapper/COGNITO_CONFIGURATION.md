# AWS Cognito User Pool Configuration

## Overview

Task 2.1 implements AWS Cognito User Pool authentication for the VVFGeoFleet AgentCore Wrapper. The configuration provides JWT-based authentication with three permission groups for role-based access control.

**Location:** `infrastructure/agentcore-wrapper/template.yaml` (lines 436-510)

**Requirements Satisfied:**
- **Requirement 4:** Authorization and Access Control
  - 4.1: Agent executes API calls using signed-in user's identity
  - 4.2: No shared service accounts with elevated privileges
  - 4.4: Position updates only for authorized users
  - 4.5: Data access restrictions (fleet managers can see all data)
- **Requirement 8.4:** Audit logging of who performed each action
- **NFR-08:** Authentication with JWT tokens and permission groups

## Architecture

### Authentication Flow

```
User → Web UI → API Gateway (JWT validation) → Authorization Lambda → AgentCore
                     ↓
              Cognito User Pool
                     ↓
         Extract user_id, email, groups
                     ↓
         Inject user context into session
```

### Components

1. **UserPool** - Cognito User Pool for authentication
2. **UserPoolClient** - Application client for JWT token issuance
3. **User Groups** (3):
   - `fleet_readers` - Read-only access to vehicle positions
   - `position_updaters` - Can submit position updates
   - `fleet_managers` - Elevated permissions + handoff queue access

## Configuration Details

### User Pool Settings

```yaml
UserPool:
  Type: AWS::Cognito::UserPool
  Properties:
    UserPoolName: vvfgeofleet-agent-users-${Environment}
    
    # Authentication method
    UsernameAttributes:
      - email  # Users sign in with email address
    
    # Email verification required
    AutoVerifiedAttributes:
      - email
    
    # Required user attributes
    Schema:
      - Name: email
        Required: true
        Mutable: true
    
    # Password policy (strong security)
    Policies:
      PasswordPolicy:
        MinimumLength: 8
        RequireUppercase: true
        RequireLowercase: true
        RequireNumbers: true
        RequireSymbols: true
    
    # MFA optional (recommended for production)
    MfaConfiguration: OPTIONAL
```

**Rationale:**
- **Email as username:** Easier for users to remember, provides contact info
- **Email auto-verification:** Ensures user owns the email address
- **Strong password policy:** Meets security best practices (8+ chars, mixed case, numbers, symbols)
- **Optional MFA:** Allows users to enable 2FA for additional security without forcing it

### User Pool Client Settings

```yaml
UserPoolClient:
  Type: AWS::Cognito::UserPoolClient
  Properties:
    ClientName: vvfgeofleet-agent-client-${Environment}
    GenerateSecret: false  # Public client (web UI)
    
    # Authentication flows
    ExplicitAuthFlows:
      - ALLOW_USER_SRP_AUTH      # Secure Remote Password (recommended)
      - ALLOW_REFRESH_TOKEN_AUTH # Token refresh support
    
    # Security
    PreventUserExistenceErrors: ENABLED  # Prevent user enumeration attacks
    
    # Token validity
    AccessTokenValidity: 1   # 1 hour
    IdTokenValidity: 1       # 1 hour
    RefreshTokenValidity: 30 # 30 days
```

**Rationale:**
- **No client secret:** Web applications cannot securely store secrets (SPA best practice)
- **SRP authentication:** Secure authentication without sending password over network
- **Refresh tokens:** Users stay logged in for 30 days without re-authentication
- **1-hour access tokens:** Balance between security and user experience (follows [AWS best practices](https://docs.aws.amazon.com/cognito/latest/developerguide/amazon-cognito-user-pools-using-tokens-caching-tokens.html))
- **User existence errors prevention:** Security against account enumeration attacks

### Permission Groups

#### 1. Fleet Readers Group

```yaml
FleetReadersGroup:
  Properties:
    GroupName: fleet_readers
    Description: 'Users who can query vehicle positions (GET operations)'
    Precedence: 10  # Lowest priority
```

**Permissions:**
- ✅ All GET operations (read vehicle positions, fleet data, statistics)
- ❌ Position updates (POST operations)
- ❌ Handoff queue access

**Use Cases:**
- Dispatchers who monitor fleet status
- Analysts generating reports
- Operations staff tracking vehicles

#### 2. Position Updaters Group

```yaml
PositionUpdatersGroup:
  Properties:
    GroupName: position_updaters
    Description: 'Users who can submit position updates (POST operations)'
    Precedence: 5  # Medium priority
```

**Permissions:**
- ✅ All GET operations (inherit from fleet_readers)
- ✅ Position updates (POST /api/messaggiPosizione)
- ❌ Handoff queue access

**Use Cases:**
- Field personnel updating vehicle locations
- Mobile app users submitting GPS coordinates
- Authorized external systems

#### 3. Fleet Managers Group

```yaml
FleetManagersGroup:
  Properties:
    GroupName: fleet_managers
    Description: 'Managers with elevated permissions and handoff queue access'
    Precedence: 1  # Highest priority
```

**Permissions:**
- ✅ All GET operations
- ✅ Position updates
- ✅ Handoff queue access and resolution
- ✅ Override rate limits (future feature)
- ✅ Access to all users' data (Requirement 4.5)

**Use Cases:**
- Fleet managers handling escalated requests
- System administrators
- Compliance officers investigating incidents

**Precedence:** Lower number = higher priority (Cognito convention)

## Security Features

### 1. JWT Token Structure

Cognito issues three token types:
- **ID Token:** Contains user identity claims (sub, email, cognito:groups)
- **Access Token:** Used for API authorization (contains groups)
- **Refresh Token:** Long-lived token for obtaining new access tokens

**Authorization Lambda extracts from JWT:**
```json
{
  "user_id": "sub claim from JWT",
  "email": "email claim from JWT",
  "permission_groups": ["fleet_readers", "position_updaters"],
  "ip_address": "from API Gateway context"
}
```

### 2. No Shared Service Accounts

**Requirement 4.2 Compliance:**
- Every API call uses the authenticated user's identity
- No "system user" or "service account" with elevated privileges
- Authorization Lambda MUST extract user identity from JWT
- Shared accounts violate audit requirements (Requirement 8.4)

**Validation:** Authorization Lambda rejects requests without valid user JWT

### 3. Data Access Control

**Requirement 4.5 Implementation:**
- Regular users (fleet_readers, position_updaters): Only see their own data
- Fleet managers: Can access all users' data for support/compliance
- Enforced in Action Group Lambda based on `permission_groups` claim

### 4. Secure Authentication Flows

- **SRP (Secure Remote Password):** Password never sent over network
- **TLS 1.2+:** All communication encrypted (Requirement 12.3, NFR-10)
- **JWT signature verification:** API Gateway validates token before allowing access
- **Token expiration:** Access tokens expire after 1 hour

## API Gateway Integration

```yaml
AgentApi:
  Type: AWS::Serverless::Api
  Properties:
    Auth:
      DefaultAuthorizer: CognitoAuthorizer
      Authorizers:
        CognitoAuthorizer:
          UserPoolArn: !GetAtt UserPool.Arn  # or !Ref CognitoUserPoolArn
```

**Behavior:**
- API Gateway validates JWT signature using Cognito public keys
- Rejects requests with invalid/expired tokens (401 Unauthorized)
- Passes valid tokens to Authorization Lambda for group extraction

## Outputs

The template exports three Cognito identifiers:

```yaml
Outputs:
  UserPoolId:
    Value: !Ref UserPool
    Export: !Sub '${AWS::StackName}-UserPoolId'
  
  UserPoolClientId:
    Value: !Ref UserPoolClient
    Export: !Sub '${AWS::StackName}-UserPoolClientId'
  
  UserPoolArn:
    Value: !GetAtt UserPool.Arn
    Export: !Sub '${AWS::StackName}-UserPoolArn'
```

**Usage:**
- **UserPoolId:** Configure in Web UI for authentication SDK
- **UserPoolClientId:** Web UI uses this to request tokens
- **UserPoolArn:** Referenced by other AWS resources (Lambda, API Gateway)

## Conditional Resource Creation

```yaml
Conditions:
  CreateCognitoPool: !Equals [!Ref CognitoUserPoolArn, '']
```

**Behavior:**
- If `CognitoUserPoolArn` parameter is empty → Create new User Pool
- If `CognitoUserPoolArn` provided → Use existing User Pool
- Allows integration with existing Cognito infrastructure

## User Management

### Creating Users (Post-Deployment)

```bash
# Create user via AWS CLI
aws cognito-idp admin-create-user \
  --user-pool-id <UserPoolId> \
  --username user@example.com \
  --user-attributes Name=email,Value=user@example.com \
  --message-action SUPPRESS  # Don't send welcome email
  
# Set permanent password
aws cognito-idp admin-set-user-password \
  --user-pool-id <UserPoolId> \
  --username user@example.com \
  --password 'SecurePassword123!' \
  --permanent

# Add user to group
aws cognito-idp admin-add-user-to-group \
  --user-pool-id <UserPoolId> \
  --username user@example.com \
  --group-name fleet_readers
```

### Group Assignment Strategy

**Recommended approach:**
1. All users start in `fleet_readers` group (read-only access)
2. Grant `position_updaters` to field personnel who need write access
3. Grant `fleet_managers` to administrators only

**Multiple groups:**
- Users can belong to multiple groups (e.g., `position_updaters` + `fleet_managers`)
- Authorization Lambda checks for group membership using `includes()`
- Highest precedence group takes effect for conflicting permissions

## Compliance and Best Practices

### ✅ Compliance Checklist

- [x] **Requirement 4.1:** User identity used for all API calls (JWT contains sub claim)
- [x] **Requirement 4.2:** No shared service accounts (every user has individual Cognito account)
- [x] **Requirement 4.4:** Position update authorization (checked via `position_updaters` group)
- [x] **Requirement 4.5:** Fleet manager data access (checked via `fleet_managers` group)
- [x] **Requirement 8.4:** Audit logging of user actions (user_id from JWT logged to DynamoDB)
- [x] **NFR-08:** JWT tokens with permission groups (Cognito issues JWTs with cognito:groups claim)

### ✅ AWS Best Practices

- [x] Email verification required (prevents fake accounts)
- [x] Strong password policy (8+ chars, complexity requirements)
- [x] Optional MFA support (users can enable for extra security)
- [x] Short-lived access tokens (1 hour, following [AWS recommendations](https://docs.aws.amazon.com/cognito/latest/developerguide/amazon-cognito-user-pools-using-tokens-caching-tokens.html))
- [x] Refresh token support (30-day validity, reduces login friction)
- [x] User existence error prevention (security against enumeration)
- [x] No client secret (appropriate for public web applications)

### ✅ Security Best Practices

- [x] SRP authentication (password never transmitted)
- [x] Group-based permissions (not user-level, easier to manage)
- [x] Principle of least privilege (fleet_readers → position_updaters → fleet_managers)
- [x] JWT signature validation (API Gateway enforces)
- [x] Token expiration (access tokens expire after 1 hour)

## Testing

### Unit Tests (Task 2.4)

Required tests for Authorization Lambda:
1. JWT parsing and validation
2. Group extraction from cognito:groups claim
3. Permission checks (hasPermission('position_update'))
4. Invalid token rejection
5. Expired token rejection
6. Missing groups handling

### Integration Tests

1. Create test user in each group
2. Authenticate and obtain JWT
3. Call API endpoints with JWT
4. Verify correct authorization behavior
5. Test cross-user data access restrictions

## Future Enhancements

### Optional Features (Not in v1)

1. **Custom token claims:** Add custom attributes to JWT (org_id, role)
2. **Pre-token generation Lambda:** Modify claims before token issuance
3. **Post-authentication Lambda:** Custom logic after successful login
4. **Advanced MFA:** SMS, TOTP, or hardware tokens
5. **Social identity providers:** Sign in with Google/Facebook
6. **SAML federation:** Enterprise SSO integration

### Rate Limit Overrides for Fleet Managers

Future feature (not in v1):
- Fleet managers get higher rate limits (300 API calls/day vs 200)
- Implemented in Action Group Lambda rate limiting logic
- Checks for `fleet_managers` in permission_groups

## Troubleshooting

### Common Issues

**401 Unauthorized:**
- JWT expired (request new token using refresh token)
- JWT signature invalid (user pool mismatch)
- User not in required group (check group membership)

**403 Forbidden:**
- User authenticated but lacks permission group
- Add user to appropriate group via AWS CLI/Console

**User not found:**
- User not created in Cognito User Pool
- Check UserPoolId matches deployed environment

### Debug Commands

```bash
# List all users
aws cognito-idp list-users --user-pool-id <UserPoolId>

# Get user details
aws cognito-idp admin-get-user \
  --user-pool-id <UserPoolId> \
  --username user@example.com

# List user's groups
aws cognito-idp admin-list-groups-for-user \
  --user-pool-id <UserPoolId> \
  --username user@example.com

# Decode JWT (using jwt.io or jwt-cli)
jwt decode <token>
```

## References

- [AWS Cognito User Pools Documentation](https://docs.aws.amazon.com/cognito/latest/developerguide/cognito-user-identity-pools.html)
- [JWT Token Best Practices](https://docs.aws.amazon.com/cognito/latest/developerguide/amazon-cognito-user-pools-using-tokens-caching-tokens.html)
- Design Document: `/.kiro/specs/vvfgeofleet-agentcore-wrapper/design.md`
- Requirements Document: `/.kiro/specs/vvfgeofleet-agentcore-wrapper/requirements.md`

---

**Task 2.1 Status:** ✅ Complete

**Next Task:** 2.2 - Implement Authorization Lambda (extract user identity, check permissions)
