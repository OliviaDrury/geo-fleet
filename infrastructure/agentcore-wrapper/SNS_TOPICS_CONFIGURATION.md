# SNS Topics Configuration

## Overview

This document describes the SNS (Simple Notification Service) topics configured for the VVFGeoFleet AgentCore Wrapper. These topics are used to send notifications when user requests are escalated to human handling (handoff process).

## Topics

### 1. UserNotificationTopic

**Purpose:** Sends handoff notifications to end users when their requests cannot be automatically processed.

**Configuration:**
- **Topic Name:** `AgentUserNotifications-{Environment}`
- **Display Name:** VVFGeoFleet Agent User Notifications
- **Region:** Deployed in the same region as the stack (defaults to ca-central-1 for data residency compliance)
- **Encryption:** KMS encryption enabled in production environment
- **Delivery Status Logging:** Enabled for HTTP/HTTPS, SMS protocols

**Supported Protocols:**
- Email (via SES)
- SMS
- HTTP/HTTPS endpoints
- Future: WebSocket for in-app notifications

**Access Control:**
- Handoff Processor Lambda can publish messages
- Account root can manage topic (subscribe, configure, delete)

**Use Cases:**
- Notify users when their request is escalated to fleet manager review
- Provide handoff ID and expected resolution timeframe
- Send updates on handoff status changes

---

### 2. FleetManagerTopic

**Purpose:** Sends handoff alerts to fleet managers when user requests require human intervention.

**Configuration:**
- **Topic Name:** `AgentFleetManagerAlerts-{Environment}`
- **Display Name:** VVFGeoFleet Fleet Manager Alerts
- **Region:** Deployed in the same region as the stack (defaults to ca-central-1 for data residency compliance)
- **Encryption:** KMS encryption enabled in production environment
- **Delivery Status Logging:** Enabled for HTTP/HTTPS, SMS, Email protocols

**Supported Protocols:**
- Email (via SES)
- SMS
- HTTP/HTTPS endpoints

**Access Control:**
- Handoff Processor Lambda can publish messages
- Account root can manage topic (subscribe, configure, delete)

**Use Cases:**
- Alert fleet managers of new handoff requests
- Provide context from clarification attempts
- Include original user request and escalation reason

---

## Security Features

### Encryption at Rest

In production environments, both topics use AWS KMS encryption:

- **Key Type:** AWS KMS Customer Managed Key (CMK)
- **Key Alias:** `alias/vvfgeofleet-sns-{Environment}`
- **Access:** SNS and Lambda services can use the key for encryption/decryption
- **Key Policy:** Allows account root full permissions, SNS and Lambda services specific permissions

### Topic Policies

Both topics have restrictive policies:

1. **Lambda Publish Permission:** Only the Handoff Processor Lambda function can publish messages
2. **Account Management:** Only the account root can manage subscriptions and topic configuration
3. **Condition-Based Access:** Lambda publish is restricted by source ARN to prevent unauthorized access

### Data Residency

- Topics are deployed in the **ca-central-1** region (or configured `DataRegion`) to comply with NFR-29 (data residency requirements)
- Messages remain within Canadian AWS infrastructure

---

## Delivery Status Logging

Both topics have delivery status logging enabled to CloudWatch Logs:

### Log Groups Created

**User Notification Topic:**
- Success logs: `/aws/sns/{Region}/{AccountId}/AgentUserNotifications-{Environment}/DirectPublishToPhoneNumber`
- Failure logs: `/aws/sns/{Region}/{AccountId}/AgentUserNotifications-{Environment}/DirectPublishToPhoneNumber/Failure`

**Fleet Manager Topic:**
- Success logs: `/aws/sns/{Region}/{AccountId}/AgentFleetManagerAlerts-{Environment}/DirectPublishToPhoneNumber`
- Failure logs: `/aws/sns/{Region}/{AccountId}/AgentFleetManagerAlerts-{Environment}/DirectPublishToPhoneNumber/Failure`

### Sampling Rates

- **Production:** 100% of deliveries logged (complete audit trail)
- **Development/Staging:** 10% sampling for HTTP/HTTPS, 100% for SMS and email

### IAM Role

A dedicated IAM role (`vvfgeofleet-sns-delivery-status-{Environment}`) is used by SNS to write logs to CloudWatch:

