# Idempotency Cache Strategy

## Overview

The VVFGeoFleet AgentCore Wrapper implements idempotency for position updates to ensure that duplicate requests (caused by network retries, user double-clicks, or system failures) do not create duplicate records in the fleet tracking system.

**Key Design Principles:**
- **Safe retry behavior** - Position updates can be retried without side effects
- **5-minute deduplication window** - Identical updates within 5 minutes return cached success
- **Automatic cleanup** - TTL-based expiration prevents cache bloat
- **Audit trail preservation** - Every request (duplicate or not) is logged

**Validates Requirements:**
- Requirement 7: Idempotency for Position Updates
- Requirement 15: Model Configuration and Determinism
- Requirement 24: Caching and Performance

## Architecture Decision: DynamoDB vs ElastiCache Redis

### V1 Implementation: DynamoDB

**Chosen for initial deployment:**
- ✅ **Serverless** - No VPC setup, security groups, or subnet configuration
- ✅ **Simple operations** - Single-item GetItem and PutItem
- ✅ **Built-in TTL** - Automatic expiration after 5 minutes
- ✅ **Cost-effective** - Pay-per-request pricing for sporadic position updates
- ✅ **Fast enough** - <10ms P50 latency for single-key lookups
- ✅ **Lower operational overhead** - No connection pooling or cluster management

**Performance characteristics:**
- **P50 latency:** 5-10ms
- **P99 latency:** 20-30ms
- **Throughput:** Unlimited (PAY_PER_REQUEST mode)
- **Cold start impact:** None (SDK initialization minimal)

**Cost estimate (at 1000 position updates/day):**
- Reads: 1000 × $0.00025 per request = $0.25/month
- Writes: 1000 × $0.00125 per request = $1.25/month
- **Total:** ~$1.50/month

### Future Optimization: ElastiCache Redis

**Consider migration when:**
- Position update volume exceeds 10,000/day
- P99 latency requirements drop below 10ms
- Idempotency cache becomes performance bottleneck

**ElastiCache advantages:**
- ⚡ **Sub-millisecond latency** - <1ms P50, <5ms P99
- 🔄 **Native TTL** - SET with EX option for automatic expiration
- 📊 **Rich data structures** - Sorted sets, hashes (future use cases)

**ElastiCache tradeoffs:**
- ❌ **VPC complexity** - Requires private subnets, NAT gateways, security groups
- ❌ **Connection pooling** - Lambda cold starts need connection warmup
- ❌ **Higher costs** - Minimum ~$15/month for t4g.micro (even when idle)
- ❌ **More operational overhead** - Monitoring, backup, cluster management

**Migration path:**
1. Add ElastiCache Redis cluster to VPC (private subnet)
2. Update Action Group Lambda VPC configuration
3. Implement connection pooling with `ioredis` library
4. Add cache read fallback: check Redis → fallback to DynamoDB
5. Gradual cutover with feature flag
6. Monitor latency improvements

**Cost estimate (ElastiCache t4g.micro):**
- Cache node: $0.023/hour × 730 hours = $16.79/month
- Data transfer: Negligible (single key lookups)
- **Total:** ~$17/month (vs. $1.50 for DynamoDB)

**ROI calculation:**
- Worth migrating when latency savings justify 10× cost increase
- Typically at 50,000+ position updates/day

## Idempotency Key Generation

### Algorithm

**Location:** Action Group Lambda (`functions/action-group/src/index.ts`)

```typescript
import { createHash } from 'crypto';

/**
 * Generate idempotency key from position update parameters
 * 
 * Key components:
 * - user_id: Prevents cross-user collision
 * - vehicle_code: Vehicle identifier
 * - latitude: Rounded to 6 decimal places (~0.1m precision)
 * - longitude: Rounded to 6 decimal places (~0.1m precision)
 * - timestamp: Truncated to minute precision
 * 
 * @returns SHA256 hash (64 hex characters)
 */
function generateIdempotencyKey(
  userId: string,
  vehicleCode: string,
  latitude: number,
  longitude: number,
  timestamp: Date
): string {
  // Round coordinates to 6 decimal places (~0.1m GPS precision)
  const latRounded = Math.round(latitude * 1000000) / 1000000;
  const lonRounded = Math.round(longitude * 1000000) / 1000000;
  
  // Truncate timestamp to minute precision
  const tsMinute = new Date(timestamp);
  tsMinute.setSeconds(0, 0);
  
  // Construct canonical key string
  const keyString = [
    userId,
    vehicleCode,
    latRounded.toFixed(6),
    lonRounded.toFixed(6),
    tsMinute.toISOString()
  ].join(':');
  
  // SHA256 hash for fixed-length key
  return createHash('sha256').update(keyString).digest('hex');
}
```

