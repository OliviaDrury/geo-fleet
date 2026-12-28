# SAM Template Integration Guide

## Overview

This guide provides the SAM template configuration needed to deploy the AgentCore Invoker Lambda function.

## SAM Template Addition

Add this resource to `template.yaml` in the `Resources` section:

```yaml
# ============================================================================
# AgentCore Invoker Lambda
# ============================================================================
# 
# Purpose: Inject user context into AWS Bedrock AgentCore sessions
# 
# This Lambda function:
# - Receives enriched requests from API Gateway (after Authorization Lambda)
# - Extracts user context from authorizer context
# - Injects user context into Bedrock AgentCore session attributes
# - Forwards natural language messages to AgentCore
# - Processes streaming responses from AgentCore
# - Updates session state in DynamoDB
# 
# Requirements: 4.1 (User identity propagation), 12.1 (Data as data)
# 
AgentCoreInvokerFunction:
  Type: AWS::Serverless::Function
  Properties:
    FunctionName: !Sub 'vvfgeofleet-agentcore-invoker-${Environment}'
    Description: 'Inject user context into AgentCore sessions and forward chat requests'
    CodeUri: functions/agentcore-invoker/
    Handler: dist/index.handler
    Runtime: nodejs20.x
    MemorySize: 512
    Timeout: 30
    Architectures:
      - arm64
    Environment:
      Variables:
        AGENT_ID: !GetAtt BedrockAgent.AgentId  # From Task 6.1
        AGENT_ALIAS_ID: !GetAtt BedrockAgentAlias.AgentAliasId  # From Task 6.1
        SESSIONS_TABLE: !Ref SessionsTable
        BEDROCK_REGION: !Ref BedrockRegion
        REGION: !Ref DataRegion
        ENVIRONMENT: !Ref Environment
        LOG_LEVEL: !If [IsProduction, 'INFO', 'DEBUG']
    Policies:
      # Bedrock Agent invocation
      - Version: '2012-10-17'
        Statement:
          - Effect: Allow
            Action:
              - bedrock:InvokeAgent
            Resource:
              - !Sub 'arn:aws:bedrock:${BedrockRegion}:${AWS::AccountId}:agent/*'
      
      # DynamoDB session state management
      - Version: '2012-10-17'
        Statement:
          - Effect: Allow
            Action:
              - dynamodb:UpdateItem
              - dynamodb:PutItem
              - dynamodb:GetItem
            Resource:
              - !GetAtt SessionsTable.Arn
      
      # CloudWatch Logs
      - Version: '2012-10-17'
        Statement:
          - Effect: Allow
            Action:
              - logs:CreateLogGroup
              - logs:CreateLogStream
              - logs:PutLogEvents
            Resource: !Sub 'arn:aws:logs:${AWS::Region}:${AWS::AccountId}:log-group:/aws/lambda/vvfgeofleet-agentcore-invoker-${Environment}:*'
      
      # X-Ray tracing
      - Version: '2012-10-17'
        Statement:
          - Effect: Allow
            Action:
              - xray:PutTraceSegments
              - xray:PutTelemetryRecords
            Resource: '*'
    
    Tracing: Active
    
    Events:
      ChatApiEvent:
        Type: Api
        Properties:
          RestApiId: !Ref AgentApi
          Path: /chat
          Method: POST
          Auth:
            Authorizer: CognitoAuthorizer  # Uses Authorization Lambda
    
    Tags:
      Name: !Sub 'vvfgeofleet-agentcore-invoker-${Environment}'
      Purpose: 'Inject user context into AgentCore sessions'
      Requirements: '4.1, 12.1'

# ============================================================================
# AgentCore Invoker Log Group
# ============================================================================
AgentCoreInvokerLogGroup:
  Type: AWS::Logs::LogGroup
  Properties:
    LogGroupName: !Sub '/aws/lambda/vvfgeofleet-agentcore-invoker-${Environment}'
    RetentionInDays: !If [IsProduction, 90, 7]
    KmsKeyId: !If [IsProduction, !GetAtt LogsKmsKey.Arn, !Ref 'AWS::NoValue']

# ============================================================================
# Outputs
# ============================================================================
Outputs:
  AgentCoreInvokerFunctionArn:
    Description: 'AgentCore Invoker Lambda Function ARN'
    Value: !GetAtt AgentCoreInvokerFunction.Arn
    Export:
      Name: !Sub '${AWS::StackName}-AgentCoreInvokerFunctionArn'
  
  AgentCoreInvokerFunctionName:
    Description: 'AgentCore Invoker Lambda Function Name'
    Value: !Ref AgentCoreInvokerFunction
    Export:
      Name: !Sub '${AWS::StackName}-AgentCoreInvokerFunctionName'
```

