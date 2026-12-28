# Implementation Plan: VVFGeoFleet AgentCore Wrapper

## Overview

This implementation plan outlines the tasks required to build the VVFGeoFleet AgentCore Wrapper, a natural language interface for the existing VVFGeoFleet vehicle tracking API. The system uses AWS Bedrock AgentCore with Claude 3.5 Sonnet to interpret plain English requests and execute appropriate API calls.

**Key Deliverables:**
- AWS infrastructure (DynamoDB, Lambda, API Gateway, Bedrock Agent, SQS, SNS)
- Action Group Lambda with 11 tools mapped to Legacy API endpoints
- Authorization and authentication layer with Cognito
- Web UI with chat interface and confirmation dialogs
- Monitoring, alerting, and audit logging
- Security hardening and compliance controls
- Comprehensive testing (unit, integration, golden test set, load, security)

**Implementation Phases:**
1. Infrastructure and authentication (Waves 0-1)
2. Core Lambda and API integration (Waves 2-5)
3. Advanced features and UI (Waves 6-9)
4. Security and testing (Waves 10-13)
5. Documentation and deployment (Waves 14-20)

## Tasks

### 1. Infrastructure Setup

- [x] 1.1 Create AWS SAM project structure for infrastructure as code
  _Requirements: 15, 19, NFR-25, NFR-27_

- [x] 1.2 Define DynamoDB tables (Sessions, RateLimits, AuditLog, IdempotencyKeys, HandoffTable)
  _Requirements: 8, 9, 10, 18, NFR-18_

- [x] 1.3 Create SQS FIFO queue for handoff processing with dead letter queue
  _Requirements: 2, 3, 4, 5_

- [x] 1.4 Configure SNS topics for user and fleet manager notifications
  _Requirements: 2.4, 4, NFR-32_

- [x] 1.5 Set up ElastiCache Redis cluster (optional) or configure DynamoDB for idempotency cache
  _Requirements: 7, 15, 24_

- [x] 1.6 Create API Gateway REST API with CORS configuration
  _Requirements: 1, 13_

- [x] 1.7 Configure CloudWatch log groups, dashboards, and X-Ray tracing
  _Requirements: 21, NFR-17, NFR-19_

**Checkpoint:** Infrastructure provisioned and accessible in AWS console

---

## 2. Authentication and Authorization

- [x] 2.1 Set up AWS Cognito User Pool with user groups (fleet_readers, position_updaters, fleet_managers)
  _Requirements: 4, 8, NFR-08_

- [x] 2.2 Implement Authorization Lambda to extract user identity from JWT and check permissions
  _Requirements: 4.1, 4.2, 4.4, 4.5, NFR-08_

- [x] 2.3 Create Lambda function to inject user context into AgentCore sessions
  _Requirements: 4.1, 12.1_

- [x] 2.4 Add unit tests for authorization logic (permission checks, JWT parsing)
  _Requirements: 4, NFR-09_

**Checkpoint:** Users can authenticate and permissions are enforced

---

## 3. Action Group Lambda Implementation

- [x] 3.1 Create TypeScript/Node.js Lambda function skeleton with AWS SDK v3 and axios dependencies
  _Requirements: 1_

- [-] 3.2 Implement input validation module (coordinates, timestamps, vehicle codes)
  _Requirements: 6.3, 14, NFR-14_

- [-] 3.3 Implement rate limiting logic with DynamoDB (requests/min, API calls/day, position updates/min)
  _Requirements: 10.1, 10.2, 10.3, 10.6, 10.8, NFR-03.1, NFR-03.2, NFR-03.3_

- [ ] 3.4 Implement idempotency key generation and cache lookup
  _Requirements: 7.1, 7.2, 7.3, 15, 24.1, 24.2_

- [ ] 3.5 Implement audit logging with structured payloads
  _Requirements: 8.1, 8.2, 8.3, 8.4, NFR-18_

