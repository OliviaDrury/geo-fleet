# Changelog - VVFGeoFleet AgentCore Infrastructure

All notable changes to the infrastructure will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added
- Initial AWS SAM project structure
- DynamoDB tables for sessions, rate limits, audit logs, idempotency, and handoffs
- Lambda functions: Authorization, Action Group, Handoff Processor
- API Gateway REST API with Cognito authorization
- SQS FIFO queues for handoff processing
- SNS topics for notifications
- Cognito User Pool for authentication
- CloudWatch Log Groups with AWS-managed encryption
- Multi-environment support (dev, staging, production)
- Cost-optimized configuration (PAY_PER_REQUEST, minimal memory, ARM64)
- **COST_OPTIMIZATION.md** guide for staying under $5/month

### Changed (2024-12-26)
- **COST OPTIMIZATION**: Lambda memory reduced to 128MB for dev/staging (512MB for prod)
- **COST OPTIMIZATION**: X-Ray tracing disabled for dev/staging (enabled for prod only)
- **COST OPTIMIZATION**: Custom KMS key removed (using AWS-managed encryption instead)
- **COST OPTIMIZATION**: Log retention reduced: 1 day dev, 7 days staging, 90 days prod
- **COST OPTIMIZATION**: Audit log retention reduced: 7 days dev, 365 days staging, 2555 days prod
- **Target**: Dev/test environment under **$5/month** ✅

### Configuration
- Region: ca-central-1 (Canada) for data residency compliance
- Billing: PAY_PER_REQUEST for all DynamoDB tables
- Lambda: 128MB dev/staging, 512MB prod; ARM64 architecture
- Log retention: Environment-specific (1-90 days, 7-2555 for audit logs)
- Encryption: AWS-managed encryption for all data at rest and in transit
- Tracing: X-Ray enabled in production only

### Documentation
- README.md with setup and deployment instructions
- DEPLOYMENT.md with detailed deployment procedures
- **COST_OPTIMIZATION.md** with cost breakdown and monitoring tips
- PROJECT_SUMMARY.md with infrastructure overview
- Makefile for common operations
- Sample event files for local testing
- Environment-specific parameter files

## [1.0.0] - TBD

### Planned for Initial Release
- Complete Lambda function implementations
- AWS Bedrock Agent configuration
- API Gateway route definitions
- CloudWatch dashboard and alarms
- Load testing and optimization
- Security testing and hardening
- Production deployment

---

## Version History Template

Use this template for future releases:

## [X.Y.Z] - YYYY-MM-DD

### Added
- New features or resources

### Changed
- Changes to existing functionality

### Deprecated
- Features marked for removal

### Removed
- Removed features or resources

### Fixed
- Bug fixes

### Security
- Security-related changes