## API Gateway Integration

The function is automatically integrated with API Gateway via the `Events` section above. The flow is:

```
POST /chat
  ↓
API Gateway (validates JWT)
  ↓
Authorization Lambda (extracts user context)
  ↓
AgentCore Invoker (this function)
  ↓
Bedrock AgentCore
```

## Alternative: Custom Lambda Authorizer

If using a Lambda authorizer instead of Cognito authorizer, update the API Gateway configuration:

```yaml
AgentApi:
  Type: AWS::Serverless::Api
  Properties:
    Auth:
      DefaultAuthorizer: LambdaAuthorizer
      Authorizers:
        LambdaAuthorizer:
          FunctionArn: !GetAtt AuthorizerFunction.Arn
          FunctionInvokeRole: !GetAtt ApiGatewayAuthorizerRole.Arn
          Identity:
            Headers:
              - Authorization
          ResultTtlInSeconds: 300
```

## Environment-Specific Configuration

### Development

```yaml
Environment: dev
MemorySize: 512
Timeout: 30
LOG_LEVEL: DEBUG
RetentionInDays: 7
```

### Staging

```yaml
Environment: staging
MemorySize: 512
Timeout: 30
LOG_LEVEL: INFO
RetentionInDays: 30
```

### Production

```yaml
Environment: production
MemorySize: 1024
Timeout: 30
LOG_LEVEL: INFO
RetentionInDays: 90
ReservedConcurrentExecutions: 50
```

## IAM Role Considerations

### Minimum Permissions Required

```yaml
- bedrock:InvokeAgent
- dynamodb:UpdateItem
- dynamodb:PutItem
- dynamodb:GetItem (optional, for session retrieval)
- logs:CreateLogGroup
- logs:CreateLogStream
- logs:PutLogEvents
- xray:PutTraceSegments
- xray:PutTelemetryRecords
```

### Least Privilege Policy

```yaml
Policies:
  - Version: '2012-10-17'
    Statement:
      - Sid: BedrockAgentInvoke
        Effect: Allow
        Action:
          - bedrock:InvokeAgent
        Resource:
          - !Sub 'arn:aws:bedrock:${BedrockRegion}:${AWS::AccountId}:agent/${BedrockAgent.AgentId}'
        Condition:
          StringEquals:
            aws:RequestedRegion: !Ref BedrockRegion
      
      - Sid: DynamoDBSessionManagement
        Effect: Allow
        Action:
          - dynamodb:UpdateItem
          - dynamodb:PutItem
        Resource:
          - !GetAtt SessionsTable.Arn
        Condition:
          ForAllValues:StringLike:
            dynamodb:LeadingKeys:
              - 'SESSION#*'
      
      - Sid: CloudWatchLogs
        Effect: Allow
        Action:
          - logs:CreateLogStream
          - logs:PutLogEvents
        Resource:
          - !Sub 'arn:aws:logs:${AWS::Region}:${AWS::AccountId}:log-group:/aws/lambda/vvfgeofleet-agentcore-invoker-${Environment}:*'
```