- [ ] 3.6 Add vehicle code dot-handling logic (append trailing slash if code contains dot)
  _Requirements: 1.3_

- [ ] 3.7 Implement error handling and classification (not understood, not allowed, not supported, API failure)
  _Requirements: 3, 17_

- [ ] 3.8 Add unit tests for validation, rate limiting, idempotency, and error handling
  _Requirements: 6, 7, 10, 14_

**Checkpoint:** Action Group Lambda passes all unit tests

---

## 4. Legacy API Integration Tools

- [ ] 4.1 Implement get_vehicle_current_position tool (GET /api/posizioneByCodiceMezzo)
  _Requirements: 1.1, 1.2, 1.3_

- [ ] 4.2 Implement get_fleet_positions tool (GET /api/posizioneFlotta)
  _Requirements: 1.1, 1.2_

- [ ] 4.3 Implement get_fleet_by_vehicle_classes tool (GET /api/posizioneFlotta/perClassi)
  _Requirements: 1.1, 1.2, 1.3_

- [ ] 4.4 Implement search_vehicles_near_point tool (GET /api/prossimita)
  _Requirements: 1.1, 1.2, 1.3_

- [ ] 4.5 Implement search_vehicles_in_rectangle tool (GET /api/inRettangolo)
  _Requirements: 1.1, 1.2, 1.3_

- [ ] 4.6 Implement get_inactive_vehicles tool (GET /api/mezziSilenti or /api/mezziSilenti/PerClassi)
  _Requirements: 1.1, 1.2_

- [ ] 4.7 Implement get_vehicle_path tool (GET /api/percorso)
  _Requirements: 1.1, 1.2, 1.3_

- [ ] 4.8 Implement get_vehicle_classes tool (GET /api/classiMezzo)
  _Requirements: 1.1_

- [ ] 4.9 Implement get_fleet_statistics tool (GET /api/statistics)
  _Requirements: 1.1_

- [ ] 4.10 Add integration tests for each tool with mock Legacy API responses
  _Requirements: 1_

**Checkpoint:** All read-only tools functional and tested

---

## 5. Position Update Implementation

- [ ] 5.1 Implement validate_position_update tool (pre-flight validation)
  _Requirements: 6.1, 6.3, 14_

- [ ] 5.2 Implement execute_position_update tool (POST /api/messaggiPosizione)
  _Requirements: 6.2, 6.4, 7, 8, 14, 15_

- [ ] 5.3 Add idempotency cache check before API call
  _Requirements: 7.1, 7.2, 7.3, 24.1, 24.2_

- [ ] 5.4 Add tamper-resistant audit log entry for position updates
  _Requirements: 8.3, NFR-18_

- [ ] 5.5 Implement two-step confirmation flow in AgentCore prompts
  _Requirements: 6.1, 6.2, 13_

- [ ] 5.6 Add integration tests for position update flow (validation → confirmation → execution)
  _Requirements: 6, 7, 13, 14, 15_

- [ ] 5.7 Add idempotency tests (repeated confirmed updates within 5 minutes)
  _Requirements: 7, 15, 24_

**Checkpoint:** Position updates work with explicit confirmation and idempotency

---

## 6. AWS Bedrock AgentCore Configuration

- [ ] 6.1 Create Bedrock Agent with Claude 3.5 Sonnet model (anthropic.claude-3-5-sonnet-20241022)
  _Requirements: 15.1, NFR-26_

- [ ] 6.2 Configure agent with temperature 0.0 for deterministic behavior
  _Requirements: 15.4, NFR-28_

- [ ] 6.3 Set maxIterations to 3 (enforces 3 API call limit per request)
  _Requirements: 10.5, NFR-03_

- [ ] 6.4 Set execution timeout to 15 seconds
  _Requirements: 11.1, NFR-03.5_

- [ ] 6.5 Write base agent instructions (transparency, clarification rules, confirmation requirements)
  _Requirements: 2, 5, 6, 9, 11_

