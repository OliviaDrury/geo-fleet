import {
  APIGatewayTokenAuthorizerEvent,
  Context,
} from 'aws-lambda';
import * as jwt from 'jsonwebtoken';
import { handler } from './index';

// Mock jsonwebtoken
jest.mock('jsonwebtoken');
const mockedJwt = jwt as jest.Mocked<typeof jwt>;

// Mock AWS SDK
jest.mock('@aws-sdk/client-cognito-identity-provider');

describe('Authorization Lambda', () => {
  let mockEvent: APIGatewayTokenAuthorizerEvent;
  let mockContext: Context;

  beforeEach(() => {
    // Reset mocks
    jest.clearAllMocks();

    // Mock console methods
    jest.spyOn(console, 'log').mockImplementation();
    jest.spyOn(console, 'error').mockImplementation();

    // Setup default mock event
    // Using 'as any' to allow requestContext which isn't in the strict type
    mockEvent = {
      type: 'TOKEN',
      methodArn: 'arn:aws:execute-api:us-east-1:123456789012:abcdef123/prod/POST/agent/invoke',
      authorizationToken: 'Bearer valid-jwt-token',
      requestContext: {
        accountId: '123456789012',
        apiId: 'abcdef123',
        protocol: 'HTTP/1.1',
        httpMethod: 'POST',
        path: '/agent/invoke',
        stage: 'prod',
        requestId: 'test-request-id',
        requestTime: '09/Apr/2015:12:34:56 +0000',
        requestTimeEpoch: 1428582896000,
        identity: {
          cognitoIdentityPoolId: null,
          accountId: null,
          cognitoIdentityId: null,
          caller: null,
          apiKey: null,
          sourceIp: '203.0.113.1',
          cognitoAuthenticationType: null,
          cognitoAuthenticationProvider: null,
          userArn: null,
          userAgent: 'Custom User Agent String',
          user: null,
          accessKey: null,
          apiKeyId: null,
          clientCert: null,
          principalOrgId: null,
        },
        resourceId: 'resource-id',
        resourcePath: '/agent/invoke',
      },
    } as any;

    // Setup default mock context
    mockContext = {
      callbackWaitsForEmptyEventLoop: true,
      functionName: 'authorizer-function',
      functionVersion: '1',
      invokedFunctionArn: 'arn:aws:lambda:us-east-1:123456789012:function:authorizer-function',
      memoryLimitInMB: '128',
      awsRequestId: 'test-request-id',
      logGroupName: '/aws/lambda/authorizer-function',
      logStreamName: '2024/01/01/[$LATEST]abcdef',
      getRemainingTimeInMillis: () => 30000,
      done: jest.fn(),
      fail: jest.fn(),
      succeed: jest.fn(),
    };
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('JWT Token Validation', () => {
    it('should allow access with valid JWT token containing all required claims', async () => {
      const mockDecodedToken = {
        sub: 'user-123',
        email: 'user@example.com',
        'cognito:groups': ['fleet_readers'],
        exp: Math.floor(Date.now() / 1000) + 3600, // expires in 1 hour
      };

      mockedJwt.verify.mockReturnValue(mockDecodedToken as any);

      const result = await handler(mockEvent, mockContext);

      expect(result.principalId).toBe('user-123');
      expect(result.policyDocument.Statement[0].Effect).toBe('Allow');
      expect(result.context).toBeDefined();
      expect(result.context?.user_id).toBe('user-123');
      expect(result.context?.email).toBe('user@example.com');
      expect(JSON.parse(result.context?.permission_groups as string)).toEqual(['fleet_readers']);
    });

    it('should deny access with expired JWT token', async () => {
      const error = new Error('jwt expired');
      error.name = 'TokenExpiredError';
      mockedJwt.verify.mockImplementation(() => {
        throw error;
      });

      const result = await handler(mockEvent, mockContext);

      expect(result.principalId).toBe('user');
      expect(result.policyDocument.Statement[0].Effect).toBe('Deny');
      expect(result.context).toBeUndefined();
      expect(console.error).toHaveBeenCalledWith(
        'Authorization failed',
        expect.objectContaining({
          error: 'jwt expired',
          requestId: mockContext.awsRequestId,
        })
      );
    });

    it('should deny access with invalid JWT signature', async () => {
      const error = new Error('invalid signature');
      error.name = 'JsonWebTokenError';
      mockedJwt.verify.mockImplementation(() => {
        throw error;
      });

      const result = await handler(mockEvent, mockContext);

      expect(result.principalId).toBe('user');
      expect(result.policyDocument.Statement[0].Effect).toBe('Deny');
      expect(result.context).toBeUndefined();
    });

    it('should deny access with malformed JWT token', async () => {
      const error = new Error('jwt malformed');
      error.name = 'JsonWebTokenError';
      mockedJwt.verify.mockImplementation(() => {
        throw error;
      });

      const result = await handler(mockEvent, mockContext);

      expect(result.principalId).toBe('user');
      expect(result.policyDocument.Statement[0].Effect).toBe('Deny');
    });

    it('should deny access when authorization header is missing', async () => {
      mockEvent.authorizationToken = '';

      const result = await handler(mockEvent, mockContext);

      expect(result.principalId).toBe('user');
      expect(result.policyDocument.Statement[0].Effect).toBe('Deny');
    });

    it('should deny access when Bearer prefix is missing', async () => {
      mockEvent.authorizationToken = 'invalid-token-format';

      const result = await handler(mockEvent, mockContext);

      expect(result.principalId).toBe('user');
      expect(result.policyDocument.Statement[0].Effect).toBe('Deny');
    });
  });

  describe('Permission Group Extraction', () => {
    it('should extract single permission group from cognito:groups claim', async () => {
      const mockDecodedToken = {
        sub: 'user-123',
        email: 'reader@example.com',
        'cognito:groups': ['fleet_readers'],
        exp: Math.floor(Date.now() / 1000) + 3600,
      };

      mockedJwt.verify.mockReturnValue(mockDecodedToken as any);

      const result = await handler(mockEvent, mockContext);

      expect(result.context?.permission_groups).toBe(JSON.stringify(['fleet_readers']));
    });

    it('should extract multiple permission groups from cognito:groups claim', async () => {
      const mockDecodedToken = {
        sub: 'user-456',
        email: 'manager@example.com',
        'cognito:groups': ['fleet_readers', 'position_updaters', 'fleet_managers'],
        exp: Math.floor(Date.now() / 1000) + 3600,
      };

      mockedJwt.verify.mockReturnValue(mockDecodedToken as any);

      const result = await handler(mockEvent, mockContext);

      const groups = JSON.parse(result.context?.permission_groups as string);
      expect(groups).toHaveLength(3);
      expect(groups).toContain('fleet_readers');
      expect(groups).toContain('position_updaters');
      expect(groups).toContain('fleet_managers');
    });

    it('should handle users with no permission groups', async () => {
      const mockDecodedToken = {
        sub: 'user-789',
        email: 'nogroups@example.com',
        'cognito:groups': [],
        exp: Math.floor(Date.now() / 1000) + 3600,
      };

      mockedJwt.verify.mockReturnValue(mockDecodedToken as any);

      const result = await handler(mockEvent, mockContext);

      expect(result.context?.permission_groups).toBe(JSON.stringify([]));
    });

    it('should handle missing cognito:groups claim with empty array', async () => {
      const mockDecodedToken = {
        sub: 'user-101',
        email: 'missinggroups@example.com',
        exp: Math.floor(Date.now() / 1000) + 3600,
      };

      mockedJwt.verify.mockReturnValue(mockDecodedToken as any);

      const result = await handler(mockEvent, mockContext);

      expect(result.context?.permission_groups).toBe(JSON.stringify([]));
    });

    it('should handle position_updaters group specifically', async () => {
      const mockDecodedToken = {
        sub: 'user-202',
        email: 'updater@example.com',
        'cognito:groups': ['position_updaters'],
        exp: Math.floor(Date.now() / 1000) + 3600,
      };

      mockedJwt.verify.mockReturnValue(mockDecodedToken as any);

      const result = await handler(mockEvent, mockContext);

      const groups = JSON.parse(result.context?.permission_groups as string);
      expect(groups).toContain('position_updaters');
    });
  });

  describe('User Context Building', () => {
    it('should extract user_id from sub claim', async () => {
      const mockDecodedToken = {
        sub: 'unique-user-id-12345',
        email: 'user@example.com',
        'cognito:groups': ['fleet_readers'],
        exp: Math.floor(Date.now() / 1000) + 3600,
      };

      mockedJwt.verify.mockReturnValue(mockDecodedToken as any);

      const result = await handler(mockEvent, mockContext);

      expect(result.context?.user_id).toBe('unique-user-id-12345');
      expect(result.principalId).toBe('unique-user-id-12345');
    });

    it('should extract email from email claim', async () => {
      const mockDecodedToken = {
        sub: 'user-123',
        email: 'john.doe@fleet.com',
        'cognito:groups': ['fleet_readers'],
        exp: Math.floor(Date.now() / 1000) + 3600,
      };

      mockedJwt.verify.mockReturnValue(mockDecodedToken as any);

      const result = await handler(mockEvent, mockContext);

      expect(result.context?.email).toBe('john.doe@fleet.com');
    });

    it('should extract IP address from request context', async () => {
      const mockDecodedToken = {
        sub: 'user-123',
        email: 'user@example.com',
        'cognito:groups': ['fleet_readers'],
        exp: Math.floor(Date.now() / 1000) + 3600,
      };

      mockedJwt.verify.mockReturnValue(mockDecodedToken as any);
      (mockEvent as any).requestContext = {
        identity: { sourceIp: '192.168.1.100' }
      };

      const result = await handler(mockEvent, mockContext);

      expect(result.context?.ip_address).toBe('192.168.1.100');
    });

    it('should handle missing IP address with unknown placeholder', async () => {
      const mockDecodedToken = {
        sub: 'user-123',
        email: 'user@example.com',
        'cognito:groups': ['fleet_readers'],
        exp: Math.floor(Date.now() / 1000) + 3600,
      };

      mockedJwt.verify.mockReturnValue(mockDecodedToken as any);
      (mockEvent as any).requestContext = {
        identity: { sourceIp: null }
      };

      const result = await handler(mockEvent, mockContext);

      expect(result.context?.ip_address).toBe('unknown');
    });

    it('should handle missing email claim gracefully', async () => {
      const mockDecodedToken = {
        sub: 'user-123',
        'cognito:groups': ['fleet_readers'],
        exp: Math.floor(Date.now() / 1000) + 3600,
      };

      mockedJwt.verify.mockReturnValue(mockDecodedToken as any);

      const result = await handler(mockEvent, mockContext);

      expect(result.context?.email).toBe('');
    });

    it('should build complete user context with all fields', async () => {
      const mockDecodedToken = {
        sub: 'complete-user-id',
        email: 'complete@example.com',
        'cognito:groups': ['fleet_readers', 'fleet_managers'],
        exp: Math.floor(Date.now() / 1000) + 3600,
      };

      mockedJwt.verify.mockReturnValue(mockDecodedToken as any);
      (mockEvent as any).requestContext = {
        identity: { sourceIp: '10.0.0.5' }
      };

      const result = await handler(mockEvent, mockContext);

      expect(result.context).toEqual({
        user_id: 'complete-user-id',
        email: 'complete@example.com',
        permission_groups: JSON.stringify(['fleet_readers', 'fleet_managers']),
        ip_address: '10.0.0.5',
      });
    });
  });

  describe('IAM Policy Generation', () => {
    it('should generate Allow policy with correct structure for valid requests', async () => {
      const mockDecodedToken = {
        sub: 'user-123',
        email: 'user@example.com',
        'cognito:groups': ['fleet_readers'],
        exp: Math.floor(Date.now() / 1000) + 3600,
      };

      mockedJwt.verify.mockReturnValue(mockDecodedToken as any);

      const result = await handler(mockEvent, mockContext);

      expect(result).toMatchObject({
        principalId: 'user-123',
        policyDocument: {
          Version: '2012-10-17',
          Statement: [
            {
              Action: 'execute-api:Invoke',
              Effect: 'Allow',
            },
          ],
        },
      });
      expect((result.policyDocument.Statement[0] as any).Resource).toBe(mockEvent.methodArn);
    });

    it('should generate Deny policy for invalid requests', async () => {
      mockedJwt.verify.mockImplementation(() => {
        throw new Error('invalid token');
      });

      const result = await handler(mockEvent, mockContext);

      expect(result).toMatchObject({
        principalId: 'user',
        policyDocument: {
          Version: '2012-10-17',
          Statement: [
            {
              Action: 'execute-api:Invoke',
              Effect: 'Deny',
            },
          ],
        },
      });
      expect((result.policyDocument.Statement[0] as any).Resource).toBe(mockEvent.methodArn);
    });

    it('should include user context in Allow policy', async () => {
      const mockDecodedToken = {
        sub: 'user-with-context',
        email: 'context@example.com',
        'cognito:groups': ['position_updaters'],
        exp: Math.floor(Date.now() / 1000) + 3600,
      };

      mockedJwt.verify.mockReturnValue(mockDecodedToken as any);

      const result = await handler(mockEvent, mockContext);

      expect(result.context).toBeDefined();
      expect(result.context?.user_id).toBe('user-with-context');
      expect(result.context?.email).toBe('context@example.com');
    });

    it('should not include context in Deny policy', async () => {
      mockedJwt.verify.mockImplementation(() => {
        throw new Error('token verification failed');
      });

      const result = await handler(mockEvent, mockContext);

      expect(result.context).toBeUndefined();
    });

    it('should JSON-stringify permission_groups array in policy context', async () => {
      const mockDecodedToken = {
        sub: 'user-123',
        email: 'user@example.com',
        'cognito:groups': ['fleet_readers', 'fleet_managers'],
        exp: Math.floor(Date.now() / 1000) + 3600,
      };

      mockedJwt.verify.mockReturnValue(mockDecodedToken as any);

      const result = await handler(mockEvent, mockContext);

      expect(typeof result.context?.permission_groups).toBe('string');
      const parsedGroups = JSON.parse(result.context?.permission_groups as string);
      expect(Array.isArray(parsedGroups)).toBe(true);
      expect(parsedGroups).toEqual(['fleet_readers', 'fleet_managers']);
    });

    it('should use correct methodArn in policy resource', async () => {
      const customMethodArn = 'arn:aws:execute-api:eu-west-1:987654321098:xyz/test/GET/vehicles';
      mockEvent.methodArn = customMethodArn;

      const mockDecodedToken = {
        sub: 'user-123',
        email: 'user@example.com',
        'cognito:groups': ['fleet_readers'],
        exp: Math.floor(Date.now() / 1000) + 3600,
      };

      mockedJwt.verify.mockReturnValue(mockDecodedToken as any);

      const result = await handler(mockEvent, mockContext);

      expect((result.policyDocument.Statement[0] as any).Resource).toBe(customMethodArn);
    });
  });

  describe('Error Handling', () => {
    it('should return Deny policy when JWT verification throws error', async () => {
      mockedJwt.verify.mockImplementation(() => {
        throw new Error('Verification failed');
      });

      const result = await handler(mockEvent, mockContext);

      expect(result.policyDocument.Statement[0].Effect).toBe('Deny');
    });

    it('should log error details when authorization fails', async () => {
      const errorMessage = 'Token signature verification failed';
      mockedJwt.verify.mockImplementation(() => {
        throw new Error(errorMessage);
      });

      await handler(mockEvent, mockContext);

      expect(console.error).toHaveBeenCalledWith(
        'Authorization failed',
        expect.objectContaining({
          error: errorMessage,
          requestId: mockContext.awsRequestId,
        })
      );
    });

    it('should handle unexpected errors gracefully', async () => {
      mockedJwt.verify.mockImplementation(() => {
        throw new Error('Unexpected internal error');
      });

      const result = await handler(mockEvent, mockContext);

      expect(result.principalId).toBe('user');
      expect(result.policyDocument.Statement[0].Effect).toBe('Deny');
      expect(console.error).toHaveBeenCalled();
    });

    it('should return Deny policy for non-Error exceptions', async () => {
      mockedJwt.verify.mockImplementation(() => {
        throw 'String error';
      });

      const result = await handler(mockEvent, mockContext);

      expect(result.policyDocument.Statement[0].Effect).toBe('Deny');
      expect(console.error).toHaveBeenCalledWith(
        'Authorization failed',
        expect.objectContaining({
          error: 'String error',
        })
      );
    });

    it('should log successful authorization with user details', async () => {
      const mockDecodedToken = {
        sub: 'logging-user',
        email: 'log@example.com',
        'cognito:groups': ['fleet_readers'],
        exp: Math.floor(Date.now() / 1000) + 3600,
      };

      mockedJwt.verify.mockReturnValue(mockDecodedToken as any);

      await handler(mockEvent, mockContext);

      expect(console.log).toHaveBeenCalledWith(
        'Authorization successful',
        expect.objectContaining({
          userId: 'logging-user',
          groups: ['fleet_readers'],
        })
      );
    });

    it('should log invocation details at start', async () => {
      const mockDecodedToken = {
        sub: 'user-123',
        email: 'user@example.com',
        'cognito:groups': ['fleet_readers'],
        exp: Math.floor(Date.now() / 1000) + 3600,
      };

      mockedJwt.verify.mockReturnValue(mockDecodedToken as any);

      await handler(mockEvent, mockContext);

      expect(console.log).toHaveBeenCalledWith(
        'Authorizer invoked',
        expect.objectContaining({
          requestId: mockContext.awsRequestId,
          methodArn: mockEvent.methodArn,
        })
      );
    });

    it('should handle missing sub claim by denying access', async () => {
      const mockDecodedToken = {
        email: 'user@example.com',
        'cognito:groups': ['fleet_readers'],
        exp: Math.floor(Date.now() / 1000) + 3600,
      };

      mockedJwt.verify.mockReturnValue(mockDecodedToken as any);

      const result = await handler(mockEvent, mockContext);

      // Should deny if sub claim is missing since it's required for principalId
      expect(result.policyDocument.Statement[0].Effect).toBe('Deny');
    });
  });

  describe('Integration Scenarios', () => {
    it('should authorize fleet_readers for read operations', async () => {
      const mockDecodedToken = {
        sub: 'reader-user',
        email: 'reader@fleet.com',
        'cognito:groups': ['fleet_readers'],
        exp: Math.floor(Date.now() / 1000) + 3600,
      };

      mockedJwt.verify.mockReturnValue(mockDecodedToken as any);

      const result = await handler(mockEvent, mockContext);

      expect(result.policyDocument.Statement[0].Effect).toBe('Allow');
      const groups = JSON.parse(result.context?.permission_groups as string);
      expect(groups).toContain('fleet_readers');
    });

    it('should authorize position_updaters with appropriate permissions', async () => {
      const mockDecodedToken = {
        sub: 'updater-user',
        email: 'updater@fleet.com',
        'cognito:groups': ['fleet_readers', 'position_updaters'],
        exp: Math.floor(Date.now() / 1000) + 3600,
      };

      mockedJwt.verify.mockReturnValue(mockDecodedToken as any);

      const result = await handler(mockEvent, mockContext);

      expect(result.policyDocument.Statement[0].Effect).toBe('Allow');
      const groups = JSON.parse(result.context?.permission_groups as string);
      expect(groups).toContain('position_updaters');
      expect(groups).toContain('fleet_readers');
    });

    it('should authorize fleet_managers with all permissions', async () => {
      const mockDecodedToken = {
        sub: 'manager-user',
        email: 'manager@fleet.com',
        'cognito:groups': ['fleet_readers', 'position_updaters', 'fleet_managers'],
        exp: Math.floor(Date.now() / 1000) + 3600,
      };

      mockedJwt.verify.mockReturnValue(mockDecodedToken as any);

      const result = await handler(mockEvent, mockContext);

      expect(result.policyDocument.Statement[0].Effect).toBe('Allow');
      const groups = JSON.parse(result.context?.permission_groups as string);
      expect(groups).toHaveLength(3);
      expect(groups).toContain('fleet_managers');
    });
  });
});
