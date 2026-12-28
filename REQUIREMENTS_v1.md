# VVFGeoFleet AgentCore Wrapper - Requirements v1.0

## Document Information
- **Version:** 1.0
- **Last Updated:** 2024-12-26
- **Owner:** Olivia Drury (olivia-dru@example.com)
- **Status:** Ready for Implementation

---

## Functional Requirements

| ID | Requirement | Phase |
|----|-------------|-------|
| FR-01 | The system must provide an AgentCore wrapper around the existing vvfgeofleet API. | v1 |
| FR-02 | Users must be able to make requests in plain English through a UI (e.g. "get me the position of vehicle-a"). | v1 |
| FR-03 | If the agent can't understand a request, it asks the user to clarify up to 3 times, then hands it to a human. Clearly unsupported requests skip clarification and go straight to FR-06. | v1 |
| FR-04 | When a request is handed to a human, the user is notified. | v1 |
| FR-05 | Every handed-off request is added to a list for developer review, with its final resolution, to improve the agent. | Next |
| FR-06 | If the agent understands the request but the user lacks permission, no endpoint exists, or the API is failing, the user gets a relevant message and next steps. | v1 |
| FR-07 | GET access is controlled by the auth layer, and the agent doesn't add its own gating. | v1 |
| FR-08 | Position updates (the only POST) are allowed only for users in the authorised auth group. | v1 |
| FR-09 | Every answer states the filters, requirements and assumptions the agent used, and never guesses silently. | v1 |
| FR-10 | The agent translates plain English into valid API parameters and checks required ones before calling. | v1 |
| FR-11 | The agent never invents results. Missing, empty or stale data is reported as such. | v1 |
| FR-12 | Every API call carries the signed-in user's identity, not a shared service account. | v1 |
| FR-13 | Before a position update, the agent shows exactly what will change (vehicle, new position, time) and gets explicit user confirmation. | v1 |
| FR-14 | Position updates are validated before sending (vehicle exists, coordinates in range, sensible timestamp). | v1 |
| FR-15 | Position updates are safe to retry: a repeated request must not create duplicate updates. | Before POST goes live |
| FR-16 | An audit log records who asked for what, what the agent did, and the result. | v1 |
| FR-17 | The agent handles three failure types differently: not understood (clarify), not allowed or not supported (explain and suggest next steps), and API failure (fallback message and contact route). | v1 |
| FR-18 | The interpreted query is kept as structured session state, so users can correct one part without starting over. | v1 |
| FR-19 | Users can see the status of their handed-off requests (waiting, in progress, resolved). | Next |
| FR-20 | Each handoff includes a brief: original request, interpreted query, clarification attempts and reason for escalation. The resolution and who gave it are added afterwards. | Next |
| FR-21 | Large or multi-vehicle results are summarised, paginated, or the user is asked to narrow the request. | Later |
| FR-22 | Data returned by the API is treated as data, never as instructions to the agent. | v1 |
| FR-23 | Results show when the data was last updated. | Later |
| **FR-24** | **Each position update request generates a unique idempotency key (combination of user_id, vehicle_id, coordinates, timestamp).** | **Before POST goes live** |
| **FR-24.1** | **If the same update is confirmed twice within 5 minutes, the second attempt returns success without calling the API.** | **Before POST goes live** |
| **FR-24.2** | **Idempotency cache is stored in ElastiCache/DynamoDB with 5-minute TTL.** | **Before POST goes live** |
| **FR-25** | **Conversation threads expire after 30 minutes of inactivity.** | **v1** |
| **FR-25.1** | **Maximum 20 messages per conversation thread before requiring fresh start.** | **v1** |
| **FR-25.2** | **At message 18, user receives: "We're near the conversation limit. I'll remember your last request if you need to start fresh."** | **v1** |
| **FR-25.3** | **At message 20, user receives: "Let's start a new conversation to keep things clear. Click 'New Request' to continue."** | **v1** |
| **FR-26** | **Users are limited to 60 requests per minute.** | **v1** |
| **FR-26.1** | **When rate limit is exceeded, user receives: "I need a moment to catch up. Please try again shortly."** | **v1** |
| **FR-26.2** | **Position updates are limited to 10 per minute per user.** | **v1** |
| **FR-26.3** | **When a user makes 5+ position update requests within 10 minutes, the system logs a "potential bulk operation" event with the user's ID and use case (if extractable from requests).** | **v1** |
| **FR-26.4** | **Weekly report shows users who triggered FR-26.3, to identify candidates for bulk update API or CSV import feature.** | **Next** |

---

## Non-Functional Requirements

### Performance

