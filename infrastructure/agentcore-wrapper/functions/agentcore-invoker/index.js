const { BedrockAgentRuntimeClient, InvokeAgentCommand } = require('@aws-sdk/client-bedrock-agent-runtime');
const { DynamoDBClient } = require('@aws-sdk/client-dynamodb');
const { DynamoDBDocumentClient, UpdateCommand } = require('@aws-sdk/lib-dynamodb');

const bedrockClient = new BedrockAgentRuntimeClient({ region: process.env.BEDROCK_REGION || 'us-west-2' });
const docClient = DynamoDBDocumentClient.from(new DynamoDBClient({ region: process.env.REGION || 'ca-central-1' }));

const AGENT_ID = process.env.AGENT_ID || '';
const AGENT_ALIAS_ID = process.env.AGENT_ALIAS_ID || '';
const SESSIONS_TABLE = process.env.SESSIONS_TABLE || '';

exports.handler = async (event, context) => {
  const requestId = context.awsRequestId;

  try {
    const userContext = extractUserContext(event);
    if (!userContext) {
      return errorResponse(401, 'Unauthorized: Missing user context', requestId);
    }

    const body = JSON.parse(event.body || '{}');
    if (!body.message) {
      return errorResponse(400, 'Missing message field', requestId);
    }

    const sessionId = body.sessionId || generateSessionId(userContext.userId);

    await updateSession(sessionId, userContext.userId);

    const agentResponse = await invokeAgent(sessionId, body.message, userContext, requestId);

    return {
      statusCode: 200,
      headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
      body: JSON.stringify({
        sessionId,
        response: agentResponse,
        metadata: { requestId, userId: userContext.userId, timestamp: new Date().toISOString() }
      })
    };
  } catch (error) {
    console.error('Error:', error);
    return errorResponse(500, 'Internal server error', requestId);
  }
};

function extractUserContext(event) {
  const auth = event.requestContext?.authorizer;
  if (!auth?.userId || !auth?.email) return null;

  let groups = [];
  try {
    groups = auth.permissionGroups ? JSON.parse(auth.permissionGroups) : [];
  } catch (e) {
    console.warn('Failed to parse permission groups');
  }

  return {
    userId: auth.userId,
    email: auth.email,
    permissionGroups: groups,
    ipAddress: event.requestContext?.identity?.sourceIp || 'unknown'
  };
}

function generateSessionId(userId) {
  const timestamp = Date.now();
  const random = Math.random().toString(36).substring(2, 15);
  return `SESSION#${userId}#${timestamp}#${random}`;
}

async function updateSession(sessionId, userId) {
  try {
    const ttl = Math.floor(Date.now() / 1000) + 1800; // 30 min
    await docClient.send(new UpdateCommand({
      TableName: SESSIONS_TABLE,
      Key: { PK: sessionId, SK: 'STATE' },
      UpdateExpression: 'SET user_id = :userId, last_activity = :now, ttl = :ttl ADD message_count :inc',
      ExpressionAttributeValues: {
        ':userId': userId,
        ':now': new Date().toISOString(),
        ':ttl': ttl,
        ':inc': 1
      }
    }));
  } catch (error) {
    console.error('Session update failed:', error);
    // Non-critical, continue
  }
}

async function invokeAgent(sessionId, message, userContext, requestId) {
  const sessionState = {
    sessionAttributes: {
      userId: userContext.userId,
      email: userContext.email,
      permissionGroups: JSON.stringify(userContext.permissionGroups),
      ipAddress: userContext.ipAddress,
      requestId,
      timestamp: new Date().toISOString()
    },
    promptSessionAttributes: {
      userPermissions: userContext.permissionGroups.join(','),
      isPositionUpdater: userContext.permissionGroups.includes('position_updaters') ? 'true' : 'false'
    }
  };

  const command = new InvokeAgentCommand({
    agentId: AGENT_ID,
    agentAliasId: AGENT_ALIAS_ID,
    sessionId,
    sessionState,
    inputText: message
  });

  const response = await bedrockClient.send(command);
  
  let fullResponse = '';
  for await (const event of response.completion) {
    if (event.chunk?.bytes) {
      fullResponse += new TextDecoder().decode(event.chunk.bytes);
    }
  }

  return fullResponse || 'I could not generate a response. Please try rephrasing.';
}

function errorResponse(statusCode, message, requestId) {
  return {
    statusCode,
    headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
    body: JSON.stringify({ error: message, requestId, timestamp: new Date().toISOString() })
  };
}
