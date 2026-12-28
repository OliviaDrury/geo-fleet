# Quick Start Guide

Get the VVFGeoFleet AgentCore Wrapper deployed in 5 minutes.

## Prerequisites

- AWS CLI configured with credentials
- Node.js 20.x installed
- AWS SAM CLI installed

## 1. Install Dependencies

```bash
cd infrastructure/vvfgeofleet-agentcore-sam
make install
```

## 2. Configure Environment

Edit `samconfig.toml` and set your Legacy API endpoint:

```toml
[dev.deploy.parameters]
parameter_overrides = [
    "Environment=dev",
    "LogLevel=DEBUG",
    "LegacyAPIEndpoint=https://your-api.example.com",  # ← Change this
    "AllowedOrigins=*"
]
```

## 3. Build and Deploy

```bash
make deploy-dev
```

This will:
- Build all TypeScript functions
- Create CloudFormation stack
- Deploy to ca-central-1 region

## 4. Get Stack Outputs

```bash
make outputs
```

Look for:
- `ApiEndpoint`: Your API Gateway URL
- `UserPoolId`: Cognito User Pool ID
- `ActionGroupFunctionArn`: For Bedrock configuration

## 5. Create Test User (Optional)

If using new Cognito User Pool:

```bash
# Get User Pool ID
USER_POOL_ID=$(make outputs | grep UserPoolId | awk '{print $4}')

# Create user
aws cognito-idp admin-create-user \
  --user-pool-id $USER_POOL_ID \
  --username test@example.com \
  --user-attributes Name=email,Value=test@example.com \
  --region ca-central-1

# Add to group
aws cognito-idp admin-add-user-to-group \
  --user-pool-id $USER_POOL_ID \
  --username test@example.com \
  --group-name fleet_readers \
  --region ca-central-1
```

## 6. Test Lambda Functions

```bash
# Test authorizer
sam local invoke AuthorizerFunction --event events/auth-event.json

# Test action group
sam local invoke ActionGroupFunction --event events/action-group-event.json

# Test handoff processor
sam local invoke HandoffProcessorFunction --event events/handoff-event.json
```

## 7. View Logs

```bash
make logs
```

## Common Commands

| Command | Description |
|---------|-------------|
| `make install` | Install dependencies |
| `make build` | Build TypeScript |
| `make test` | Run tests |
| `make lint` | Run linter |
| `make deploy-dev` | Deploy to dev |
| `make logs` | Tail logs |
| `make outputs` | Show stack outputs |
| `make delete-dev` | Delete stack |

## Next Steps

1. **Implement Lambda functions** - Replace placeholder code in `functions/*/src/index.ts`
2. **Configure Bedrock AgentCore** - Use `ActionGroupFunctionArn` output
3. **Run integration tests** - Test with golden test set
4. **Set up monitoring** - Configure CloudWatch alarms

## Troubleshooting

**Build errors:**
```bash
make clean
make install
make build
```

**Deployment stuck:**
```bash
aws cloudformation describe-stack-events \
  --stack-name dev-vvfgeofleet-agentcore \
  --region ca-central-1 \
  --max-items 20
```

**Function errors:**
```bash
sam logs --name ActionGroupFunction \
  --stack-name dev-vvfgeofleet-agentcore \
  --tail
```

## Support

See full documentation in [README.md](./README.md) and [DEPLOYMENT.md](./DEPLOYMENT.md)

Contact: olivia-dru@example.com
