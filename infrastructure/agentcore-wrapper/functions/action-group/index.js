const axios = require('axios');
const { DynamoDBClient } = require('@aws-sdk/client-dynamodb');
const { DynamoDBDocumentClient, GetCommand, PutCommand, UpdateCommand } = require('@aws-sdk/lib-dynamodb');

const docClient = DynamoDBDocumentClient.from(new DynamoDBClient({}));

const LEGACY_API_BASE_URL = process.env.LEGACY_API_BASE_URL || '';
const SESSIONS_TABLE = process.env.SESSIONS_TABLE || '';
const AUDIT_LOG_TABLE = process.env.AUDIT_LOG_TABLE || '';

exports.handler = async (event, context) => {
  const requestId = context.requestId;

  try {
    const userId = event.sessionAttributes.userId || 'unknown';
    const userEmail = event.sessionAttributes.email || 'unknown';
    const groups = JSON.parse(event.sessionAttributes.permissionGroups || '[]');
    const sessionId = event.sessionId;

    // Check if this is a position update that needs confirmation
    if (event.httpMethod === 'POST' && event.apiPath.includes('/position')) {
      const confirmationState = await checkConfirmationState(sessionId, event);
      
      if (!confirmationState.confirmed) {
        // Store pending update and ask for confirmation
        await storePendingUpdate(sessionId, event, { userId, userEmail, groups });
        
        return buildResponse(event, 200, {
          requiresConfirmation: true,
          message: confirmationState.message,
          pendingUpdate: confirmationState.details
        });
      }
      
      // Confirmation received, proceed with update
      await clearPendingUpdate(sessionId);
    }

    // Route to appropriate handler
    const result = await routeRequest(event, { userId, userEmail, groups }, requestId);

    // Log successful API call
    await logAudit(userId, 'API_CALL', {
      requestId,
      method: event.httpMethod,
      path: event.apiPath,
      statusCode: result.statusCode
    });

    return buildResponse(event, 200, result);
  } catch (error) {
    console.error('Action group error:', error);
    
    return buildResponse(event, 500, { 
      error: 'Internal server error', 
      requestId 
    });
  }
};

function buildResponse(event, statusCode, body) {
  return {
    messageVersion: event.messageVersion,
    response: {
      actionGroup: event.actionGroup,
      apiPath: event.apiPath,
      httpMethod: event.httpMethod,
      httpStatusCode: statusCode,
      responseBody: {
        'application/json': {
          body: JSON.stringify(body)
        }
      }
    }
  };
}

async function routeRequest(event, userContext, requestId) {
  const { apiPath, httpMethod, parameters = [], requestBody } = event;

  // Convert parameters array to object
  const params = parameters.reduce((acc, p) => {
    acc[p.name] = p.value;
    return acc;
  }, {});

  // Build legacy API URL
  let url = `${LEGACY_API_BASE_URL}${apiPath}`;
  
  // Add query parameters for GET requests
  if (httpMethod === 'GET' && Object.keys(params).length > 0) {
    const query = new URLSearchParams(params).toString();
    url += `?${query}`;
  }

  console.log(`Calling legacy API: ${httpMethod} ${url}`, { requestId, userId: userContext.userId });

  try {
    const config = {
      method: httpMethod.toLowerCase(),
      url,
      headers: {
        'X-User-Id': userContext.userId,
        'X-User-Email': userContext.userEmail,
        'X-Request-Id': requestId
      }
    };

    if (httpMethod === 'POST' && requestBody?.content) {
      config.data = requestBody.content['application/json'];
    }

    const response = await axios(config);
    
    return {
      success: true,
      data: response.data,
      statusCode: response.status,
      requestId
    };
  } catch (error) {
    console.error('Legacy API error:', error.response?.data || error.message);
    
    if (error.response?.status === 403) {
      return {
        success: false,
        error: 'You do not have permission to access this resource',
        statusCode: 403,
        requestId
      };
    }

    if (error.response?.status === 404) {
      return {
        success: false,
        error: 'Resource not found',
        statusCode: 404,
        requestId
      };
    }

    return {
      success: false,
      error: 'Failed to retrieve data from the legacy API',
      statusCode: error.response?.status || 500,
      requestId
    };
  }
}