- [ ] 6.6 Define Action Group with all 11 tool schemas (JSON schemas for inputs/outputs)
  _Requirements: 1_

- [ ] 6.7 Link Action Group to Lambda function ARN
  _Requirements: 1_

- [ ] 6.8 Configure session management with DynamoDB Sessions table
  _Requirements: 9, 18, 25_

- [ ] 6.9 Version-control agent configuration and prompts in Git
  _Requirements: 15.3, 15.5, NFR-25, NFR-27_

**Checkpoint:** AgentCore configured and responding to test prompts

---

## 7. Handoff Processing

- [ ] 7.1 Implement handoff queue submission logic in Action Group Lambda
  _Requirements: 2.2, 2.5, 3_

- [ ] 7.2 Create Handoff Processor Lambda to poll SQS queue
  _Requirements: 2, 4, 5_

- [ ] 7.3 Implement handoff record creation in DynamoDB HandoffTable
  _Requirements: 2.5, 5, 20_

- [ ] 7.4 Add SNS notification dispatch to users and fleet managers
  _Requirements: 2.4, 4, 20, NFR-32_

- [ ] 7.5 Implement clarification loop logic (3 attempts → escalate)
  _Requirements: 2.1, 2.2, 2.3_

- [ ] 7.6 Add handoff tests (ambiguous requests, clearly unsupported requests)
  _Requirements: 2, 3_

**Checkpoint:** Unclear requests escalate to handoff queue with notifications sent

---

## 8. Session State Management

- [ ] 8.1 Implement session creation and persistence in DynamoDB Sessions table
  _Requirements: 9, 18, 25_

- [ ] 8.2 Add structured query storage for user corrections
  _Requirements: 5.5, 18_

- [ ] 8.3 Implement 30-minute inactivity TTL
  _Requirements: 9.1, 25_

- [ ] 8.4 Add message count tracking with warnings at 18 and limit at 20
  _Requirements: 9.2, 9.3, 9.4, 25.1, 25.2, 25.3_

- [ ] 8.5 Add session state tests (expiration, message limits, corrections)
  _Requirements: 9, 18, 25_

**Checkpoint:** Conversation threads persist correctly and expire appropriately

---

## 9. Web UI Implementation

- [ ] 9.1 Create React/Angular frontend with chat interface
  _Requirements: 1.1, 2_

- [ ] 9.2 Implement JWT authentication with Cognito
  _Requirements: 4, NFR-08_

- [ ] 9.3 Add position update confirmation dialog with summary display
  _Requirements: 6.1, 13_

- [ ] 9.4 Display progress indicators within 1 second of request submission
  _Requirements: 13.3, NFR-02_

- [ ] 9.5 Render agent responses with structured metadata (assumptions, data freshness)
  _Requirements: 5, 23_

- [ ] 9.6 Display handoff notifications and status
  _Requirements: 2.4, 4, 20_

- [ ] 9.7 Implement accessibility features (WCAG 2.2 AA compliance)
  _Requirements: 20.1, NFR-31_

- [ ] 9.8* Add WebSocket support for real-time response streaming (optional)
  _Requirements: NFR-02_

**Checkpoint:** UI functional with authentication, chat, and confirmation dialogs

---

## 10. Monitoring and Observability

- [ ] 10.1 Create CloudWatch dashboard for user experience metrics (success rate, latency, clarification rate, handoff rate)
  _Requirements: 21, NFR-19_

- [ ] 10.2 Create CloudWatch dashboard for system health (Lambda errors, circuit breaker state, DynamoDB throttling)
  _Requirements: 21, NFR-19_

- [ ] 10.3 Create CloudWatch dashboard for security metrics (unauthorized attempts, rate limit violations)
  _Requirements: 21, NFR-19_

