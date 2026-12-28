# V1 Prototype - Budget-Constrained Scope

**Goal:** Working prototype with 30 credits remaining

## What's Included

### Core Functions (4)
1. **agentcore-invoker** (index.js, 100 lines)
   - Accept chat requests from Web UI
   - Forward to Bedrock AgentCore
   - Track session state in DynamoDB

2. **action-group** (index.js, 95 lines)
   - Execute calls to legacy vvfgeofleet API
   - Pass user context in headers
   - Handle GET requests

3. **session-manager** (index.js, 50 lines)
   - Retrieve session state
   - Verify session ownership

4. **authorizer** (index.js, 80 lines)
   - Validate JWT tokens
   - Fetch Cognito groups
   - Return IAM policy with user context

### Requirements Covered
- FR-02: Plain English queries
- FR-06: Basic error messages
- FR-07, FR-08: Auth via authorizer
- FR-12: User identity in every call
- FR-17: Error type handling
- FR-18: Session state
- FR-25: 30-min session timeout (basic)
- NFR-08: No shared service account

## What's Deferred to V2

### Moved to v2-backlog/
- `handoff-processor/` - Human escalation (FR-04, FR-20)
- `handoff-query/` - Handoff status (FR-19)
- `sam/` - Duplicate SAM infrastructure
- `lambda/` - Standalone Lambda configs
- All `.test.ts` and `.spec.ts` files
- Jest configurations

### Features Dropped from V1
- FR-03: Clarification loop (requires handoff)
- FR-04, FR-05: Handoff notifications
- FR-13: Position update confirmation (no POST yet)
- FR-14, FR-15: Position update validation/idempotency
- FR-19, FR-20: Handoff status/tracking
- FR-24: Idempotency cache
- FR-26: Rate limiting (60/min, 10 updates/min)
- NFR-03: API call quotas (200/day, warnings)
- NFR-17-19: Detailed audit logging

### Test Infrastructure
- No Jest
- No unit tests
- Manual testing only

## Simplifications

### Technical
- **JavaScript** instead of TypeScript (no build step)
- **Minimal dependencies** (3-4 per function)
- **No rate limiting** middleware
- **No idempotency** layer
- **No audit logging** (basic console.log only)

### Infrastructure
- One SAM template (`vvfgeofleet-agentcore-sam/`)
- Removed duplicate setups

## File Count

**Before:**
- 9,467 TypeScript files (mostly in node_modules)
- 6 test files
- 3 infrastructure folders

**After:**
- 4 JavaScript files (~325 lines total)
- 4 package.json files
- 1 infrastructure folder

## Credit Budget

Estimated spend:
- File cleanup: ~2 credits
- Document creation: ~1 credit
- **Remaining: 27 credits** for:
  - SAM template review/fix
  - Deploy attempt
  - Debug session

## Next Steps

1. Review SAM template in `vvfgeofleet-agentcore-sam/`
2. Update function references (remove TypeScript paths)
3. Deploy
4. Manual smoke test

## V2 Planning

When budget allows:
- Restore handoff system
- Add rate limiting
- Implement idempotency
- Build test suites
- Position update flow with confirmation