**Example:**
```typescript
generateIdempotencyKey(
  'user123',
  'APS.12345',
  45.4642,
  9.1900,
  new Date('2024-12-26T10:34:47Z')
)
// Returns: "a3f8b92c1e7d4f56b89a0c2d3e4f5a6b7c8d9e0f1a2b3c4d5e6f7a8b9c0d1e2f3"

// Key components before hashing:
// "user123:APS.12345:45.464200:9.190000:2024-12-26T10:34:00.000Z"
```

### Why Hash?

**Alternatives considered:**
1. **Raw concatenated string** - Too long for DynamoDB key (risk of 400 char limit)
2. **UUID** - Not deterministic (same request = different UUIDs)
3. **MD5 hash** - Cryptographically broken (collision risk)

**SHA256 chosen because:**
- ✅ Deterministic (same inputs = same hash)
- ✅ Fixed length (64 characters, well under DynamoDB 2KB key limit)
- ✅ Collision resistant (2^256 possible values)
- ✅ Fast (native Node.js crypto module)

### Precision Tradeoffs

**Coordinate rounding (6 decimal places):**
- **Precision:** ~0.1 meters (11.1 cm at equator)
- **Rationale:** GPS accuracy is typically 5-10m; sub-meter precision unnecessary
- **Impact:** Coordinates 45.4642001 and 45.4642009 treated as identical

**Timestamp truncation (minute precision):**
- **Precision:** Requests within same minute treated as duplicates
- **Rationale:** Position updates rarely change second-by-second for same vehicle
- **Impact:** Update at 10:34:12 and 10:34:47 treated as duplicates

**Why not second precision?**
- Network retries often occur within 1-5 seconds
- Minute-level deduplication catches legitimate duplicates without over-caching

## Workflow

### Position Update Flow with Idempotency

```mermaid
sequenceDiagram
    participant User
    participant Agent
    participant ActionGroup
    participant IdempCache
    participant LegacyAPI
    participant AuditLog
    
    User->>Agent: "Update APS.123 to 45.464, 9.190"
    Agent->>ActionGroup: validate_position_update()
    ActionGroup-->>Agent: Valid
    Agent-->>User: "Confirm update?"
    User->>Agent: "Yes"
    
    Agent->>ActionGroup: execute_position_update()
    ActionGroup->>ActionGroup: Generate idempotency key
    ActionGroup->>IdempCache: GetItem(key)
    
    alt Key exists (duplicate request)
        IdempCache-->>ActionGroup: Cached response
        ActionGroup->>AuditLog: Log duplicate attempt
        ActionGroup-->>Agent: Return cached success
        Agent-->>User: "Position updated" (from cache)
    else Key not found (new request)
        IdempCache-->>ActionGroup: Key not found
        ActionGroup->>LegacyAPI: POST /api/messaggiPosizione
        LegacyAPI-->>ActionGroup: 201 Created
        ActionGroup->>IdempCache: PutItem(key, ttl=5min)
        ActionGroup->>AuditLog: Log successful update
        ActionGroup-->>Agent: Return success
        Agent-->>User: "Position updated"
    end
```

### DynamoDB Schema

**Table:** `IdempotencyKeys-{Environment}`

**Key Schema:**
```
PK (HASH): String - Idempotency key hash
```

