# Coverage Gaps - Where to Be Defensive

## 🔴 Critical Gaps (Not Covered)

### 1. **Idempotency - Duplicate Position Updates**
**Risk:** User clicks "yes" twice → position updated twice

**What's NOT covered:**
- FR-24: Idempotency key generation
- FR-24.1: 5-minute duplicate detection
- FR-24.2: ElastiCache/DynamoDB idempotency cache

**Current behavior:**
```
User: "Update vehicle-123 to 45.5, -73.6"
Agent: "Confirm?"
User: "yes"
Agent: → Calls legacy API ✓

User: "yes" (clicks again by accident)
Agent: → Calls legacy API AGAIN ✗
```

**Where to be defensive:**
- If user confirms twice within 5 minutes
- If network retry causes duplicate request
- If user refreshes browser during update

**Workaround for now:**
- Document: "Don't confirm twice"
- Monitor audit logs for duplicate API_CALL events
- Check legacy API has its own deduplication

---

### 2. **Daily API Call Quotas**
**Risk:** User burns through 200 calls in an hour, bill explodes

**What's NOT covered:**
- NFR-03.1: 200 API calls/day limit
- NFR-03.2: Warning at 150 calls
- NFR-03.3: Quota exceeded message
- NFR-03.4: Admin override

**Current behavior:**
```
User makes 300 requests in 2 hours:
- First 60/min: ✓ Allowed (rate limit passes)
- Next 240: ✓ Allowed (no daily quota check)
- Bill: Charges for all 300 calls
```

**Where to be defensive:**
- Heavy users (automated scripts, bulk queries)
- Shared accounts
- Testing/staging environments

**Workaround for now:**
- Monitor audit logs daily
- Alert if single user > 100 calls/day
- Block obvious abuse manually

---

### 3. **Position Update Rate Limiting**
**Risk:** User submits 20 position updates in 1 minute

**What's NOT covered:**
- FR-26.2: 10 position updates/min limit
- FR-26.3: Bulk operation detection
- FR-26.4: Weekly bulk-use report

**Current behavior:**
```
User confirms 20 position updates in 1 minute:
- All 20 go through (only general 60/min limit applies)
- No detection of bulk operation
```

**Where to be defensive:**
- Users updating entire fleet at once
- Scripts automating position updates
- Migration scenarios

**Workaround for now:**
- Check if user has `position_updaters` permission
- Warn users: "For bulk updates, contact support"
- Monitor audit log for `API_CALL` with `POST /position`

---

### 4. **Human Handoff - Stuck Users**
**Risk:** Agent can't understand request, user has no escalation path

**What's NOT covered:**
- FR-03: Clarification loop (3 attempts)
- FR-04: Handoff notification
- FR-05: Handoff resolution tracking
- FR-19: Handoff status query
- FR-20: Handoff brief with context

**Current behavior:**
```
User: "Show me the vehicles in zone alpha"
Agent: "I don't understand 'zone alpha'"
User: "Zone alpha is the north sector"
Agent: "I don't understand 'zone alpha'"
User: [stuck, no help button]
```

**Where to be defensive:**
- Complex queries
- Edge cases not in training data
- Regional terminology
- New feature requests

**Workaround for now:**
- Document: "If stuck, contact olivia-dru@example.com"
- Monitor for repeated failed requests (audit log)
- Agent should say: "I can't help with that. Contact support at..."

---

### 5. **Input Validation - API Injection**
**Risk:** Malicious input breaks legacy API or causes errors

**What's partially covered:**
- ✅ Coordinates validated (lat/lon range)
- ❌ Vehicle IDs not validated
- ❌ Timestamps not validated (format, range)
- ❌ Query parameters not sanitized

**Current behavior:**
```javascript
// Action group just passes parameters through:
params = { vehicleId: "'; DROP TABLE vehicles;--" }
url = `${LEGACY_API_BASE_URL}/vehicle/${params.vehicleId}`
// Legacy API receives malicious input
```

**Where to be defensive:**
- Vehicle IDs: check format (alphanumeric, length)
- Timestamps: validate ISO 8601, not in future
- Query strings: sanitize special characters
- File paths: reject if includes `/`, `..`, etc.

**Workaround for now:**
- Trust Bedrock Agent to sanitize (not ideal)
- Hope legacy API validates inputs (verify this!)
- Monitor for 400/500 errors from legacy API

---

### 6. **Session Hijacking**
**Risk:** Attacker reuses someone else's session ID

**What's partially covered:**
- ✅ JWT validates user identity
- ✅ Session has user_id field
- ❌ Session-manager doesn't re-verify JWT on retrieval
- ❌ No session invalidation on suspicious activity

**Current behavior:**
```
1. Alice gets sessionId: SESSION#alice#123
2. Alice shares URL with sessionId to Bob
3. Bob calls GET /session/SESSION#alice#123
4. Session-manager checks: session.user_id == Bob's JWT userId?
5. If Bob's JWT is valid but different user → Forbidden ✓
6. If Bob steals Alice's JWT → Can access session ✗
```

**Where to be defensive:**
- Shared computers
- Session IDs in URL parameters (should be in body)
- Long-lived sessions (30 min is good)