async function checkConfirmationState(sessionId, event) {
  try {
    // Check if this is a confirmation response
    const userMessage = event.inputText?.toLowerCase() || '';
    const isConfirmation = /\b(yes|confirm|ok|proceed|correct)\b/.test(userMessage);
    const isDenial = /\b(no|cancel|stop|abort)\b/.test(userMessage);

    // Get pending update if exists
    const result = await docClient.send(new GetCommand({
      TableName: SESSIONS_TABLE,
      Key: { PK: sessionId, SK: 'PENDING_UPDATE' }
    }));

    if (result.Item) {
      // We have a pending update
      if (isConfirmation) {
        return { confirmed: true };
      }
      if (isDenial) {
        await clearPendingUpdate(sessionId);
        return {
          confirmed: false,
          message: 'Position update cancelled. How else can I help you?',
          details: null
        };
      }
      // Still waiting for confirmation
      return {
        confirmed: false,
        message: 'Please confirm: Type "yes" to proceed or "no" to cancel.',
        details: result.Item.updateDetails
      };
    }

    // This is a new position update request
    const params = event.parameters.reduce((acc, p) => {
      acc[p.name] = p.value;
      return acc;
    }, {});

    const details = {
      vehicle: params.vehicleId || params.vehicle || 'unknown',
      latitude: params.lat || params.latitude,
      longitude: params.lon || params.longitude,
      timestamp: params.timestamp || new Date().toISOString()
    };

    // Validate coordinates
    const lat = parseFloat(details.latitude);
    const lon = parseFloat(details.longitude);
    
    if (isNaN(lat) || lat < -90 || lat > 90) {
      throw new Error(`Invalid latitude: ${details.latitude}`);
    }
    if (isNaN(lon) || lon < -180 || lon > 180) {
      throw new Error(`Invalid longitude: ${details.longitude}`);
    }

    return {
      confirmed: false,
      message: `I will update vehicle ${details.vehicle} to position [${lat}, ${lon}] at ${details.timestamp}. Please confirm: Type "yes" to proceed or "no" to cancel.`,
      details
    };
  } catch (error) {
    console.error('Confirmation check failed:', error);
    throw error;
  }
}

async function storePendingUpdate(sessionId, event, userContext) {
  try {
    const params = event.parameters.reduce((acc, p) => {
      acc[p.name] = p.value;
      return acc;
    }, {});

    const ttl = Math.floor(Date.now() / 1000) + 300; // 5 min expiry

    await docClient.send(new PutCommand({
      TableName: SESSIONS_TABLE,
      Item: {
        PK: sessionId,
        SK: 'PENDING_UPDATE',
        updateDetails: params,
        event: event,
        userContext,
        timestamp: new Date().toISOString(),
        ttl
      }
    }));
  } catch (error) {
    console.error('Failed to store pending update:', error);
  }
}

async function clearPendingUpdate(sessionId) {
  try {
    await docClient.send(new UpdateCommand({
      TableName: SESSIONS_TABLE,
      Key: { PK: sessionId, SK: 'PENDING_UPDATE' },
      UpdateExpression: 'REMOVE updateDetails, event, userContext'
    }));
  } catch (error) {
    console.error('Failed to clear pending update:', error);
  }
}

async function logAudit(userId, eventType, details) {
  try {
    const timestamp = new Date().toISOString();
    const ttl = Math.floor(Date.now() / 1000) + 7776000; // 90 days

    await docClient.send(new PutCommand({
      TableName: AUDIT_LOG_TABLE,
      Item: {
        PK: `USER#${userId}`,
        SK: `${eventType}#${timestamp}`,
        event_type: eventType,
        timestamp,
        ttl,
        ...details
      }
    }));
  } catch (error) {
    console.error('Audit log failed:', error);
  }
}