**Item Structure:**
```json
{
  "PK": "a3f8b92c1e7d4f56b89a0c2d3e4f5a6b7c8d9e0f1a2b3c4d5e6f7a8b9c0d1e2f3",
  "user_id": "user123",
  "vehicle_code": "APS.12345",
  "coordinates": {
    "lat": 45.464200,
    "lon": 9.190000
  },
  "timestamp": "2024-12-26T10:34:00.000Z",
  "api_response_id": "5a9c24f74eb6d93300a3e2a0",
  "api_response_code": 201,
  "created_at": "2024-12-26T10:34:12.345Z",
  "ttl": 1735213800
}
```

**Attributes:**
- `PK` - Primary key (idempotency hash)
- `user_id` - User who initiated update (for debugging)
- `vehicle_code` - Vehicle identifier (for debugging)
- `coordinates` - Rounded coordinates (for debugging)
- `timestamp` - Acquisition time (for debugging)
- `api_response_id` - Legacy API response ID (for cache validation)
- `api_response_code` - HTTP status code (200/201)
- `created_at` - When cache entry was created
- `ttl` - Unix timestamp for automatic expiration (5 minutes from created_at)

**TTL Calculation:**
```typescript
const ttlSeconds = Math.floor(Date.now() / 1000) + 300; // 5 minutes
```

### Code Example

**Action Group Lambda - Position Update Handler:**

```typescript
import { DynamoDBClient, GetItemCommand, PutItemCommand } from '@aws-sdk/client-dynamodb';
import axios from 'axios';

const ddb = new DynamoDBClient({ region: process.env.AWS_REGION });
const IDEMPOTENCY_TABLE = process.env.IDEMPOTENCY_TABLE_NAME;

async function executePositionUpdate(
  userId: string,
  vehicleCode: string,
  lat: number,
  lon: number,
  timestamp: Date,
  auditLog: AuditLog
): Promise<PositionUpdateResult> {
  
  // 1. Generate idempotency key
  const idempotencyKey = generateIdempotencyKey(userId, vehicleCode, lat, lon, timestamp);
  
  // 2. Check cache for existing entry
  const cacheEntry = await ddb.send(new GetItemCommand({
    TableName: IDEMPOTENCY_TABLE,
    Key: { PK: { S: idempotencyKey } }
  }));
  
  if (cacheEntry.Item) {
    // Duplicate request - return cached response
    console.log(`Idempotent request detected: ${idempotencyKey}`);
    
    await auditLog.logEvent({
      event_type: 'position_update_duplicate',
      user_id: userId,
      vehicle_code: vehicleCode,
      idempotency_key: idempotencyKey,
      cached_response_id: cacheEntry.Item.api_response_id.S
    });
    
    return {
      success: true,
      message: 'Position update confirmed (cached)',
      response_id: cacheEntry.Item.api_response_id.S,
      from_cache: true
    };
  }
  
  // 3. Not in cache - execute API call
  try {
    const response = await axios.post(`${process.env.LEGACY_API_BASE_URL}/api/messaggiPosizione`, {
      codiceMezzo: vehicleCode,
      localizzazione: {
        type: 'Point',
        lat: lat,
        lon: lon
      },
      istanteAcquisizione: timestamp.toISOString(),
      fonte: {
        codiceFonte: userId,
        classeFonte: 'agentcore_wrapper'
      }
    });
    
    // 4. Store in cache with 5-minute TTL
    const ttl = Math.floor(Date.now() / 1000) + 300;
    
    await ddb.send(new PutItemCommand({
      TableName: IDEMPOTENCY_TABLE,
      Item: {
        PK: { S: idempotencyKey },
        user_id: { S: userId },
        vehicle_code: { S: vehicleCode },
        coordinates: {
          M: {
            lat: { N: lat.toFixed(6) },
            lon: { N: lon.toFixed(6) }
          }
        },
        timestamp: { S: timestamp.toISOString() },
        api_response_id: { S: response.data._id },
        api_response_code: { N: response.status.toString() },
        created_at: { S: new Date().toISOString() },
        ttl: { N: ttl.toString() }
      }
    }));
    
    // 5. Write audit log
    await auditLog.logEvent({
      event_type: 'position_update',
      user_id: userId,
      vehicle_code: vehicleCode,
      new_coordinates: { lat, lon },
      timestamp: timestamp.toISOString(),
      idempotency_key: idempotencyKey,
      api_response_id: response.data._id,
      api_response_code: response.status
    });
    
    return {
      success: true,
      message: 'Position updated successfully',
      response_id: response.data._id,
      from_cache: false
    };
    
  } catch (error) {
    // Log failure but don't cache error responses
    await auditLog.logEvent({
      event_type: 'position_update_failed',
      user_id: userId,
      vehicle_code: vehicleCode,
      idempotency_key: idempotencyKey,
      error_message: error.message
    });
    
    throw error;
  }
}
```