- [ ] 10.4 Configure CloudWatch alarms (P95 latency, error rate, circuit breaker, handoff queue depth)
  _Requirements: 21.2, 21.3, NFR-19_

- [ ] 10.5 Set up alert for users exceeding 180 API calls/day (90% threshold)
  _Requirements: 10.9, NFR-19.1_

- [ ] 10.6 Enable X-Ray tracing with request ID propagation
  _Requirements: 8.2, NFR-17_

- [ ] 10.7 Configure cost tracking per request
  _Requirements: 17.5, NFR-21_

**Checkpoint:** Dashboards show real-time metrics and alerts fire correctly

---

## 11. Security Hardening

- [ ] 11.1 Implement prompt injection prevention (input sanitization, data sanitization)
  _Requirements: 12.1, 12.2, 22, NFR-11_

- [ ] 11.2 Enable TLS 1.2+ for all HTTPS connections
  _Requirements: 12.3, NFR-10_

- [ ] 11.3 Enable DynamoDB encryption with AWS KMS
  _Requirements: 12.3, NFR-10_

- [ ] 11.4 Enable ElastiCache encryption at rest
  _Requirements: 12.3, NFR-10_

- [ ] 11.5 Configure CloudWatch Logs encryption
  _Requirements: 12.3, NFR-10_

- [ ] 11.6 Minimize personal data in logs (use user_id instead of email/name)
  _Requirements: 12.4, NFR-12_

- [ ] 11.7 Configure 90-day log retention with automatic deletion
  _Requirements: 12.5, NFR-12_

- [ ] 11.8 Enable Point-in-Time Recovery for AuditLog table (7-year retention for position updates)
  _Requirements: 8.3, NFR-18_

- [ ] 11.9 Deploy all data stores in ca-central-1 (Canada) or compliant regions
  _Requirements: 16.1, NFR-29_

- [ ] 11.10 Verify Bedrock model calls do not send user PII to us-west-2
  _Requirements: 16.2, NFR-30_

**Checkpoint:** Security controls in place and verified

---

## 12. Integration Testing

- [ ] 12.1 Create mock Legacy API for integration testing
  _Requirements: 1_

- [ ] 12.2 Write integration tests for each tool with various parameter combinations
  _Requirements: 1_

- [ ] 12.3 Test error handling (404, 500, timeout from Legacy API)
  _Requirements: 3, 14, 17_

- [ ] 12.4 Test circuit breaker behavior (Legacy API failures)
  _Requirements: 14, NFR-05, NFR-07_

- [ ] 12.5 Test rate limiting enforcement (requests/min, API calls/day, position updates/min)
  _Requirements: 10, NFR-03_

- [ ] 12.6 Test position update confirmation flow end-to-end
  _Requirements: 6, 13, 15_

- [ ] 12.7 Test idempotency (repeated position updates)
  _Requirements: 7, 15, 24_

- [ ] 12.8 Test clarification loop (3 attempts → handoff)
  _Requirements: 2, 3_

- [ ] 12.9 Test session expiration (30-min timeout, 20-message limit)
  _Requirements: 9, 25_

- [ ] 12.10 Test audit log completeness for position updates
  _Requirements: 8_

**Checkpoint:** All integration tests passing

---

## 13. Golden Test Set Validation

- [ ] 13.1 Parse golden_test_set.json and create automated test harness
  _Requirements: 18_

- [ ] 13.2 Run all 100 test cases against staging environment
  _Requirements: 18, NFR-13_

- [ ] 13.3 Verify ≥95% correct endpoint selection (95/100)
  _Requirements: 18.1, NFR-13_

- [ ] 13.4 Verify ≥90% correct parameter extraction (90/100)
  _Requirements: 18.2, NFR-13_

- [ ] 13.5 Verify ≥80% overall success rate (80/100)
  _Requirements: 18.3, NFR-13_

- [ ] 13.6 Manual review of agent responses for fabricated results (must be 0)
  _Requirements: 18.5, NFR-14_