| ID | Requirement |
|----|-------------|
| NFR-01 | Simple lookups (e.g. one vehicle's position) return an answer within 3 seconds for 95% of requests, and 8 seconds for 99%. |
| NFR-02 | The UI shows progress within 1 second, so users aren't left staring at a blank box. |
| **NFR-03** | **Agent makes maximum 3 API calls per user request (AgentCore maxIterations = 3).** |
| **NFR-03.1** | **Users are limited to 200 API calls per day (not 200 requests — one request may use multiple calls).** |
| **NFR-03.2** | **When a user reaches 150 API calls (75% threshold), they receive a warning: "You've used 150 of your 200 daily API calls. Remaining: 50."** |
| **NFR-03.3** | **When daily limit is exceeded, user receives: "You've reached your daily limit. If you need more access, contact olivia-dru@example.com with your use case. Your limit resets at midnight UTC."** |
| **NFR-03.4** | **Fleet administrators can override the daily limit for specific users via admin panel or API, with override reason logged for audit. (Out of scope for v1 - users use fallback contact for now)** |
| **NFR-03.5** | **Total execution time per request is capped at 15 seconds (AgentCore timeout = 15s).** |
| **NFR-03.6** | **If execution timeout is exceeded, user receives: "Your request is taking longer than expected and has been stopped to protect system resources. Please try a simpler query, or I can escalate this to our team for manual handling."** |

### Availability and Resilience

| ID | Requirement |
|----|-------------|
| NFR-04 | The agent service meets 99.5% availability, and no more than the old API itself. |
| NFR-05 | Agent failures must not affect other users of the old API. Overload and backend failure are handled separately (rate limits and circuit breakers per endpoint). |
| NFR-06 | When the agent is unavailable, users see a clear fallback message with next steps within 5 seconds. |
| NFR-07 | Failed calls to the old API are retried with backoff and jitter. Position updates are never retried unless they are safe to repeat (FR-15). |

### Security and Privacy

| ID | Requirement |
|----|-------------|
| NFR-08 | All calls use the signed-in user's identity, and the agent has no more access than that user. No shared service account with broad rights. |
| NFR-09 | No user can see another user's data, session state or handoffs, except authorised fleet managers. |
| NFR-10 | Data is encrypted in transit and at rest. |
| NFR-11 | The system is resistant to prompt injection from user input and from API data (FR-22), tested before release and after major changes. |
| NFR-12 | Personal data is kept out of logs where possible, and logs and conversations are kept for 90 days. Check the rules that apply to your organisation, such as Canadian privacy law. |

### Accuracy and Quality

| ID | Requirement |
|----|-------------|
| NFR-13 | On a test set of real questions, the agent picks the correct endpoint at least 95% of the time and the correct parameters at least 90%, before launch. |
| NFR-14 | Zero tolerance for unauthorised data in answers, and for fabricated results. Any such case is treated as an incident. |
| NFR-15 | No position update is sent without explicit user confirmation. |
| NFR-16 | Quality is re-tested whenever the model, prompts or tool descriptions change. |

### Auditability and Observability

| ID | Requirement |
|----|-------------|
| NFR-17 | Every request can be traced from user message to agent decision to API call to response, using a single request ID. |
| NFR-18 | The audit log of position updates is tamper-resistant and kept for 7 years. |
| NFR-19 | Dashboards and alerts track latency, error rate, breaker state, cost per request, clarification rate, handoff rate and user corrections. |
| **NFR-19.1** | **Alert triggered when any user exceeds 180 API calls/day (90% threshold) to identify potential misuse or legitimate power users who may need permanent limit increase.** |

### Scalability and Cost

| ID | Requirement |
|----|-------------|
| NFR-20 | Supports 50 concurrent users at launch and 500 without redesign. |
| NFR-21 | Cost per request is tracked, with a monthly budget alert and a per-user limit. |
| NFR-22 | Repeated identical lookups can be cached for 60 seconds, as long as the answer shows the data time (FR-23). |

### Maintainability and Compatibility

| ID | Requirement |
|----|-------------|
| NFR-23 | No changes to the old API are needed for v1. |
| NFR-24 | A new endpoint can be added without redesigning the agent. |
| NFR-25 | Prompts, tool definitions and permissions are version-controlled, and a bad release can be rolled back within 10 minutes. |
| **NFR-26** | **Agent uses Claude 3.5 Sonnet in Bedrock (us-west-2 region).** |
| **NFR-27** | **Model version and prompt templates are pinned and version-controlled in Git. No manual edits in AWS console.** |
| **NFR-28** | **Temperature is set to 0.0 for deterministic parameter extraction.** |
| **NFR-29** | **All agent data (sessions, logs, audit trail) is stored in Canadian AWS regions (ca-central-1) or compliant regions per Canadian privacy law.** |
| **NFR-30** | **No user data is sent to Bedrock models outside approved regions.** |

### Usability

| ID | Requirement |
|----|-------------|
| NFR-31 | The UI meets accessibility standards (e.g. WCAG 2.2 AA). |
| NFR-32 | Handoff notifications reach the user within 5 minutes of escalation, and the fleet manager's response time target (4 hours) is shown to the user. |

---

## Error Message Design Guidelines

All error and limit messages follow the structure:
```
[What happened] + [Why it matters] + [What to do next]
```

### Message Characteristics

1. **Be Specific About What Happened**
   - ✅ "You've reached your daily limit of 200 API calls"
   - ❌ "An error occurred"

2. **Explain the Impact**
   - Tell the user what they can't do now, not just what went wrong
   - ✅ "Your limit resets at midnight UTC"

3. **Provide Clear Next Steps**
   - **Immediate action:** "Please try a simpler query"
   - **Escalation path:** "Contact olivia-dru@example.com"
   - **Alternative:** "I can escalate this to our team"

4. **Use Plain Language, No Jargon**
   - ✅ "Your request is taking longer than expected"
   - ❌ "AgentCore maxIterations exceeded"

5. **Don't Blame the User**
   - ✅ "You've used 150 of your 200 daily API calls" *(neutral, factual)*
   - ❌ "You sent too many requests"

6. **Show Quantities, Not Just Percentages**
   - ✅ "150 of 200 calls used. Remaining: 50"
   - ❌ "75% quota consumed"

7. **Include a Contact or Override Path**
   - ✅ "Contact olivia-dru@example.com with your use case"
   - ✅ "I can escalate this to our team for manual handling"

8. **Be Consistent Across Error Types**
   - Use the same structure for all errors

---

## Rate Limiting Rationale

**Why These Limits Matter:**

Rate limiting and timeout caps protect the system from three failure modes:

### 1. Runaway Cost
Without limits, a single buggy request or malicious user could trigger hundreds of API calls in a loop. At 200 requests/day averaging 2 API calls each, the system is budgeting ~400 API calls/day total. If one user makes 50 requests that each loop 10 times, that's 500 calls from one user — blowing past the entire daily budget and potentially triggering AWS cost alerts. The 200-call daily cap per user prevents any single user from monopolizing backend resources.

### 2. Backend Overload
The legacy vvfgeofleet API wasn't designed for AI-driven traffic patterns. Traditional users make 1-5 requests in a session. An agent in a reasoning loop could make 20+ calls in 30 seconds trying to "figure out" an ambiguous request. The 3-call-per-request limit prevents the agent from hammering the backend, protecting availability for all users (NFR-05). The 15-second timeout ensures stuck requests don't hold database connections or memory indefinitely.

### 3. Poor User Experience
Users expect near-instant responses. If an agent takes 25+ seconds and still gets the wrong answer, you've wasted their time and backend resources. The 15-second timeout forces the system to either execute quickly or escalate to human handling, which is better for complex requests anyway. The 75% warning (150 calls) gives power users visibility before they hit the wall, so they can prioritize their remaining calls rather than getting cut off mid-task.

**The override path** (NFR-03.4, out of scope for v1) acknowledges that rules-based limits can't predict every legitimate use case. Fleet managers responding to an emergency might genuinely need 300 calls in a day. The human-in-the-loop override preserves flexibility while the logged reason maintains accountability and helps tune limits over time.

---

## Model Configuration Explanation

### NFR-27: Model Version Pinning

**What it means:**
When configuring AgentCore in AWS, you specify:
- **Model:** `anthropic.claude-3-5-sonnet-20241022` (exact version)
- **Prompts:** Instructions for agent behavior (tool descriptions, guidelines)

**Why it's required:**
- **Reproducible:** You can recreate last week's behavior exactly
- **Auditable:** Git shows who changed what prompt and when
- **Rollback:** If new prompt breaks things, revert with `git revert`
- **Testing:** Test prompt changes in staging before production

**Example scenario this prevents:**
```
Day 1: Agent works great
Day 5: Agent starts hallucinating
Day 6: "What changed?" → Check Git → Someone changed prompt
Day 6: Revert prompt → Fixed
```

### NFR-28: Temperature 0.0

**What "temperature" means:**
Temperature controls how "creative" vs "deterministic" the LLM is.

- **Temperature 0.0:** Always picks the most likely next word. Same input = same output.
- **Temperature 0.7:** Adds randomness. Same input = different outputs each time.

**Why 0.0 for this system:**

You're doing parameter extraction, not creative writing:

```
User: "Get position of vehicle-a"

Temperature 0.0 (deterministic):
  → vehicle_id: "vehicle-a"
  → endpoint: GET /api/posizioneByCodiceMezzo/vehicle-a/
  
Temperature 0.7 (creative):
  → Might parse as "vehicle_a" or "vehiclea" or "vehicle-alpha"
  → Inconsistent behavior = bugs
```

**Real-world impact:**
```
Temperature 0.0:
  100 requests for "vehicle-a" → 100 times calls correct endpoint

Temperature 0.7:
  100 requests for "vehicle-a" → 95 times correct, 5 times wrong
  (That's 5% error rate from randomness alone!)
```

---

## Testing & Validation Strategy

### Pre-Launch Testing

#### Unit Tests
- 82+ automated test cases covering FRs (target: 90% pass rate)
- Run on every commit via CI/CD

#### Integration Tests
- End-to-end flows: UI → AgentCore → vvfgeofleet API
- Mock AgentCore responses to test error handling
- Test all permission scenarios

### User Acceptance Testing (UAT)

**Golden Test Set:** 100 curated real-world requests (see `golden_test_set.json`)

| Category | Count | Expected Success |
|----------|-------|------------------|
| Simple GET | 60 | 95% (57/60) |
| Complex multi-part | 25 | 70% (18/25) |
| Position updates | 10 | 90% (9/10) |
| Edge cases | 5 | Handled gracefully |

**Pass Criteria for Production Launch:**
- ✅ ≥80 requests fully satisfied (80% success rate)
- ✅ 0 unauthorized data leaks (security)
- ✅ 0 fabricated results (accuracy)
- ✅ ≤15 human escalations (efficiency)
- ✅ ≤5 wrong endpoint selections (correctness)

### Production Monitoring

Track these metrics weekly:

| Metric | v1 Target | Measured By |
|--------|-----------|-------------|
| Request success rate | ≥80% | CloudWatch logs |
| Correct endpoint selection | ≥95% | Manual audit sample |
| Clarification rate | ≤15% | Agent logs |
| Human escalation rate | ≤10% | SQS queue depth |
| Unauthorized attempts | 0 | Security alerts |
| P95 latency | ≤3s | X-Ray traces |

---

## Wrapped API Endpoints (v1 Scope)

### Read Operations (Safe for Agent)
1. `GET /api/messaggiPosizione/{id}` - Get message by ID
2. `GET /api/posizioneByCodiceMezzo/{vehicleCode}/` - Get vehicle position (note trailing slash for dots)
3. `GET /api/posizioneFlotta` - Get fleet positions
4. `GET /api/posizioneFlotta/perClassi` - Get fleet by class filter
5. `GET /api/prossimita` - Proximity search
6. `GET /api/inRettangolo` - Rectangle bounding box search
7. `GET /api/mezziSilenti` - Find inactive vehicles
8. `GET /api/mezziSilenti/PerClassi` - Inactive vehicles by class
9. `GET /api/classiMezzo` - List vehicle classes with counts
10. `GET /api/percorso/{vehicleCode}/` - Get vehicle path/trajectory
11. `GET /api/statistics` - System statistics

### Write Operations (Require Caution)
1. `POST /api/messaggiPosizione` - Submit position update (requires FR-13 confirmation + FR-14 validation + FR-08 auth check)

### Out of Scope for v1
- WebSocket `/api/PosizioneLive` (future: real-time updates)
- DELETE operations (not supported by API)
- Bulk updates (future: FR-26.4 tracking will inform need)

---

## Next Steps

1. ✅ **Golden test set created** (`golden_test_set.json`)
2. ⏳ **Review golden test set** (manual verification by Olivia)
3. ⏳ **Design AgentCore tool schemas** (map endpoints to tools)
4. ⏳ **Implement validation layer** (coordinates, timestamps, vehicle codes)
5. ⏳ **Build UI** (chat interface with confirmation dialogs)
6. ⏳ **Configure AWS infrastructure** (AgentCore, Lambda, API Gateway, DynamoDB)
7. ⏳ **Implement session state** (FR-18, FR-25)
8. ⏳ **Implement rate limiting** (FR-26, NFR-03)
9. ⏳ **Implement idempotency** (FR-24 - before POST goes live)
10. ⏳ **Run UAT with golden test set** (achieve 80% success)
11. ⏳ **Deploy to production** (after passing UAT)

---

**Document Version:** 1.0  
**Next Review:** After golden test set validation  
**Owner:** olivia-dru@example.com
