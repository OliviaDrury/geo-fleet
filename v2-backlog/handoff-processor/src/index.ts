/**
 * Handoff Processor Lambda Function
 * 
 * Responsibilities:
 * - Poll SQS handoff queue
 * - Create handoff record in DynamoDB HandoffTable
 * - Send SNS notifications to user and fleet manager
 * - Update handoff status as it progresses
 */

import { SQSEvent, SQSRecord, Context } from 'aws-lambda';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, PutCommand, UpdateCommand } from '@aws-sdk/lib-dynamodb';
import { SNSClient, PublishCommand } from '@aws-sdk/client-sns';

// Initialize AWS clients
const dynamoClient = DynamoDBDocumentClient.from(new DynamoDBClient({ region: process.env.AWS_REGION }));
const snsClient = new SNSClient({ region: process.env.AWS_REGION });

// Environment variables
const HANDOFF_TABLE_NAME = process.env.HANDOFF_TABLE_NAME || '';
const USER_NOTIFICATION_TOPIC_ARN = process.env.USER_NOTIFICATION_TOPIC_ARN || '';
const FLEET_MANAGER_TOPIC_ARN = process.env.FLEET_MANAGER_TOPIC_ARN || '';
const ENVIRONMENT = process.env.ENVIRONMENT || 'dev';
const LOG_LEVEL = process.env.LOG_LEVEL || 'INFO';

interface HandoffMessage {
  handoff_id: string;
  user_id: string;
  original_request: string;
  interpreted_query: any;
  clarification_attempts: Array<{
    agent_question: string;
    user_response: string;
  }>;
  escalation_reason: string;
  escalation_time: string;
  session_id: string;
  request_id: string;
}

/**
 * Lambda handler for Handoff Processor
 */
export const handler = async (event: SQSEvent, context: Context): Promise<void> => {
  const requestId = context.requestId;

  if (LOG_LEVEL === 'DEBUG') {
    console.log('Handoff Processor invoked:', JSON.stringify({ requestId, event }, null, 2));
  }

  for (const record of event.Records) {
    try {
      await processHandoffRecord(record, requestId);
    } catch (error) {
      console.error('Error processing handoff record:', error, { messageId: record.messageId });
      // Re-throw to trigger SQS retry mechanism
      throw error;
    }
  }
};

/**
 * Process a single handoff record
 */
async function processHandoffRecord(record: SQSRecord, requestId: string): Promise<void> {
  const handoffMessage: HandoffMessage = JSON.parse(record.body);

  console.log('Processing handoff:', {
    handoffId: handoffMessage.handoff_id,
    userId: handoffMessage.user_id,
    reason: handoffMessage.escalation_reason,
  });

  // Store handoff in DynamoDB
  await storeHandoff(handoffMessage);

  // Send notifications
  await sendUserNotification(handoffMessage);
  await sendFleetManagerNotification(handoffMessage);

  console.log('Handoff processed successfully:', { handoffId: handoffMessage.handoff_id });
}

/**
 * Store handoff record in DynamoDB
 */
async function storeHandoff(handoff: HandoffMessage): Promise<void> {
  await dynamoClient.send(new PutCommand({
    TableName: HANDOFF_TABLE_NAME,
    Item: {
      PK: `HANDOFF#${handoff.handoff_id}`,
      SK: 'METADATA',
      user_id: handoff.user_id,
      original_request: handoff.original_request,
      interpreted_query: handoff.interpreted_query,
      clarification_attempts: handoff.clarification_attempts,
      escalation_reason: handoff.escalation_reason,
      escalation_time: handoff.escalation_time,
      session_id: handoff.session_id,
      request_id: handoff.request_id,
      status: 'pending',
      assigned_to: null,
      resolution: null,
      resolved_at: null,
      created_at: new Date().toISOString(),
    },
  }));
}

/**
 * Send notification to user
 */
async function sendUserNotification(handoff: HandoffMessage): Promise<void> {
  const message = `
Your request has been escalated to our fleet management team for review.

Request ID: ${handoff.handoff_id}
Original Request: "${handoff.original_request}"
Reason: ${handoff.escalation_reason}

A fleet manager will respond within 4 hours. You'll receive a notification when your request is resolved.

Thank you for your patience.
  `.trim();

  await snsClient.send(new PublishCommand({
    TopicArn: USER_NOTIFICATION_TOPIC_ARN,
    Subject: 'VVFGeoFleet - Request Escalated',
    Message: message,
    MessageAttributes: {
      user_id: {
        DataType: 'String',
        StringValue: handoff.user_id,
      },
      handoff_id: {
        DataType: 'String',
        StringValue: handoff.handoff_id,
      },
    },
  }));

  console.log('User notification sent:', { userId: handoff.user_id, handoffId: handoff.handoff_id });
}

/**
 * Send alert to fleet manager
 */
async function sendFleetManagerNotification(handoff: HandoffMessage): Promise<void> {
  const message = `
New request escalation requires attention.

Handoff ID: ${handoff.handoff_id}
User ID: ${handoff.user_id}
Original Request: "${handoff.original_request}"
Escalation Reason: ${handoff.escalation_reason}
Escalation Time: ${handoff.escalation_time}

Clarification Attempts: ${handoff.clarification_attempts.length}
${handoff.clarification_attempts.map((attempt, idx) => 
  `  ${idx + 1}. Q: ${attempt.agent_question}\n     A: ${attempt.user_response}`
).join('\n')}

Please review and respond within 4 hours.

Environment: ${ENVIRONMENT}
  `.trim();

  await snsClient.send(new PublishCommand({
    TopicArn: FLEET_MANAGER_TOPIC_ARN,
    Subject: `[${ENVIRONMENT.toUpperCase()}] New Handoff - ${handoff.escalation_reason}`,
    Message: message,
    MessageAttributes: {
      handoff_id: {
        DataType: 'String',
        StringValue: handoff.handoff_id,
      },
      escalation_reason: {
        DataType: 'String',
        StringValue: handoff.escalation_reason,
      },
      environment: {
        DataType: 'String',
        StringValue: ENVIRONMENT,
      },
    },
  }));

  console.log('Fleet manager notification sent:', { handoffId: handoff.handoff_id });
}