- [ ] 13.7 Verify zero unauthorized data leaks in test results
  _Requirements: 18.4, NFR-14_

- [ ] 13.8 Document failures and iterate on agent prompts or tool schemas
  _Requirements: 18.6, NFR-16_

**Checkpoint:** Golden test set achieves pass criteria (80%+ success, 0 security issues)

---

## 14. Performance and Load Testing

- [ ] 14.1 Run load test with 50 concurrent users for 10 minutes
  _Requirements: 17.1, NFR-20_

- [ ] 14.2 Verify P95 latency ≤3s and P99 latency ≤8s for simple queries
  _Requirements: 13.1, 13.2, NFR-01_

- [ ] 14.3 Run burst test (200 requests in 10 seconds)
  _Requirements: NFR-20_

- [ ] 14.4 Verify DynamoDB does not throttle under load
  _Requirements: 17_

- [ ] 14.5 Verify Lambda cold start impact is acceptable
  _Requirements: 13_

- [ ] 14.6 Test caching effectiveness (identical lookups within 60 seconds)
  _Requirements: 17.3, 17.4, NFR-22_

**Checkpoint:** System meets performance targets under load

---

## 15. Security Testing

- [ ] 15.1 Create prompt injection test suite (20+ patterns)
  _Requirements: 12.2, 22, NFR-11_

- [ ] 15.2 Test unauthorized access attempts (invalid JWT, missing permissions)
  _Requirements: 4, NFR-09_

