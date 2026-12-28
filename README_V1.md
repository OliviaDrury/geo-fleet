# VVFGeoFleet AgentCore Wrapper - V1.1 Prototype

Minimal working prototype: Natural language interface to vvfgeofleet vehicle tracking API.

**New in V1.1:** Rate limiting, audit logging, position update confirmation

## Quick Start

```bash
# 1. Check prerequisites
cat PRE_DEPLOY_CHECKLIST.md

# 2. Deploy
cd infrastructure/vvfgeofleet-agentcore-sam
./deploy-v1.sh

# 3. Test
curl -X POST https://YOUR_API_URL/dev/chat \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"message": "Show me vehicle-123 position"}'
```

## What This Does

User asks: **"Where is vehicle-123?"**

```
User → API Gateway → Authorizer (JWT) → AgentCore Invoker 
  → [Rate Limit Check] → [Audit Log] → Bedrock Agent 
  → Action Group → [Confirmation if POST] → Legacy API
  → Response back to user
```

## V1.1 Features

✅ Plain English queries  
✅ JWT authentication via Cognito  
✅ User identity in every API call  
✅ Session state tracking (30 min timeout)  
✅ **Rate limiting (60 requests/min)**  
✅ **Audit logging (90-day retention)**  
✅ **Position update confirmation ("yes" to confirm)**  
✅ CloudWatch logging  

## V1.1 Limitations

❌ No handoff to humans  
❌ No idempotency checks  
❌ No daily API quotas  
❌ Manual testing only  

See `v2-backlog/README.md` for future features.

## Architecture

**4 Lambda Functions:**
- `agentcore-invoker` - Entry point, rate limiting, audit logging
- `action-group` - Calls legacy API, handles position confirmation
- `authorizer` - JWT validation, fetch Cognito groups
- `session-manager` - Retrieve session state

**3 DynamoDB Tables:**
- `AgentSessions` - Conversation state + pending updates (TTL=30min)
- `RateLimits` - Request counters (TTL=2min)
- `AuditLog` - Event log (TTL=90days)

**API Gateway:**
- `POST /chat` - Send message
- `GET /session/{id}` - Retrieve session

## File Structure

```
infrastructure/
├── agentcore-wrapper/functions/
│   ├── agentcore-invoker/index.js (160 lines)
│   ├── action-group/index.js (215 lines)
│   ├── authorizer/index.js (80 lines)
│   └── session-manager/index.js (50 lines)
└── vvfgeofleet-agentcore-sam/
    ├── template-v1.yaml (minimal SAM)
    └── deploy-v1.sh

v2-backlog/          # Deferred features
```

## Documents

- **README_V1.md** (this file)
- **V1.1_FEATURES.md** - New features details
- **V1_STATUS.md** - Original v1 state
- **V1_PROTOTYPE_SCOPE.md** - What's in/out of v1
- **DEPLOY_V1.md** - Deployment guide
- **PRE_DEPLOY_CHECKLIST.md** - Prerequisites
- **REQUIREMENTS_v1.md** - Full requirements

## Requirements Covered

| ID | Requirement | Status |
|----|-------------|--------|
| FR-02 | Plain English queries | ✅ |
| FR-06 | Relevant error messages | ✅ |
| FR-07, FR-08 | Auth layer controls | ✅ |
| FR-12 | User identity passthrough | ✅ |
| FR-13 | Position update confirmation | ✅ V1.1 |
| FR-17 | Error type handling | ✅ Basic |
| FR-18 | Session state | ✅ |
| FR-25 | 30-min timeout | ✅ |
| FR-26 | Rate limiting | ✅ V1.1 (60/min) |
| NFR-08 | No shared service account | ✅ |
| NFR-15 | Zero accidental updates | ✅ V1.1 |
| NFR-17 | Audit trail | ✅ V1.1 |

Deferred to V2: FR-03, FR-04, FR-05, FR-19, FR-20, FR-24, NFR-03 (daily quotas)

## Cost Estimate

**V1.1 Prototype (dev environment, light usage):**
- DynamoDB: ~$3-5/month (3 tables, on-demand)
- Lambda: First 1M requests free, then $0.20/M
- API Gateway: First 1M requests free, then $1/M
- CloudWatch Logs: ~$0.50/month (7-day retention)
- Bedrock: Pay per request (~$0.01-0.05 per conversation)

**Total: ~$7-12/month** for prototype testing

## Support

- Issues: Check CloudWatch logs (`/aws/lambda/{function-name}`)
- Questions: See DEPLOY_V1.md troubleshooting
- Next steps: Ready for V2? See v2-backlog/README.md

## License

See LICENSE file in repository root.
