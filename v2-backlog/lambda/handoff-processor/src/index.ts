// SQS processor - creates handoff records in DynamoDB and sends SNS notifications
import { SQSEvent, SQSHandler } from 'aws-lambda';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, PutCommand } from '@aws-sdk/lib-dynamodb';
import { SNSClient, PublishCommand } from '@aws-sdk/client-sns';

const docClient = DynamoDBDocumentClient.from(
  new DynamoDBClient({ region: process.env.REGION || 'ca-central-1' }),
  { marshallOptions: { removeUndefinedValues: true } }
);
const snsClient = new SNSClient({ region: process.env.REGION || 'ca-central-1' });

const HANDOFF_TABLE = process.env.HANDOFF_TABLE || '';
const SNS_TOPIC_ARN = process.env.SNS_TOPIC_ARN || '';

export const handler: SQSHandler = async (event: SQSEvent): Promise<void> => {
  for (const record of event.Records) {
    const body = JSON.parse(record.body);
    
    await docClient.send(new PutCommand({
      TableName: HANDOFF_TABLE,
      Item: {
        PK: `HANDOFF#${body.handoffId}`,
        SK: 'METADATA',
        ...body,
        createdAt: new Date().toISOString(),
      },
    }));

    if (SNS_TOPIC_ARN) {
      await snsClient.send(new PublishCommand({
        TopicArn: SNS_TOPIC_ARN,
        Message: JSON.stringify(body),
        Subject: 'Handoff Created',
      }));
    }
  }
};