- [ ] 15.3 Test cross-user data leakage (user A cannot see user B's data)
  _Requirements: 4.5, NFR-09_

- [ ] 15.4 Verify input sanitization (special characters, markdown, SQL injection patterns)
  _Requirements: 12.1, NFR-11_

- [ ] 15.5 Verify Legacy API responses are treated as data, not instructions
  _Requirements: 12.1, 22_

- [ ] 15.6 Conduct penetration testing (optional, recommended before production)
  _Requirements: NFR-11_

**Checkpoint:** Security tests pass with zero vulnerabilities

---

## 16. Documentation

- [ ] 16.1 Write deployment guide (AWS SAM commands, environment setup)
  _Requirements: 19_

- [ ] 16.2 Write operational runbook (monitoring, alerting, incident response)
  _Requirements: 21_

- [ ] 16.3 Document rollback procedure (target: <10 minutes)
  _Requirements: 15.5, NFR-25_

- [ ] 16.4 Write user guide for fleet managers (how to use chat interface, handoff resolution)
  _Requirements: 1, 2_

- [ ] 16.5 Document API rate limits and quota increase request process
  _Requirements: 10, NFR-03_

- [ ] 16.6 Write architecture decision records (ADRs) for key design choices
  _Requirements: 19_

**Checkpoint:** Documentation complete and reviewed

---

## 17. Staging Deployment

- [ ] 17.1 Deploy infrastructure to staging environment
  _Requirements: 15, 19_

- [ ] 17.2 Deploy Action Group Lambda and Authorization Lambda
  _Requirements: 1, 4_

- [ ] 17.3 Configure Bedrock Agent in staging
  _Requirements: 15, NFR-26_

- [ ] 17.4 Deploy Web UI to staging
  _Requirements: 1_

- [ ] 17.5 Run smoke tests to verify deployment
  _Requirements: 18_

- [ ] 17.6 Run golden test set in staging
  _Requirements: 18_

- [ ] 17.7 Conduct UAT with internal users
  _Requirements: 18_

- [ ] 17.8 Address feedback from UAT
  _Requirements: 18_

**Checkpoint:** Staging environment stable and UAT approved

---

## 18. Production Deployment

- [ ] 18.1 Prepare production environment configuration (data residency, rate limits, audit retention)
  _Requirements: 16, NFR-29_

- [ ] 18.2 Deploy infrastructure to production
  _Requirements: 15, 19, NFR-25_

- [ ] 18.3 Deploy Lambda functions to production
  _Requirements: 1, 4_

- [ ] 18.4 Configure Bedrock Agent in production
  _Requirements: 15, NFR-26, NFR-27_

- [ ] 18.5 Deploy Web UI to production
  _Requirements: 1_

- [ ] 18.6 Run smoke tests in production
  _Requirements: 18_

- [ ] 18.7 Enable monitoring and alerting
  _Requirements: 21, NFR-19_

- [ ] 18.8 Monitor initial production usage for 24 hours
  _Requirements: 21_

- [ ] 18.9 Conduct post-launch review and document lessons learned
  _Requirements: 19_

**Checkpoint:** Production deployment successful, monitoring active

---

## Notes

- **Optional tasks** are marked with asterisk (*) - these can be deferred if needed
- **Checkpoints** are natural review points; ensure all tasks in a section pass before proceeding
- **Dependencies** are captured in the Task Dependency Graph below
- **Testing** should be ongoing throughout development, not just in dedicated testing waves
- **Security** considerations should be top-of-mind in every task, not just in the security hardening section
- **Data residency** (ca-central-1) must be verified before production deployment
- **Rate limits** can be adjusted based on actual usage patterns after launch
- **Golden test set** validation is the primary acceptance criterion for production readiness

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "1.2", "1.3", "1.4", "1.5", "1.6", "1.7"] },
    { "id": 1, "tasks": ["2.1", "2.2", "2.3", "3.1"] },
    { "id": 2, "tasks": ["2.4", "3.2", "3.3", "3.4", "3.5", "3.6", "3.7"] },
    { "id": 3, "tasks": ["3.8", "4.1", "4.2", "4.3", "4.4", "4.5", "4.6", "4.7", "4.8", "4.9"] },
    { "id": 4, "tasks": ["4.10", "5.1", "5.2", "5.3", "5.4", "5.5"] },
    { "id": 5, "tasks": ["5.6", "5.7", "6.1", "6.2", "6.3", "6.4", "6.5", "6.6", "6.7"] },
    { "id": 6, "tasks": ["6.8", "6.9", "7.1", "7.2", "7.3", "7.4", "7.5"] },
    { "id": 7, "tasks": ["7.6", "8.1", "8.2", "8.3", "8.4"] },
    { "id": 8, "tasks": ["8.5", "9.1", "9.2", "9.3", "9.4", "9.5", "9.6", "9.7"] },
    { "id": 9, "tasks": ["10.1", "10.2", "10.3", "10.4", "10.5", "10.6", "10.7"] },
    { "id": 10, "tasks": ["11.1", "11.2", "11.3", "11.4", "11.5", "11.6", "11.7", "11.8", "11.9", "11.10"] },
    { "id": 11, "tasks": ["12.1", "12.2", "12.3", "12.4", "12.5", "12.6", "12.7", "12.8", "12.9", "12.10"] },
    { "id": 12, "tasks": ["13.1", "13.2", "13.3", "13.4", "13.5", "13.6", "13.7", "13.8"] },
    { "id": 13, "tasks": ["14.1", "14.2", "14.3", "14.4", "14.5", "14.6", "15.1", "15.2", "15.3", "15.4", "15.5", "15.6"] },
    { "id": 14, "tasks": ["16.1", "16.2", "16.3", "16.4", "16.5", "16.6"] },
    { "id": 15, "tasks": ["17.1", "17.2", "17.3", "17.4"] },
    { "id": 16, "tasks": ["17.5", "17.6", "17.7"] },
    { "id": 17, "tasks": ["17.8"] },
    { "id": 18, "tasks": ["18.1", "18.2", "18.3", "18.4", "18.5"] },
    { "id": 19, "tasks": ["18.6", "18.7"] },
    { "id": 20, "tasks": ["18.8", "18.9"] }
  ]
}
```
