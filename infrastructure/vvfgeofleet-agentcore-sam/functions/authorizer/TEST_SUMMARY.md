# Authorizer Lambda Function - Test Summary

## Overview
Comprehensive unit tests for the JWT authorization Lambda function that validates tokens, extracts user permissions, and generates IAM policies for API Gateway.

## Test Coverage
- **Code Coverage**: 100% (statements, branches, functions, lines)
- **Total Tests**: 33 passing tests
- **Test File**: `src/index.test.ts`

## Test Categories

### 1. JWT Token Validation (6 tests)
Tests validate the extraction and verification of JWT tokens from the Authorization header.

**Test Cases:**
- ✓ Valid JWT token with correct signature → Allow policy
- ✓ Expired JWT token → Deny policy
- ✓ Invalid JWT signature → Deny policy
- ✓ Malformed JWT token → Deny policy
- ✓ Missing authorization header → Deny policy
- ✓ Invalid Bearer prefix → Deny policy

**Requirements Validated**: 4.1, 8.1, NFR-09

### 2. Permission Group Extraction (5 tests)
Tests verify extraction of Cognito user groups from JWT claims.

**Test Cases:**
- ✓ Single permission group extraction
- ✓ Multiple permission groups (fleet_readers, position_updaters, fleet_managers)
- ✓ Empty permission groups array
- ✓ Missing cognito:groups claim → empty array
- ✓ Specific position_updaters group handling

**Requirements Validated**: 4.2, 4.3, 4.4

### 3. User Context Building (6 tests)
Tests validate the construction of user context from JWT claims.

**Test Cases:**
- ✓ Extract user_id from sub claim
- ✓ Extract email from email claim
- ✓ Extract IP address from request context
- ✓ Handle missing IP address → "unknown"
- ✓ Handle missing email claim → empty string
- ✓ Build complete user context with all fields

**Requirements Validated**: 8.1, 12.1

### 4. IAM Policy Generation (6 tests)
Tests verify the generation of IAM policies for API Gateway.

**Test Cases:**
- ✓ Generate Allow policy with correct structure for valid requests
- ✓ Generate Deny policy for invalid requests
- ✓ Include user context in Allow policy
- ✓ Exclude context from Deny policy
- ✓ JSON-stringify permission_groups array in policy context
- ✓ Use correct methodArn in policy resource

**Requirements Validated**: 4.1, 12.1

### 5. Error Handling (7 tests)
Tests validate proper error handling and logging.

**Test Cases:**
- ✓ Return Deny policy when JWT verification fails
- ✓ Log error details with request ID
- ✓ Handle unexpected errors gracefully
- ✓ Handle non-Error exceptions (string errors)
- ✓ Log successful authorization with user details
- ✓ Log invocation details at start
- ✓ Deny access when required sub claim is missing

**Requirements Validated**: NFR-09, 12.1

### 6. Integration Scenarios (3 tests)
End-to-end tests for different user permission levels.

**Test Cases:**
- ✓ Authorize fleet_readers for read operations
- ✓ Authorize position_updaters with appropriate permissions
- ✓ Authorize fleet_managers with all permissions

**Requirements Validated**: 4.2, 4.3, 4.4

## Implementation Details

### Dependencies
- `jsonwebtoken`: JWT verification (mocked in tests)
- `@aws-sdk/client-cognito-identity-provider`: Cognito integration
- `jest`: Test framework
- `ts-jest`: TypeScript support for Jest

### Key Functions Tested
1. `handler()`: Main Lambda handler function
2. `extractToken()`: Extracts JWT from Authorization header
3. `verifyToken()`: Verifies JWT signature and expiration
4. `generatePolicy()`: Creates IAM policy documents

### Mock Strategy
- **JWT Verification**: Mocked to return controlled token payloads
- **Console Methods**: Mocked to verify logging behavior
- **AWS SDK**: Mocked (prepared for future Cognito integration)

## Security Validations

### Authentication
- ✓ Rejects missing tokens
- ✓ Rejects malformed tokens
- ✓ Rejects expired tokens
- ✓ Rejects invalid signatures
- ✓ Requires Bearer token format

### Authorization
- ✓ Extracts permission groups from cognito:groups claim
- ✓ Handles users with no groups
- ✓ Passes permission groups to downstream services

### Context Enrichment
- ✓ Includes user_id (sub claim)
- ✓ Includes email
- ✓ Includes permission_groups
- ✓ Includes IP address
- ✓ Handles missing optional fields gracefully

## Running Tests

```bash
# Run tests
npm test

# Run tests with coverage
npm test -- --coverage

# Run tests in watch mode
npm test -- --watch
```

## Coverage Threshold
The jest configuration enforces 80% minimum coverage across all metrics:
- Statements: 80% (actual: 100%)
- Branches: 80% (actual: 100%)
- Functions: 80% (actual: 100%)
- Lines: 80% (actual: 100%)

## Future Enhancements
1. Add tests for JWKS (JSON Web Key Set) verification with actual Cognito public keys
2. Add integration tests with real Cognito user pool
3. Add performance tests for high-volume authorization scenarios
4. Add tests for token refresh scenarios
