const { BedrockAgentRuntimeClient, InvokeAgentCommand } = require('@aws-sdk/client-bedrock-agent-runtime');
const { DynamoDBClient } = require('@aws-sdk/client-dynamodb');
const { DynamoDBDocumentClient, UpdateCommand, GetCommand, PutCommand } = require('@aws-sdk/lib-dynamodb');

const bedrockClient = new BedrockAgentRuntimeClient({ region: process.env.BEDROCK_REGION || 'us-west-2' });
const docClient = DynamoDBDocumentClient.from(new DynamoDBClient({ region: process.env.REGION || 'ca-central-1' }));

const AGENT_ID = process.env.AGENT_ID || '';
const AGENT_ALIAS_ID = process.env.AGENT_ALIAS_ID || '';
const SESSIONS_TABLE = process.env.SESSIONS_TABLE || '';
const RATE_LIMITS_TABLE = process.env.RATE_LIMITS_TABLE || '';
const AUDIT_LOG_TABLE = process.env.AUDIT_LOG_TABLE || '';

const MAX_REQUESTS_PER_MINUTE = 60;

exports.handler = async (event, context) => {
  const requestId = context.awsRequestId;
  const startTime = Date.now();

  try {
    const userContext = extractUserContext(event);
    if (!userContext) {
      await logAudit(null, 'AUTH_FAILED', { requestId, reason: 'Missing user context' });
      return errorResponse(401, 'Unauthorized: Missing user context', requestId);
    }

    const body = JSON.parse(event.body || '{}');
    if (!body.message) {
      await logAudit(userContext.userId, 'BAD_REQUEST', { requestId, reason: 'Missing message' });
      return errorResponse(400, 'Missing message field', requestId);
    }

    // Check rate limit
    const rateLimitCheck = await checkRateLimit(userContext.userId);
    if (!rateLimitCheck.allowed) {
      await logAudit(userContext.userId, 'RATE_LIMITED', { requestId, count: rateLimitCheck.count });
      return {
        statusCode: 429,
        headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*', 'Retry-After': '60' },
        body: JSON.stringify({
          error: 'I need a moment to catch up. Please try again shortly.',
          requestId,
          timestamp: new Date().toISOString()
        })
      };
    }

    const sessionId = body.sessionId || generateSessionId(userContext.userId);

    await updateSession(sessionId, userContext.userId);
    await incrementRateLimit(userContext.userId);

    const agentResponse = await invokeAgent(sessionId, body.message, userContext, requestId);

    const duration = Date.now() - startTime;
    await logAudit(userContext.userId, 'CHAT_SUCCESS', { 
      requestId, 
      sessionId, 
      messageLength: body.message.length,
      duration 
    });

    // Add warning if approaching limit
    let warning;
    if (rateLimitCheck.count >= 50) {
      warning = `You've made ${rateLimitCheck.count} requests this minute. Limit is ${MAX_REQUESTS_PER_MINUTE}.`;
    }

    return {
      statusCode: 200,
      headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
      body: JSON.stringify({
        sessionId,
        response: agentResponse,
        ...(warning && { warning }),
        metadata: { requestId, userId: userContext.userId, timestamp: new Date().toISOString() }
      })
    };
  } catch (error) {
    console.error('Error:', error);
    await logAudit(null, 'ERROR', { requestId, error: error.message }).catch(() => {});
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

async function checkRateLimit(userId) {
  try {
    const now = Date.now();
    const minuteKey = Math.floor(now / 60000);
    
    const result = await docClient.send(new GetCommand({
      TableName: RATE_LIMITS_TABLE,
      Key: { PK: `USER#${userId}`, SK: `MINUTE#${minuteKey}` }
    }));

    const count = result.Item?.count || 0;
    return {
      allowed: count < MAX_REQUESTS_PER_MINUTE,
      count
    };
  } catch (error) {
    console.error('Rate limit check failed:', error);
    return { allowed: true, count: 0 }; // Fail open
  }
}

async function incrementRateLimit(userId) {
  try {
    const now = Date.now();
    const minuteKey = Math.floor(now / 60000);
    const ttl = Math.floor(now / 1000) + 120; // 2 min TTL

    await docClient.send(new UpdateCommand({
      TableName: RATE_LIMITS_TABLE,
      Key: { PK: `USER#${userId}`, SK: `MINUTE#${minuteKey}` },
      UpdateExpression: 'ADD #count :inc SET #ttl = :ttl',
      ExpressionAttributeNames: { '#count': 'count', '#ttl': 'ttl' },
      ExpressionAttributeValues: { ':inc': 1, ':ttl': ttl }
    }));
  } catch (error) {
    console.error('Rate limit increment failed:', error);
    // Non-critical, continue
  }
}

async function logAudit(userId, eventType, details) {
  try {
    const timestamp = new Date().toISOString();
    const ttl = Math.floor(Date.now() / 1000) + 7776000; // 90 days

    await docClient.send(new PutCommand({
      TableName: AUDIT_LOG_TABLE,
      Item: {
        PK: `USER#${userId || 'UNKNOWN'}`,
        SK: `${eventType}#${timestamp}`,
        event_type: eventType,
        timestamp,
        ttl,
        ...details
      }
    }));
  } catch (error) {
    console.error('Audit log failed:', error);
    // Non-critical, continue
  }
}
