# VVFGeoFleet AgentCore Wrapper - V1 Prototype

Minimal working prototype with 4 core functions.

## Functions

1. **agentcore-invoker** - Entry point, handles chat requests
2. **action-group** - Calls legacy vvfgeofleet API
3. **session-manager** - Retrieves session state
4. **authorizer** - JWT validation and permission checks

## V1 Scope

- Plain English queries → AgentCore → Legacy API
- User identity passthrough (FR-12, NFR-08)
- Session state tracking (FR-18)
- Basic error handling (FR-06, FR-17)
- 30-min session timeout (FR-25)

## Deferred to V2

- Handoff system (FR-04, FR-05, FR-19, FR-20)
- Rate limiting (FR-26, NFR-03)
- Idempotency (FR-24)
- Audit logging (NFR-17-19)
- Test suites
- Position update confirmation flow (FR-13)

See `v2-backlog/` for moved code.

## Deploy

```bash
cd infrastructure/vvfgeofleet-agentcore-sam
sam build
sam deploy --guided
```

## Dev Notes

- JavaScript only (no TypeScript compilation)
- Minimal dependencies
- No test framework (manual testing)
- One CloudFormation template