## Deployment Commands

### Build

```bash
# From agentcore-wrapper root
sam build AgentCoreInvokerFunction
```

### Local Testing (requires SAM local)

```bash
# Invoke with test event
sam local invoke AgentCoreInvokerFunction \
  --event events/chat-event.json \
  --env-vars env.json
```

### Deploy

```bash
# Deploy to environment
sam deploy \
  --config-env dev \
  --parameter-overrides Environment=dev
```

### Test Deployment

```bash
# Get function name from stack outputs
FUNCTION_NAME=$(aws cloudformation describe-stacks \
  --stack-name vvfgeofleet-agentcore-wrapper-dev \
  --query 'Stacks[0].Outputs[?OutputKey==`AgentCoreInvokerFunctionName`].OutputValue' \
  --output text)

# Invoke function
aws lambda invoke \
  --function-name $FUNCTION_NAME \
  --payload file://events/chat-event.json \
  response.json

# View response
cat response.json
```

## Test Event Example

Create `events/chat-event.json`:

```json
{
  "body": "{\"message\":\"Where is vehicle APS.12345?\"}",
  "httpMethod": "POST",
  "path": "/chat",
  "requestContext": {
    "requestId": "test-request-id-123",
    "authorizer": {
      "userId": "user-123",
      "email": "test@example.com",
      "permissionGroups": "[\"fleet_readers\",\"position_updaters\"]",
      "ipAddress": "203.0.113.5"
    },
    "identity": {
      "sourceIp": "203.0.113.5"
    }
  }
}
```

## Monitoring Configuration

### CloudWatch Alarms

```yaml
AgentCoreInvokerErrorAlarm:
  Type: AWS::CloudWatch::Alarm
  Properties:
    AlarmName: !Sub 'agentcore-invoker-errors-${Environment}'
    AlarmDescription: 'AgentCore Invoker Lambda errors'
    MetricName: Errors
    Namespace: AWS/Lambda
    Statistic: Sum
    Period: 300
    EvaluationPeriods: 1
    Threshold: 5
    ComparisonOperator: GreaterThanThreshold
    Dimensions:
      - Name: FunctionName
        Value: !Ref AgentCoreInvokerFunction
    TreatMissingData: notBreaching

AgentCoreInvokerThrottleAlarm:
  Type: AWS::CloudWatch::Alarm
  Properties:
    AlarmName: !Sub 'agentcore-invoker-throttles-${Environment}'
    AlarmDescription: 'AgentCore Invoker Lambda throttles'
    MetricName: Throttles
    Namespace: AWS/Lambda
    Statistic: Sum
    Period: 300
    EvaluationPeriods: 1
    Threshold: 10
    ComparisonOperator: GreaterThanThreshold
    Dimensions:
      - Name: FunctionName
        Value: !Ref AgentCoreInvokerFunction
    TreatMissingData: notBreaching

AgentCoreInvokerDurationAlarm:
  Type: AWS::CloudWatch::Alarm
  Properties:
    AlarmName: !Sub 'agentcore-invoker-duration-${Environment}'
    AlarmDescription: 'AgentCore Invoker Lambda duration P95'
    MetricName: Duration
    Namespace: AWS/Lambda
    ExtendedStatistic: p95
    Period: 300
    EvaluationPeriods: 2
    Threshold: 25000  # 25 seconds (near timeout)
    ComparisonOperator: GreaterThanThreshold
    Dimensions:
      - Name: FunctionName
        Value: !Ref AgentCoreInvokerFunction
    TreatMissingData: notBreaching
```

### CloudWatch Dashboard Widget

