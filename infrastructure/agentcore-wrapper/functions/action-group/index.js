const axios = require('axios');

const LEGACY_API_BASE_URL = process.env.LEGACY_API_BASE_URL || '';

exports.handler = async (event, context) => {
  const requestId = context.requestId;

  try {
    const userId = event.sessionAttributes.userId || 'unknown';
    const userEmail = event.sessionAttributes.email || 'unknown';
    const groups = JSON.parse(event.sessionAttributes.permissionGroups || '[]');

    // Route to appropriate handler
    const result = await routeRequest(event, { userId, userEmail, groups }, requestId);

    return {
      messageVersion: event.messageVersion,
      response: {
        actionGroup: event.actionGroup,
        apiPath: event.apiPath,
        httpMethod: event.httpMethod,
        httpStatusCode: 200,
        responseBody: {
          'application/json': {
            body: JSON.stringify(result)
          }
        }
      }
    };
  } catch (error) {
    console.error('Action group error:', error);
    
    return {
      messageVersion: event.messageVersion,
      response: {
        actionGroup: event.actionGroup,
        apiPath: event.apiPath,
        httpMethod: event.httpMethod,
        httpStatusCode: 500,
        responseBody: {
          'application/json': {
            body: JSON.stringify({ error: 'Internal server error', requestId })
          }
        }
      }
    };
  }
};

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
