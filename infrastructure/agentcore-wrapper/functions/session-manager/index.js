const { DynamoDBClient } = require('@aws-sdk/client-dynamodb');
const { DynamoDBDocumentClient, GetCommand } = require('@aws-sdk/lib-dynamodb');

const docClient = DynamoDBDocumentClient.from(new DynamoDBClient({}));
const SESSIONS_TABLE = process.env.SESSIONS_TABLE_NAME || 'AgentSessions-dev';

exports.handler = async (event, context) => {
  const requestId = context.awsRequestId;

  try {
    const sessionId = event.pathParameters?.id;
    if (!sessionId) {
      return errorResponse(400, 'Missing session ID', requestId);
    }

    const userId = event.requestContext.authorizer?.userId;
    if (!userId) {
      return errorResponse(401, 'Unauthorized', requestId);
    }

    const result = await docClient.send(new GetCommand({
      TableName: SESSIONS_TABLE,
      Key: { PK: `SESSION#${sessionId}`, SK: 'STATE' }
    }));

    if (!result.Item) {
      return errorResponse(404, 'Session not found or expired', requestId);
    }

    if (result.Item.user_id !== userId) {
      console.warn(`User ${userId} attempted to access session ${sessionId} owned by ${result.Item.user_id}`);
      return errorResponse(403, 'Forbidden', requestId);
    }

    return {
      statusCode: 200,
      headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
      body: JSON.stringify({
        sessionId,
        userId: result.Item.user_id,
        lastActivity: result.Item.last_activity,
        messageCount: result.Item.message_count,
        structuredQuery: result.Item.structured_query,
        requestId
      })
    };
  } catch (error) {
    console.error('Error:', error);
    return errorResponse(500, 'Internal server error', requestId);
  }
};

function errorResponse(statusCode, message, requestId) {
  return {
    statusCode,
    headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
    body: JSON.stringify({ error: message, requestId, timestamp: new Date().toISOString() })
  };
}