**Workaround for now:**
- ✅ Already checking session ownership in session-manager
- Document: "Don't share session IDs"
- Monitor for session access from multiple IPs (not implemented)

---

### 7. **Error Message Leakage**
**Risk:** Error messages reveal system internals

**What's partially covered:**
- ✅ Generic error messages to user
- ❌ Stack traces might leak in CloudWatch logs
- ❌ DynamoDB errors might expose table names
- ❌ Bedrock errors might expose agent IDs

**Current behavior:**
```javascript
// If DynamoDB fails:
catch (error) {
  console.error('Session update failed:', error); // Full error in logs
  // Non-critical, continue
}
// User doesn't see error ✓
// But CloudWatch logs have AWS internals ✗
```

**Where to be defensive:**
- Production logs (dev is fine)
- Error responses to users
- Audit log details

**Workaround for now:**
- ✅ User-facing errors are generic
- Review CloudWatch log group permissions
- Don't log sensitive data (we don't currently)

---

## 🟡 Moderate Gaps (Be Aware)

### 8. **Confirmation Timeout - Stale Pending Updates**
**What happens:**
```
1. User: "Update vehicle-123..."
2. Agent: "Confirm?"
3. User: [walks away]
4. 5 minutes pass
5. TTL expires, pending update deleted ✓
6. User: "yes" [after 6 minutes]
7. Agent: Processes "yes" as new query (no pending update)
```

**Impact:** User confused, but no data corruption

**Workaround:**
- Document: "Confirm within 5 minutes"
- Agent should say: "That confirmation expired. Please start over."

---

### 9. **Rate Limit Per Session vs Per User**
**What's covered:**
- ✅ 60 requests/min per USER

**What's NOT covered:**
- Opening 10 browser tabs = 10 sessions
- Each session uses same userId
- All 10 share the 60/min limit ✓
- But confusing UX if limit hit

**Workaround:**
- Document: "Use one tab at a time"
- Rate limit message is per-user, not per-session

---

### 10. **Coordinate Precision - Rounding Errors**
**What's validated:**
```javascript
const lat = parseFloat(details.latitude);
// What if details.latitude = "45.123456789012345"?
// JavaScript float precision might round it
```

**Impact:** Position slightly off (<1 meter)

**Workaround:**
- Round to 6 decimal places (done in confirmation message)
- Legacy API should use same precision

---

## ✅ What IS Covered (You're Safe Here)

1. ✅ **Authentication** - JWT validated, Cognito groups checked
2. ✅ **Authorization** - User identity in every API call
3. ✅ **Rate Limiting (60/min)** - DynamoDB counter with TTL
4. ✅ **Audit Logging** - 90-day retention, queryable
5. ✅ **Position Confirmation** - Two-step with coordinate validation
6. ✅ **Session Ownership** - Can't access other users' sessions
7. ✅ **Session Expiry** - 30-min TTL
8. ✅ **CORS** - Configured in API Gateway
9. ✅ **Error Handling** - Try/catch with fallbacks
10. ✅ **Fail-Safe Rate Limit** - Allows request if DynamoDB down

---

## 🎯 Defensive Checklist for Production

Before going live, add:

1. **Idempotency cache** (critical for position updates)
2. **Daily API quotas** (critical for cost control)
3. **Input validation** in action-group:
   - Vehicle ID format
   - Timestamp range
   - String length limits
4. **Human handoff** flow (critical for UX)
5. **CloudWatch alarms**:
   - Rate limit hit > 10 times/hour
   - API errors > 5% of requests
   - Position updates > 50/day per user
6. **Review legacy API's own validation** (don't trust it blindly)

---

## 📋 Quick Reference

| Feature | Covered? | Risk if Missing |
|---------|----------|----------------|
| Auth (JWT) | ✅ | High - but covered |
| Session ownership | ✅ | Medium - but covered |
| Rate limit (60/min) | ✅ | Medium - but covered |
| Audit logging | ✅ | Low - but covered |
| Position confirmation | ✅ | High - but covered |
| **Idempotency** | ❌ | **High - duplicate updates** |
| **Daily quotas** | ❌ | **High - cost explosion** |
| **Position rate limit** | ❌ | **Medium - bulk abuse** |
| **Human handoff** | ❌ | **Medium - stuck users** |
| **Input validation** | ⚠️ Partial | **Medium - API errors** |

---

## 🛡️ For Now (Before V2)

**Monitor these in audit logs:**
1. Duplicate `API_CALL` events within 5 seconds
2. Users with >100 calls/day
3. `POST /position` calls >10/min
4. Repeated `ERROR` events
5. Same sessionId with multiple userIds

**Document these for users:**
1. "Don't confirm position updates twice"
2. "For bulk updates, contact support"
3. "If stuck, email olivia-dru@example.com"
4. "Use one browser tab at a time"
5. "Confirm position updates within 5 minutes"

**Alert on these:**
```bash
# Daily check
aws dynamodb query \
  --table-name dev-AuditLog \
  --key-condition-expression "PK = :pk" \
  --filter-expression "event_type = :type" \
  --expression-attribute-values '{
    ":pk":{"S":"USER#any-user-id"},
    ":type":{"S":"API_CALL"}
  }' | jq '.Count'
# If Count > 200 for single user → investigate
```
