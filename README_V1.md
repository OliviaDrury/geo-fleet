# VVFGeoFleet AgentCore Wrapper - V1 Prototype

Minimal working prototype: Natural language interface to vvfgeofleet vehicle tracking API.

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
  → Bedrock Agent → Action Group → Legacy API
  → Response back to user
```

## V1 Features

✅ Plain English queries  
✅ JWT authentication via Cognito  
✅ User identity in every API call  
✅ Session state tracking (30 min timeout)  
✅ Basic error handling  
✅ CloudWatch logging  

## V1 Limitations

❌ No rate limiting  
❌ No handoff to humans  
❌ No position update confirmation  
❌ No idempotency checks  
❌ No detailed audit logs  
❌ Manual testing only  

See `v2-backlog/README.md` for future features.

## Architecture

**4 Lambda Functions:**
- `agentcore-invoker` - Entry point, forwards to Bedrock
- `action-group` - Calls legacy vvfgeofleet API
- `authorizer` - JWT validation, fetch Cognito groups
- `session-manager` - Retrieve session state

**1 DynamoDB Table:**
- `AgentSessions` - Conversation state (PK=sessionId, SK=STATE, TTL=30min)

**API Gateway:**
- `POST /chat` - Send message
- `GET /session/{id}` - Retrieve session

## File Structure

```
infrastructure/
├── agentcore-wrapper/functions/
│   ├── agentcore-invoker/index.js (100 lines)
│   ├── action-group/index.js (95 lines)
│   ├── authorizer/index.js (80 lines)
│   └── session-manager/index.js (50 lines)
└── vvfgeofleet-agentcore-sam/
    ├── template-v1.yaml (minimal SAM)
    └── deploy-v1.sh

v2-backlog/          # Deferred features
```

## Documents

- **V1_STATUS.md** - Current state summary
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
| FR-17 | Error type handling | ✅ Basic |
| FR-18 | Session state | ✅ |
| FR-25 | 30-min timeout | ✅ |
| NFR-08 | No shared service account | ✅ |

Deferred to V2: FR-03, FR-04, FR-05, FR-13, FR-14, FR-15, FR-19, FR-20, FR-24, FR-26, NFR-03

## Cost Estimate

**V1 Prototype (dev environment, light usage):**
- DynamoDB: ~$1-2/month (on-demand)
- Lambda: First 1M requests free, then $0.20/M
- API Gateway: First 1M requests free, then $1/M
- CloudWatch Logs: ~$0.50/month (7-day retention)
- Bedrock: Pay per request (~$0.01-0.05 per conversation)

**Total: ~$5-10/month** for prototype testing

## Support

- Issues: Check CloudWatch logs (`/aws/lambda/{function-name}`)
- Questions: See DEPLOY_V1.md troubleshooting
- Next steps: Ready for V2? See v2-backlog/README.md

## License

See LICENSE file in repository root.
