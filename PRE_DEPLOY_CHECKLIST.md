# Pre-Deploy Checklist

Before running `./deploy-v1.sh`, verify these prerequisites:

## ✅ AWS Configuration

- [ ] AWS CLI installed: `aws --version`
- [ ] AWS credentials configured: `aws sts get-caller-identity`
- [ ] Correct region set (default: ca-central-1)

## ✅ Tools

- [ ] SAM CLI installed: `sam --version` (minimum 1.100.0)
- [ ] Docker installed and running: `docker ps`
- [ ] Node.js 20.x available: `node --version`

## ✅ Cognito User Pool

- [ ] User Pool created in AWS Console
- [ ] Note the User Pool ID (format: `ca-central-1_XXXXX`)
- [ ] Groups created:
  - [ ] `fleet_readers`
  - [ ] `position_updaters`
  - [ ] `fleet_managers`
- [ ] At least one test user created and assigned to a group

## ✅ Bedrock Agent (if using)

- [ ] Agent created in AWS Bedrock
- [ ] Agent ID noted
- [ ] Agent Alias created
- [ ] Alias ID noted

**OR skip Bedrock for now** - You can deploy the Lambda functions and API Gateway first, then connect Bedrock later.

## ✅ Legacy API

- [ ] Legacy vvfgeofleet API endpoint URL ready (e.g., `https://api.vvfgeofleet.example.com/v1`)
- [ ] API is accessible from AWS Lambda (not behind VPN/firewall)

## ⚠️ Optional: If Bedrock Agent Exists

If you have a Bedrock Agent ready, you'll connect it **after** deploying the SAM stack:

1. Deploy SAM stack first
2. Note the `ActionGroupFunction` ARN from outputs
3. Configure Bedrock Agent action group to call that Lambda

## 🚀 Ready to Deploy?

```bash
cd infrastructure/vvfgeofleet-agentcore-sam
./deploy-v1.sh
```

## 📝 What You'll Be Prompted For

1. **Stack Name**: `vvfgeofleet-agentcore-v1` (default)
2. **AWS Region**: `ca-central-1` (or your preferred region)
3. **LegacyAPIEndpoint**: Your API URL
4. **CognitoUserPoolId**: From AWS Console
5. **AgentId**: Bedrock Agent ID (or dummy value if not ready)
6. **AgentAliasId**: Bedrock Alias ID (or dummy value if not ready)

## 🔍 After Deploy

Check CloudFormation Outputs:
```bash
aws cloudformation describe-stacks \
  --stack-name vvfgeofleet-agentcore-v1 \
  --query 'Stacks[0].Outputs'
```

You'll need:
- **ApiUrl**: For testing
- **ActionGroupFunctionArn**: For Bedrock configuration

## 🧪 Quick Test

```bash
# Get a JWT token from Cognito (use AWS Console or CLI)
TOKEN="your-jwt-token-here"

# Test the chat endpoint
curl -X POST https://YOUR_API_URL/dev/chat \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"message": "Hello, can you help me?"}'
```

Expected response:
```json
{
  "sessionId": "SESSION#user123#...",
  "response": "Agent response here",
  "metadata": {
    "requestId": "...",
    "userId": "...",
    "timestamp": "..."
  }
}
```