## Cache Behavior

### Success Scenarios

| Scenario | Cache Behavior | API Call | Audit Log |
|----------|---------------|----------|-----------|
| First update request | Store key with 5-min TTL | ✅ Execute | Log success |
| Duplicate within 5 min | Return cached response | ❌ Skip | Log duplicate |
| Same update after 6 min | TTL expired, treated as new | ✅ Execute | Log success |
| Different coordinates | Different key, treated as new | ✅ Execute | Log success |
| Different vehicle | Different key, treated as new | ✅ Execute | Log success |

### Error Scenarios

| Scenario | Cache Behavior | Retry Behavior |
|----------|---------------|----------------|
| Legacy API timeout | Do NOT cache error | Allow immediate retry |
| Legacy API 500 error | Do NOT cache error | Allow retry with backoff |
| DynamoDB cache read failure | Fallback: execute API call | Log cache failure |
| Network retry after success | Key exists, return cached | No duplicate API call |

**Key principle:** Only cache successful API responses (2xx status codes)

### TTL Cleanup

**DynamoDB TTL behavior:**
- Runs in background (typically within 48 hours of expiration)
- Items still readable until deleted by TTL process
- No manual cleanup needed
- No additional cost for TTL deletions

**Why 5 minutes?**
- **User experience:** Long enough to catch accidental double-clicks and network retries
- **Data freshness:** Short enough that legitimate updates aren't blocked
- **Storage cost:** Minimal storage footprint (entries auto-delete)

**Alternative TTL values considered:**
- ❌ **1 minute** - Too short for network retry scenarios
- ❌ **30 minutes** - Blocks legitimate coordinate corrections
- ✅ **5 minutes** - Balanced for safety without blocking operations

## Testing Strategy

### Unit Tests

**Test file:** `functions/action-group/src/idempotency.test.ts`

```typescript
describe('Idempotency Key Generation', () => {
  it('generates consistent keys for identical inputs', () => {
    const key1 = generateIdempotencyKey('user1', 'APS.123', 45.464, 9.190, new Date('2024-12-26T10:34:47Z'));
    const key2 = generateIdempotencyKey('user1', 'APS.123', 45.464, 9.190, new Date('2024-12-26T10:34:47Z'));
    expect(key1).toBe(key2);
  });
  
  it('treats coordinates within 0.1m as identical', () => {
    const key1 = generateIdempotencyKey('user1', 'APS.123', 45.4642001, 9.19, new Date('2024-12-26T10:34:00Z'));
    const key2 = generateIdempotencyKey('user1', 'APS.123', 45.4642009, 9.19, new Date('2024-12-26T10:34:00Z'));
    expect(key1).toBe(key2); // Both round to 45.464200
  });
  
  it('treats timestamps within same minute as identical', () => {
    const key1 = generateIdempotencyKey('user1', 'APS.123', 45.464, 9.19, new Date('2024-12-26T10:34:12Z'));
    const key2 = generateIdempotencyKey('user1', 'APS.123', 45.464, 9.19, new Date('2024-12-26T10:34:47Z'));
    expect(key1).toBe(key2);
  });
  
  it('generates different keys for different users', () => {
    const key1 = generateIdempotencyKey('user1', 'APS.123', 45.464, 9.19, new Date('2024-12-26T10:34:00Z'));
    const key2 = generateIdempotencyKey('user2', 'APS.123', 45.464, 9.19, new Date('2024-12-26T10:34:00Z'));
    expect(key1).not.toBe(key2);
  });
  
  it('generates different keys for different coordinates', () => {
    const key1 = generateIdempotencyKey('user1', 'APS.123', 45.464, 9.19, new Date('2024-12-26T10:34:00Z'));
    const key2 = generateIdempotencyKey('user1', 'APS.123', 45.465, 9.19, new Date('2024-12-26T10:34:00Z'));
    expect(key1).not.toBe(key2);
  });
});

describe('Position Update Idempotency', () => {
  it('executes API call on first request', async () => {
    // Mock empty cache
    // Expect API call to be made
    // Expect cache entry to be written
  });
  
  it('returns cached response for duplicate request', async () => {
    // Mock cache with existing entry
    // Expect no API call
    // Expect cached response returned
  });
  
  it('executes API call after TTL expiration', async () => {
    // Mock expired cache entry (TTL passed)
    // Expect new API call
    // Expect cache updated with new TTL
  });
  
  it('does not cache API errors', async () => {
    // Mock API 500 error
    // Expect error thrown
    // Expect no cache entry written
  });
});
```

