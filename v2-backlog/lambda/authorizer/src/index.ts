// API Gateway authorizer - validates JWT tokens and returns IAM policy
import {
  APIGatewayAuthorizerResult,
  APIGatewayTokenAuthorizerEvent,
} from 'aws-lambda';

export const handler = async (
  event: APIGatewayTokenAuthorizerEvent
): Promise<APIGatewayAuthorizerResult> => {
  // TODO: Validate JWT and extract user context
  const userId = 'user-placeholder';

  return {
    principalId: userId,
    policyDocument: {
      Version: '2012-10-17',
      Statement: [{
        Action: 'execute-api:Invoke',
        Effect: 'Allow',
        Resource: event.methodArn,
      }],
    },
    context: {
      userId,
      email: 'user@example.com',
      permissionGroups: JSON.stringify(['fleet_readers']),
    },
  };
};
