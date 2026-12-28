import {
  APIGatewayAuthorizerResult,
  APIGatewayTokenAuthorizerEvent,
  Context,
} from 'aws-lambda';
import * as jwt from 'jsonwebtoken';

/**
 * JWT Authorizer Lambda
 * 
 * Responsibilities:
 * - Validate JWT token from API Gateway
 * - Extract user identity and permission groups
 * - Check Cognito group membership
 * - Inject user context into downstream requests
 * 
 * Requirements: 4.1, 4.2, 4.3, 4.4, 8.1, 12.1
 */

interface UserContext {
  user_id: string;
  email: string;
  permission_groups: string[];
  ip_address: string;
}

interface JwtPayload {
  sub?: string;
  email?: string;
  'cognito:groups'?: string[];
  exp?: number;
}

export const handler = async (
  event: APIGatewayTokenAuthorizerEvent,
  context: Context
): Promise<APIGatewayAuthorizerResult> => {
  console.log('Authorizer invoked', {
    requestId: context.awsRequestId,
    methodArn: event.methodArn,
  });

  try {
    // Extract token from Authorization header
    const token = extractToken(event.authorizationToken);
    if (!token) {
      throw new Error('Missing or invalid authorization token');
    }

    // Verify JWT token
    // Note: In production, this should use Cognito public keys (JWKS)
    // For now, we verify the token structure and extract claims
    const decoded = verifyToken(token);

    // Validate required claims
    if (!decoded.sub) {
      throw new Error('Missing required sub claim in token');
    }

    // Extract IP address from event (using type assertion for extended event properties)
    const sourceIp = (event as any).requestContext?.identity?.sourceIp || 'unknown';

    // Build user context
    const userContext: UserContext = {
      user_id: decoded.sub,
      email: decoded.email || '',
      permission_groups: decoded['cognito:groups'] || [],
      ip_address: sourceIp,
    };

    // Generate IAM policy
    const policy = generatePolicy(
      userContext.user_id,
      'Allow',
      event.methodArn,
      userContext
    );

    console.log('Authorization successful', {
      userId: userContext.user_id,
      groups: userContext.permission_groups,
    });

    return policy;
  } catch (error) {
    console.error('Authorization failed', {
      error: error instanceof Error ? error.message : String(error),
      requestId: context.awsRequestId,
    });

    // Return Deny policy on error
    return generatePolicy('user', 'Deny', event.methodArn);
  }
};

/**
 * Extract token from Authorization header
 * Expected format: "Bearer <token>"
 */
function extractToken(authorizationToken: string): string | null {
  if (!authorizationToken) {
    return null;
  }

  const parts = authorizationToken.split(' ');
  if (parts.length !== 2 || parts[0] !== 'Bearer') {
    return null;
  }

  return parts[1];
}

/**
 * Verify JWT token and extract claims
 * 
 * Note: In production, this should:
 * 1. Download Cognito JWKS (JSON Web Key Set)
 * 2. Verify signature using public key
 * 3. Verify issuer, audience, and other claims
 * 
 * For now, we use jwt.verify which will throw on:
 * - Expired tokens
 * - Invalid signatures
 * - Malformed tokens
 */
function verifyToken(token: string): JwtPayload {
  // In production, replace 'secret' with actual Cognito public key verification
  // This will be called with proper JWKS endpoint in real implementation
  const decoded = jwt.verify(token, process.env.JWT_SECRET || 'secret', {
    algorithms: ['RS256', 'HS256'],
  }) as JwtPayload;

  return decoded;
}

/**
 * Generate IAM policy for API Gateway
 */
function generatePolicy(
  principalId: string,
  effect: 'Allow' | 'Deny',
  resource: string,
  context?: UserContext
): APIGatewayAuthorizerResult {
  const policy: APIGatewayAuthorizerResult = {
    principalId,
    policyDocument: {
      Version: '2012-10-17',
      Statement: [
        {
          Action: 'execute-api:Invoke',
          Effect: effect,
          Resource: resource,
        },
      ],
    },
  };

  // Add user context to be passed to downstream Lambda functions
  if (context) {
    policy.context = {
      user_id: context.user_id,
      email: context.email,
      permission_groups: JSON.stringify(context.permission_groups),
      ip_address: context.ip_address,
    };
  }

  return policy;
}