**Permissions:**
- `logs:CreateLogGroup`
- `logs:CreateLogStream`
- `logs:PutLogEvents`
- `logs:PutMetricFilter`
- `logs:PutRetentionPolicy`

---

## Subscription Management

### Adding Email Subscriptions

To subscribe a fleet manager's email:

```bash
aws sns subscribe \
  --topic-arn arn:aws:sns:ca-central-1:{AccountId}:AgentFleetManagerAlerts-{Environment} \
  --protocol email \
  --notification-endpoint manager@example.com
```

The subscriber must confirm the subscription via email.

### Adding SMS Subscriptions

To subscribe a user's phone number for SMS notifications:

```bash
aws sns subscribe \
  --topic-arn arn:aws:sns:ca-central-1:{AccountId}:AgentUserNotifications-{Environment} \
  --protocol sms \
  --notification-endpoint +1234567890
```

**Note:** SMS delivery requires SNS to have permissions for SMS in the region. SMS may incur additional charges.

### Adding HTTP/HTTPS Endpoints

To subscribe a webhook endpoint:

```bash
aws sns subscribe \
  --topic-arn arn:aws:sns:ca-central-1:{AccountId}:AgentUserNotifications-{Environment} \
  --protocol https \
  --notification-endpoint https://your-webhook.example.com/notifications
```

The endpoint must respond to subscription confirmation requests.

---

## Message Format

### User Notification Message

```json
{
  "handoff_id": "uuid-string",
  "user_id": "user123",
  "original_request": "User's natural language request",
  "escalation_reason": "unsupported_request | clarification_failed | api_error",
  "escalation_time": "2024-12-26T10:30:00Z",
  "expected_resolution_time": "within 4 hours",
  "message": "Your request has been forwarded to a fleet manager for review. You'll receive a response within 4 hours. Your request ID is {handoff_id}."
}
```

### Fleet Manager Alert Message

```json
{
  "handoff_id": "uuid-string",
  "user_id": "user123",
  "user_email": "user@example.com",
  "original_request": "User's natural language request",
  "interpreted_query": {
    "operation": "get_vehicle_position",
    "parameters": {}
  },
  "clarification_attempts": [
    {
      "agent_question": "Did you mean vehicle APS.12345?",
      "user_response": "No, the purple one"
    }
  ],
  "escalation_reason": "clarification_failed",
  "escalation_time": "2024-12-26T10:30:00Z",
  "session_id": "session-abc",
  "request_id": "req-xyz",
  "action_required": "Review request and provide response via handoff resolution interface"
}
```

---

## Monitoring and Alerting

### CloudWatch Metrics

SNS automatically publishes metrics to CloudWatch:

**Key Metrics:**
- `NumberOfMessagesPublished` - Total messages published
- `NumberOfNotificationsDelivered` - Successful deliveries
- `NumberOfNotificationsFailed` - Failed deliveries
- `NumberOfNotificationsFilteredOut-InvalidAttributes` - Messages rejected due to invalid attributes

### Recommended Alarms

1. **High Failure Rate:**
   - Metric: `NumberOfNotificationsFailed`
   - Threshold: > 10% of published messages
   - Action: Alert operations team

2. **Handoff Queue Depth:**
   - Metric: `NumberOfMessagesPublished` (indicates handoff volume)
   - Threshold: > 50 handoffs per hour
   - Action: Review agent prompt quality, investigate common failure patterns

3. **Delivery Latency:**
   - Use SNS delivery status logs to track time between publish and delivery
   - Threshold: > 5 seconds for 95th percentile
   - Action: Investigate SNS service issues or subscriber endpoint latency

---

## Cost Optimization

### Free Tier
- First 1,000 email notifications per month: Free
- First 1,000 HTTP/HTTPS notifications per month: Free
- SMS charges apply per message (not included in free tier)

### Production Estimates
Assuming:
- 100 handoffs per day
- 2 notifications per handoff (1 user, 1 fleet manager)
- 200 notifications/day = 6,000/month

**Monthly Cost:**
- Email: $0 (within free tier) up to 1,000, then $2.00 per 100,000
- SMS: ~$0.00645 per message (US), varies by country
- Data transfer: Included in EC2/Lambda pricing

**Total estimated cost:** < $5/month for email only, < $400/month if all via SMS