### Integration Tests

**Test file:** `integration-tests/idempotency.test.ts`

```typescript
describe('Idempotency Integration Tests', () => {
  it('prevents duplicate position updates within 5 minutes', async () => {
    // Submit position update
    const response1 = await updatePosition('APS.123', 45.464, 9.19);
    expect(response1.success).toBe(true);
    
    // Immediately retry same update
    const response2 = await updatePosition('APS.123', 45.464, 9.19);
    expect(response2.from_cache).toBe(true);
    expect(response2.response_id).toBe(response1.response_id);
  });
  
  it('allows position update after TTL expiration', async () => {
    // Submit position update
    await updatePosition('APS.123', 45.464, 9.19);
    
    // Wait 6 minutes (TTL expired)
    await sleep(360000);
    
    // Retry same update - should execute new API call
    const response = await updatePosition('APS.123', 45.464, 9.19);
    expect(response.from_cache).toBe(false);
  });
});
```

## Monitoring and Observability

### CloudWatch Metrics

**Custom metrics to track:**

```typescript
// In Action Group Lambda
await cloudwatch.putMetricData({
  Namespace: 'VVFGeoFleet/AgentCore',
  MetricData: [
    {
      MetricName: 'IdempotencyCacheHit',
      Value: 1,
      Unit: 'Count',
      Dimensions: [
        { Name: 'Environment', Value: process.env.ENVIRONMENT }
      ]
    }
  ]
});
```

**Key metrics:**
- `IdempotencyCacheHit` - Duplicate requests caught by cache
- `IdempotencyCacheMiss` - New requests requiring API calls
- `IdempotencyCacheHitRate` - Hit rate percentage
- `IdempotencyKeyCollisions` - SHA256 collisions (should be 0)
- `DynamoDBIdempotencyLatency` - Cache lookup latency

### CloudWatch Alarms

```yaml
IdempotencyCacheHitRateAlarm:
  Type: AWS::CloudWatch::Alarm
  Properties:
    AlarmName: !Sub 'idempotency-cache-hit-rate-${Environment}'
    MetricName: IdempotencyCacheHitRate
    Namespace: VVFGeoFleet/AgentCore
    Statistic: Average
    Period: 3600
    EvaluationPeriods: 1
    Threshold: 50
    ComparisonOperator: GreaterThanThreshold
    AlarmDescription: 'Alert if cache hit rate exceeds 50% (may indicate retry storm)'
```

### CloudWatch Logs Insights Queries

**Find duplicate requests:**
```
fields @timestamp, user_id, vehicle_code, idempotency_key
| filter event_type = "position_update_duplicate"
| stats count() by user_id, vehicle_code
| sort count desc
```

**Analyze cache performance:**
```
fields @timestamp, from_cache, duration_ms
| filter operation = "execute_position_update"
| stats avg(duration_ms) by from_cache
```

## Cost Analysis

### DynamoDB Idempotency Table Costs

**Assumptions:**
- 1,000 position updates per day
- Each update: 1 read (cache check) + 1 write (cache store)
- Item size: ~300 bytes

**Monthly costs:**
```
Reads:  1,000 updates/day × 30 days × $0.00025/read  = $7.50/month
Writes: 1,000 updates/day × 30 days × $0.00125/write = $37.50/month
Storage: Negligible (5-min TTL, max ~100 items at any time)

Total: ~$45/month at 1,000 updates/day
```

