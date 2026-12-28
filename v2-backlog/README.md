# V2 Backlog

Features deferred from v1 prototype to keep scope minimal:

## Handoff System (FR-04, FR-05, FR-19, FR-20)
- `handoff-processor/` - Process human escalations
- `handoff-query/` - Query handoff status
- Handoff DynamoDB table
- Human notification system

## Rate Limiting & Throttling (FR-26, NFR-03.1-03.4)
- 60 requests/min per user
- 10 position updates/min per user
- 200 API calls/day quota
- Bulk operation detection

## Idempotency (FR-24, FR-24.1, FR-24.2)
- Duplicate position update prevention
- 5-minute idempotency cache
- ElastiCache/DynamoDB integration

## Testing Infrastructure
- All `.test.ts` and `.spec.ts` files
- Jest configurations
- Test coverage reports

## Audit & Observability (NFR-17-19)
- Detailed audit logs
- Performance metrics dashboard
- Weekly usage reports

## Duplicate Infrastructure
- `sam/` - Old SAM setup
- `lambda/` - Standalone lambda configs

## V1 Prototype Scope
Core functions only:
1. `agentcore-invoker` - Entry point
2. `action-group` - API tools
3. `session-manager` - Conversation state
4. `authorizer` - Auth

V1 covers:
- Plain English queries (FR-02)
- Basic error handling (FR-06, FR-17)
- User identity passthrough (FR-12, NFR-08)
- Session state (FR-18)
- Conversation limits (FR-25) - basic version
