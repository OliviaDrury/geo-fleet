# Design Changes - TypeScript Migration

## Date: 2025-01-24

## Summary
Updated the VVFGeoFleet AgentCore Wrapper design to exclusively use TypeScript/JavaScript for application code and AWS SAM for infrastructure, removing all Python and CDK/Terraform references.

## Changes Made

### 1. Lambda Functions
**Before:** Python 3.11 with boto3 and requests  
**After:** TypeScript/Node.js with AWS SDK v3 and axios

**Affected Components:**
- Authorization Lambda
- Action Group Lambda (11 tools)
- Handoff Processor Lambda

### 2. Infrastructure as Code
**Before:** AWS CDK (Python) or Terraform  
**After:** AWS SAM (Serverless Application Model)

### 3. Code Examples
**Before:**
```python
def generate_idempotency_key(user_id, vehicle_id, lat, lon, timestamp):
    lat_rounded = round(lat, 6)
    lon_rounded = round(lon, 6)
    ts_minute = timestamp.replace(second=0, microsecond=0)
    key_string = f"{user_id}:{vehicle_id}:{lat_rounded}:{lon_rounded}:{ts_minute.isoformat()}"
    return hashlib.sha256(key_string.encode()).hexdigest()
```

**After:**
```typescript
function generateIdempotencyKey(
  userId: string,
  vehicleId: string,
  lat: number,
  lon: number,
  timestamp: Date
): string {
  const latRounded = Math.round(lat * 1000000) / 1000000;
  const lonRounded = Math.round(lon * 1000000) / 1000000;
  const tsMinute = new Date(timestamp);
  tsMinute.setSeconds(0, 0);
  const keyString = `${userId}:${vehicleId}:${latRounded}:${lonRounded}:${tsMinute.toISOString()}`;
  const crypto = require('crypto');
  return crypto.createHash('sha256').update(keyString).digest('hex');
}
```

### 4. Testing Framework
**Before:** Python-based testing (pytest implied)  
**After:** Jest with TypeScript support

### 5. CI/CD Pipeline
**Before:** 
- Lint, unit tests (generic)
- Validate CDK/Terraform

**After:**
- ESLint linting
- Jest unit tests
- Validate SAM templates

## Rationale

1. **TypeScript Benefits:**
   - Strong type safety for large-scale applications
   - Better IDE support and developer experience
   - Consistent language stack with React/Angular frontend
   - Native async/await support
   - Rich ecosystem of AWS SDK and tooling

2. **JavaScript Fallback:**
   - When TypeScript becomes impractical (rapid prototyping, simple scripts)
   - Still maintains single-language approach (not Python)

3. **AWS SAM Benefits:**
   - Native AWS tooling designed specifically for serverless
   - Simplified Lambda deployment and local testing
   - Built-in support for API Gateway, DynamoDB, and other AWS services
   - Better integration with AWS Console and CloudFormation
   - Less boilerplate than CDK for serverless applications

## Files Updated

1. **design.md**
   - Component Responsibilities table
   - Authorization Lambda technology
   - Action Group Lambda technology and dependencies
   - Handoff Processor Lambda technology
   - Idempotency key generation code example
   - Infrastructure as Code section
   - CI/CD Pipeline section
   - Testing Strategy section

2. **tasks.md**
   - Task 1.1: AWS SAM project structure
   - Task 3.1: TypeScript/Node.js Lambda skeleton
   - Task 16.1: SAM deployment guide

3. **tasks.meta.json**
   - Execution history reference to task 1.1

## Validation Required

- [ ] Review TypeScript idempotency implementation for correctness
- [ ] Verify AWS SAM supports all required AWS services (Bedrock, DynamoDB, ElastiCache, SQS, SNS)
- [ ] Confirm team has TypeScript/Node.js expertise
- [ ] Verify SAM local testing capabilities meet requirements
- [ ] Review Jest testing approach for Lambda functions

## Migration Notes

For teams with existing Python expertise:
- TypeScript learning curve is moderate for developers with JavaScript experience
- AWS SDK v3 for JavaScript has similar patterns to boto3
- Jest testing is conceptually similar to pytest
- Consider TypeScript training or pairing sessions

For infrastructure:
- SAM templates are YAML-based (similar to CloudFormation)
- Migration from CDK requires rewriting IaC in SAM template format
- SAM CLI provides local Lambda testing with `sam local invoke`

## Next Steps

1. Set up TypeScript/Node.js development environment
2. Create initial AWS SAM template structure
3. Implement first Lambda function in TypeScript
4. Establish Jest testing patterns
5. Configure CI/CD for TypeScript + SAM deployment