**Recommendation:** Prefer email for fleet managers, reserve SMS for critical user notifications

---

## Testing

### Manual Testing (Development)

1. **Publish Test Message:**

```bash
aws sns publish \
  --topic-arn arn:aws:sns:ca-central-1:{AccountId}:AgentUserNotifications-dev \
  --subject "Test Notification" \
  --message "This is a test handoff notification"
```

2. **Verify Delivery:**
   - Check CloudWatch Logs for delivery status
   - Check subscribed email/SMS for message receipt

### Automated Testing

The Handoff Processor Lambda integration tests include SNS publishing tests:
- Mock SNS client to verify message format
- Verify correct topic ARN is used
- Verify message attributes are set correctly

---

## Compliance and Requirements

### Requirements Addressed

- **Requirement 2.4:** Handoff notifications sent within 5 seconds
- **Requirement 4:** Authorization and access control (topic policies)
- **NFR-32:** Notification system for handoff process

### Data Privacy

- **PII Handling:** Messages may contain user IDs and email addresses
- **Retention:** Messages are not retained by SNS after delivery
- **Logs:** CloudWatch logs retain delivery status for 90 days (production), 7 days (dev)
- **Encryption:** All messages encrypted in transit (TLS) and at rest (KMS in production)

### Compliance Checklist

- [x] Topics deployed in ca-central-1 (data residency)
- [x] Encryption at rest enabled (production)
- [x] Access policies restrict publishing to authorized Lambda
- [x] Delivery status logging enabled
- [x] CloudWatch Logs retention configured
- [x] Topic ARNs exported for use by other components

---

## Troubleshooting

### Common Issues

**1. Messages Not Delivered**
- Check subscription status (must be confirmed)
- Check CloudWatch Logs for delivery failures
- Verify topic policy allows Lambda to publish
- Check KMS key permissions (production)

**2. High Latency**
- Review CloudWatch delivery status logs
- Check subscriber endpoint responsiveness (HTTP/HTTPS)
- Verify SNS service health in AWS Service Health Dashboard

**3. Encryption Errors**
- Verify Lambda execution role has `kms:Decrypt` and `kms:GenerateDataKey` permissions
- Check KMS key policy allows SNS service to use the key
- Ensure key is in the same region as the topic

**4. No Logs Appearing**
- Verify SNS delivery status role has CloudWatch Logs permissions
- Check log group names match expected format
- Ensure log groups exist (created by CloudFormation)

### Debug Commands

**List Topic Attributes:**
```bash
aws sns get-topic-attributes \
  --topic-arn arn:aws:sns:ca-central-1:{AccountId}:AgentUserNotifications-dev
```

**List Subscriptions:**
```bash
aws sns list-subscriptions-by-topic \
  --topic-arn arn:aws:sns:ca-central-1:{AccountId}:AgentUserNotifications-dev
```

**Check Recent CloudWatch Logs:**
```bash
aws logs tail /aws/sns/ca-central-1/{AccountId}/AgentUserNotifications-dev/DirectPublishToPhoneNumber/Failure --follow
```

---

## Future Enhancements

### Phase 2 (Post-MVP)
- [ ] Add WebSocket protocol for real-time in-app notifications
- [ ] Implement message filtering based on handoff priority
- [ ] Add support for localized messages (multi-language)
- [ ] Integrate with PagerDuty for fleet manager on-call rotation

### Phase 3 (Advanced)
- [ ] Add message templates with variable substitution
- [ ] Implement delivery retry logic with exponential backoff
- [ ] Add A/B testing for notification messaging
- [ ] Integrate with customer preference management (opt-in/opt-out)

---

## References

- **AWS SNS Documentation:** https://docs.aws.amazon.com/sns/
- **Design Document:** See `design.md` - Components section (Notification Service)
- **Requirements Document:** See `requirements.md` - Requirement 2.4, NFR-32
- **Handoff Processor Lambda:** See `functions/handoff-processor/`

---

## Change Log

| Date | Version | Changes | Author |
|------|---------|---------|--------|
| 2024-12-26 | 1.0 | Initial SNS topics configuration | Kiro |

---

**Document Owner:** Infrastructure Team  
**Last Updated:** 2024-12-26  
**Review Frequency:** Quarterly or when configuration changes
