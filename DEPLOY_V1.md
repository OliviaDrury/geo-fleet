# Deploy V1 Prototype

## Prerequisites

1. AWS CLI configured
2. SAM CLI installed
3. Docker running (for `sam build --use-container`)
4. Existing Cognito User Pool with groups:
   - `fleet_readers`
   - `position_updaters`
   - `fleet_managers`
5. Bedrock Agent created (see BEDROCK_SETUP.md if needed)

## Quick Deploy

```bash
cd infrastructure/vvfgeofleet-agentcore-sam
./deploy-v1.sh
```

You'll be prompted for:
- **LegacyAPIEndpoint**: URL of existing vvfgeofleet API (e.g., `https://api.example.com/v1`)
- **CognitoUserPoolId**: Your Cognito User Pool ID
- **AgentId**: Bedrock Agent ID
- **AgentAliasId**: Bedrock Agent Alias ID

## Manual Deploy

```bash
cd infrastructure/vvfgeofleet-agentcore-sam

# Build
sam build --template template-v1.yaml --use-container

# Deploy
sam deploy \
  --config-file samconfig-v1.toml \
  --template template-v1.yaml \
  --parameter-overrides \
    Environment=dev \
    LegacyAPIEndpoint=https://your-api.com \
    CognitoUserPoolId=ca-central-1_XXXXX \
    AgentId=XXXXXXXXXX \
    AgentAliasId=XXXXXXXXXX \
  --capabilities CAPABILITY_IAM CAPABILITY_NAMED_IAM
```

## Post-Deploy

1. Note the API Gateway URL from outputs
2. Configure Bedrock Agent action group to use `ActionGroupFunction` ARN
3. Test with:

```bash
curl -X POST https://YOUR_API_URL/dev/chat \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"message": "Show me the position of vehicle-123"}'
```

## Stack Resources

- **DynamoDB**: 1 table (Sessions)
- **Lambda**: 4 functions (invoker, action-group, authorizer, session-manager)
- **API Gateway**: REST API with 2 endpoints
- **CloudWatch**: 4 log groups (7-day retention)

## Cleanup

```bash
sam delete --stack-name vvfgeofleet-agentcore-v1 --region ca-central-1
```

## Troubleshooting

**Build fails**: Ensure Docker is running

**Deploy fails - Cognito**: Check User Pool ID is correct

**403 errors**: Verify JWT token and user has correct Cognito groups

**Agent not responding**: Check Bedrock Agent action group configuration points to ActionGroupFunction