```yaml
{
  "type": "metric",
  "properties": {
    "metrics": [
      ["AWS/Lambda", "Invocations", {"stat": "Sum", "label": "Invocations"}],
      [".", "Errors", {"stat": "Sum", "label": "Errors"}],
      [".", "Duration", {"stat": "Average", "label": "Avg Duration"}],
      [".", "Duration", {"stat": "p95", "label": "P95 Duration"}],
      [".", "ConcurrentExecutions", {"stat": "Maximum", "label": "Concurrent"}]
    ],
    "view": "timeSeries",
    "region": "ca-central-1",
    "title": "AgentCore Invoker Metrics",
    "period": 300,
    "yAxis": {
      "left": {"label": "Count/ms"}
    }
  }
}
```

## Dependencies Between Tasks

### Prerequisites (must be completed first)

- ✅ **Task 1.2**: DynamoDB SessionsTable exists
- ✅ **Task 2.1**: Cognito User Pool configured
- ✅ **Task 2.2**: Authorization Lambda deployed

### Dependent Tasks (require this function)

- **Task 6.1**: Bedrock Agent creation (needs AGENT_ID and AGENT_ALIAS_ID)
- **Task 6.7**: Link Action Group to Lambda (integration testing)
- **Task 9.1**: Web UI implementation (calls /chat endpoint)

## Cost Estimation

### Lambda Costs (AWS Pricing - us-west-2)

**Assumptions**:
- 512 MB memory
- 1 second average duration
- 10,000 requests/month

**Compute Cost**:
- Requests: 10,000 × $0.20 / 1M = $0.002
- Compute: 10,000 × 0.5 GB-seconds × $0.0000166667 = $0.083
- **Total Lambda: ~$0.09/month**

**Additional AWS Service Costs**:
- Bedrock Agent invocations: ~$0.50/month (10,000 × $0.00005)
- DynamoDB writes: ~$0.013/month (10,000 × $0.00000125)
- CloudWatch Logs: ~$0.50/month (5 GB)
- X-Ray traces: ~$0.50/month (10,000 traces)

**Total Monthly Cost**: ~$1.60/month for 10,000 requests

## Troubleshooting

### "Cannot find module 'dist/index.js'"

**Cause**: TypeScript not compiled

**Solution**:
```bash
cd functions/agentcore-invoker
npm run build
sam build AgentCoreInvokerFunction
```

### "Missing environment variable AGENT_ID"

**Cause**: Bedrock Agent not created yet (Task 6.1 pending)

**Solution**:
- For testing, set dummy values in `env.json`
- For deployment, complete Task 6.1 first

### "User is not authorized to perform: bedrock:InvokeAgent"

**Cause**: IAM role missing permissions

**Solution**:
```yaml
# Add to Policies section
- Effect: Allow
  Action:
    - bedrock:InvokeAgent
  Resource: 
    - !Sub 'arn:aws:bedrock:${BedrockRegion}:${AWS::AccountId}:agent/*'
```

### "Timeout after 30 seconds"

**Cause**: AgentCore taking too long to respond

**Solutions**:
1. Increase timeout: `Timeout: 60`
2. Enable debug logging: `LOG_LEVEL: DEBUG`
3. Check AgentCore configuration
4. Review Action Group Lambda performance

## Production Checklist

Before deploying to production:

- [ ] TypeScript compiled successfully (`npm run build`)
- [ ] All 24 unit tests passing (`npm test`)
- [ ] Environment variables configured correctly
- [ ] IAM policies follow least privilege
- [ ] CloudWatch alarms configured
- [ ] X-Ray tracing enabled
- [ ] Log retention set to 90 days
- [ ] Reserved concurrency configured (optional)
- [ ] Bedrock Agent created (Task 6.1)
- [ ] Integration tests passing
- [ ] Security review completed
- [ ] Cost estimation approved

## Related Documentation

- [Lambda Function Code](./src/index.ts)
- [Unit Tests](./src/index.test.ts)
- [Function README](./README.md)
- [User Context Flow](./USER_CONTEXT_FLOW.md)
- [Task 2.3 Summary](../../TASK_2.3_SUMMARY.md)
- [AWS SAM Template](../../template.yaml)