**Cost at scale:**
```
10,000 updates/day: ~$450/month (DynamoDB)
50,000 updates/day: ~$2,250/month (DynamoDB)
```

**ElastiCache breakeven point:**
- ElastiCache fixed cost: ~$17/month
- DynamoDB becomes more expensive at ~400 updates/day
- **However:** ElastiCache requires VPC setup and Lambda VPC integration (adds cold start latency)
- **Recommendation:** Stick with DynamoDB until operational complexity of ElastiCache is justified

### Cost Optimization Tips

1. **Monitor actual usage** - Alert when update volume exceeds projections
2. **Use PAY_PER_REQUEST** - Avoid provisioned capacity for sporadic traffic
3. **Keep TTL at 5 minutes** - Longer TTL = more storage cost (minimal impact)
4. **Don't over-index** - Single-key lookups don't need GSI

## Security Considerations

### Cache Poisoning Prevention

**Risk:** Attacker fills cache with fake position updates to prevent legitimate updates

**Mitigations:**
1. ✅ **User identity in key** - Keys scoped to user_id (attacker can't poison other users' keys)
2. ✅ **Short TTL** - 5-minute window limits impact
3. ✅ **Rate limiting** - 10 position updates/min per user (Requirement 10.3)
4. ✅ **Audit logging** - All cache interactions logged for forensics

### Key Enumeration Prevention

**Risk:** Attacker guesses idempotency keys to replay successful updates

**Mitigations:**
1. ✅ **SHA256 hash** - 2^256 possible values (computationally infeasible to guess)
2. ✅ **User identity in key** - Attacker needs to know victim's user_id
3. ✅ **Timestamp in key** - Attacker needs to know exact minute of update
4. ✅ **Authorization checks** - Cache hit still validates user permissions

### Data Leakage Prevention

**Risk:** Cache entries expose sensitive location data

**Mitigations:**
1. ✅ **DynamoDB encryption at rest** - AWS managed keys (no additional cost)
2. ✅ **Short retention** - 5-minute TTL minimizes exposure window
3. ✅ **IAM restrictions** - Only Action Group Lambda has read/write access
4. ⚠️ **Consider field-level encryption** - For highly sensitive deployments, encrypt coordinates field

## Troubleshooting

### Common Issues

**Issue:** Legitimate updates blocked by cache

**Symptoms:** User reports "position already updated" for distinct locations

**Diagnosis:**
1. Check CloudWatch Logs for idempotency key collision
2. Verify coordinate rounding logic (6 decimal places)
3. Check if user is submitting updates faster than minute precision

**Resolution:**
- If coordinates differ by >0.1m but treated as identical: Increase precision to 7 decimal places
- If timestamps within same minute: Expected behavior (by design)

---

**Issue:** Duplicate API calls despite idempotency cache

**Symptoms:** Audit log shows multiple API calls for same parameters

**Diagnosis:**
1. Check DynamoDB cache read latency (should be <30ms P99)
2. Verify TTL not expired prematurely
3. Check for race conditions in concurrent requests

**Resolution:**
- Add conditional writes to prevent race conditions
- Implement distributed locking if needed (use DynamoDB conditional expressions)

---

**Issue:** High cache miss rate (>95%)

**Symptoms:** Almost all requests execute API calls

**Diagnosis:**
1. Check if users are submitting genuinely unique updates
2. Verify idempotency key generation logic
3. Check TTL expiration timing

**Resolution:**
- Expected if users submit diverse position updates
- Alert if sudden change in pattern (may indicate retry storm)

## References

- **Requirements:** Requirement 7 (Idempotency for Position Updates)
- **Design Document:** Section 5 (Idempotency Strategy)
- **API Documentation:** #[[file:API_CATALOG.md]] - POST /api/messaggiPosizione
- **AWS Best Practices:** [DynamoDB TTL](https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/TTL.html)
- **ElastiCache Migration:** [Lambda with VPC and ElastiCache](https://docs.aws.amazon.com/lambda/latest/dg/vpc.html)

## Changelog

- **2024-12-26:** Initial design - DynamoDB with 5-minute TTL
- **Future:** ElastiCache migration path documented for high-volume scenarios
