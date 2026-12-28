import { APIGatewayProxyEvent, APIGatewayProxyResult } from 'aws-lambda';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, GetCommand } from '@aws-sdk/lib-dynamodb';

const client = new DynamoDBClient({});
const docClient = DynamoDBDocumentClient.from(client);

const HANDOFF_TABLE = process.env.HANDOFF_TABLE_NAME || 'HandoffQueue-dev';

interface HandoffRecord {
  handoff_id: string;
  user_id: string;
  original_request: string;
  interpreted_query?: Record<string, unknown>;
  clarification_attempts: unknown[];
  escalation_reason: string;
  escalation_time: string;
  session_id: string;
  request_id: string;
  status: 'pending' | 'in_progress' | 'resolved' | 'cancelled';
  resolution?: string;
  resolved_at?: string;
  resolved_by?: string;
}

/**
 * Lambda handler for GET /handoff/{id}
 * Retrieves handoff status and details from DynamoDB
 */
export async function handler(event: APIGatewayProxyEvent): Promise<APIGatewayProxyResult> {
  const requestId = event.requestContext.requestId;
  const timestamp = new Date().toISOString();

  try {
    // Extract handoff ID from path parameters
    const handoffId = event.pathParameters?.id;
    
    if (!handoffId) {
      return {
        statusCode: 400,
        headers: {
          'Content-Type': 'application/json',
          'Access-Control-Allow-Origin': '*',
        },
        body: JSON.stringify({
          error: 'Missing handoff ID',
          requestId,
          timestamp,
        }),
      };
    }

    // Extract user context from authorizer (set by Authorization Lambda)
    const userContext = event.requestContext.authorizer;
    const userId = userContext?.userId;
    const permissionGroups = userContext?.permissionGroups;

    if (!userId) {
      return {
        statusCode: 401,
        headers: {
          'Content-Type': 'application/json',
          'Access-Control-Allow-Origin': '*',
        },
        body: JSON.stringify({
          error: 'Unauthorized: Missing user context',
          requestId,
          timestamp,
        }),
      };
    }

    // Retrieve handoff record from DynamoDB
    const result = await docClient.send(
      new GetCommand({
        TableName: HANDOFF_TABLE,
        Key: {
          PK: `HANDOFF#${handoffId}`,
          SK: 'METADATA',
        },
      })
    );

    if (!result.Item) {
      return {
        statusCode: 404,
        headers: {
          'Content-Type': 'application/json',
          'Access-Control-Allow-Origin': '*',
        },
        body: JSON.stringify({
          error: 'Handoff not found',
          requestId,
          timestamp,
        }),
      };
    }

    const handoff = result.Item as HandoffRecord;

    // Verify user has permission to view this handoff
    // User can view their own handoffs, or fleet managers can view any
    const isFleetManager = permissionGroups?.includes('fleet_managers');
    const isOwner = handoff.user_id === userId;

    if (!isOwner && !isFleetManager) {
      console.warn(`User ${userId} attempted to access handoff ${handoffId} owned by ${handoff.user_id}`);
      return {
        statusCode: 403,
        headers: {
          'Content-Type': 'application/json',
          'Access-Control-Allow-Origin': '*',
        },
        body: JSON.stringify({
          error: 'Forbidden: Cannot access another user\'s handoff',
          requestId,
          timestamp,
        }),
      };
    }

    // Return handoff data
    return {
      statusCode: 200,
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*',
      },
      body: JSON.stringify({
        handoffId: handoff.handoff_id,
        userId: handoff.user_id,
        originalRequest: handoff.original_request,
        interpretedQuery: handoff.interpreted_query,
        clarificationAttempts: handoff.clarification_attempts,
        escalationReason: handoff.escalation_reason,
        escalationTime: handoff.escalation_time,
        sessionId: handoff.session_id,
        status: handoff.status,
        resolution: handoff.resolution,
        resolvedAt: handoff.resolved_at,
        resolvedBy: handoff.resolved_by,
        requestId,
        timestamp,
      }),
    };
  } catch (error) {
    console.error('Error retrieving handoff:', error);
    return {
      statusCode: 500,
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*',
      },
      body: JSON.stringify({
        error: 'Internal server error retrieving handoff',
        requestId,
        timestamp,
      }),
    };
  }
}
