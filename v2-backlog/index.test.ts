/**
 * Unit tests for Authorization Lambda
 * 
 * Tests JWT validation, permission checking, and IAM policy generation
 * Requirements: 4.1, 4.2, 4.4, 4.5, NFR-08
 */

import { APIGatewayTokenAuthorizerEvent, Context } from 'aws-lambda';
import { CognitoIdentityProviderClient } from '@aws-sdk/client-cognito-identity-provider';
import jwt from 'jsonwebtoken';

// Import handler after setting up mocks
let handler: any;

// Mock AWS SDK
jest.mock('@aws-sdk/client-cognito-identity-provider');
jest.mock('jsonwebtoken');
jest.mock('jwks-rsa', () => {
  return jest.fn(() => ({
    getSigningKey: jest.fn((_kid, callback) => {
      callback(null, {
        getPublicKey: () => 'mock-public-key',
      });
    }),
  }));
});

const mockCognitoClient = CognitoIdentityProviderClient as jest.MockedClass<typeof CognitoIdentityProviderClient>;
const mockJwt = jwt as jest.Mocked<typeof jwt>;

describe('Authorization Lambda', () => {
  beforeAll(async () => {
    // Import handler after mocks are set up
    const module = await import('./index');
    handler = module.handler;
  });
  const mockContext: Context = {
    awsRequestId: 'test-request-123',
    functionName: 'authorizer',
    functionVersion: '1',
    invokedFunctionArn: 'arn:aws:lambda:ca-central-1:123456789012:function:authorizer',
    memoryLimitInMB: '256',
    logGroupName: '/aws/lambda/authorizer',
    logStreamName: '2024/01/01/[$LATEST]abc123',
    getRemainingTimeInMillis: () => 30000,
    done: jest.fn(),
    fail: jest.fn(),
    succeed: jest.fn(),
    callbackWaitsForEmptyEventLoop: true,
  };

  const mockEvent: APIGatewayTokenAuthorizerEvent = {
    type: 'TOKEN',
    methodArn: 'arn:aws:execute-api:ca-central-1:123456789012:abc123/dev/POST/chat',
    authorizationToken: 'Bearer mock-jwt-token',
  };

  const validJwtPayload = {
    sub: 'user-123',
    'cognito:username': 'testuser',
    email: 'testuser@example.com',
    'cognito:groups': ['fleet_readers'],
    iss: 'https://cognito-idp.ca-central-1.amazonaws.com/ca-central-1_TestPool',
    exp: Math.floor(Date.now() / 1000) + 3600, // 1 hour from now
    iat: Math.floor(Date.now() / 1000),
  };

  beforeEach(() => {
    jest.clearAllMocks();
    
    // Set environment variables
    process.env.USER_POOL_ID = 'ca-central-1_TestPool';
    process.env.AWS_REGION = 'ca-central-1';
    process.env.ENVIRONMENT = 'test';
    process.env.LOG_LEVEL = 'ERROR'; // Reduce noise in tests
  });

  describe('Valid JWT tokens', () => {
    beforeEach(() => {
      // Mock JWT decode
      mockJwt.decode.mockReturnValue({
        header: { kid: 'test-key-id', alg: 'RS256' },
        payload: validJwtPayload,
        signature: 'mock-signature',
      });

      // Mock JWT verify
      (mockJwt.verify as jest.Mock).mockReturnValue(validJwtPayload);

      // Mock Cognito AdminListGroupsForUserCommand
      mockCognitoClient.prototype.send = jest.fn().mockResolvedValue({
        Groups: [
          { GroupName: 'fleet_readers' },
          { GroupName: 'position_updaters' },
        ],
      });
    });

    test('should authorize valid JWT with permission groups', async () => {
      const result = await handler(mockEvent, mockContext);

      expect(result.principalId).toBe('user-123');
      expect(result.policyDocument.Statement[0].Effect).toBe('Allow');
      expect((result.policyDocument.Statement[0] as any).Action).toBe('execute-api:Invoke');
      expect(result.context?.userId).toBe('user-123');
      expect(result.context?.email).toBe('testuser@example.com');
      
      const permissionGroups = JSON.parse((result.context?.permissionGroups as string) || '[]');
      expect(permissionGroups).toContain('fleet_readers');
      expect(permissionGroups).toContain('position_updaters');
    });

    test('should extract user context correctly', async () => {
      const result = await handler(mockEvent, mockContext);

      expect(result.context).toBeDefined();
      expect(result.context?.userId).toBe('user-123');
      expect(result.context?.email).toBe('testuser@example.com');
      expect(result.context?.ipAddress).toBeDefined();
    });

    test('should handle user with no groups (empty permission array)', async () => {
      mockCognitoClient.prototype.send = jest.fn().mockResolvedValue({
        Groups: [],
      });

      const result = await handler(mockEvent, mockContext);

      expect(result.principalId).toBe('user-123');
      expect(result.policyDocument.Statement[0].Effect).toBe('Allow');
      
      const permissionGroups = JSON.parse((result.context?.permissionGroups as string) || '[]');
      expect(permissionGroups).toEqual([]);
    });

    test('should handle fleet_managers group', async () => {
      mockCognitoClient.prototype.send = jest.fn().mockResolvedValue({
        Groups: [
          { GroupName: 'fleet_managers' },
        ],
      });

      const result = await handler(mockEvent, mockContext);

      const permissionGroups = JSON.parse((result.context?.permissionGroups as string) || '[]');
      expect(permissionGroups).toContain('fleet_managers');
    });
  });

  describe('Invalid JWT tokens', () => {
    test('should reject missing authorization token', async () => {
      const eventWithoutToken = {
        ...mockEvent,
        authorizationToken: '',
      };

      await expect(handler(eventWithoutToken, mockContext)).rejects.toThrow('Unauthorized');
    });

    test('should reject malformed JWT', async () => {
      mockJwt.decode.mockReturnValue(null);

      await expect(handler(mockEvent, mockContext)).rejects.toThrow('Unauthorized');
    });

    test('should reject JWT with invalid signature', async () => {
      mockJwt.decode.mockReturnValue({
        header: { kid: 'test-key-id', alg: 'RS256' },
        payload: validJwtPayload,
        signature: 'mock-signature',
      });

      mockJwt.verify.mockImplementation(() => {
        throw new Error('Invalid signature');
      });

      await expect(handler(mockEvent, mockContext)).rejects.toThrow('Unauthorized');
    });

    test('should reject expired JWT', async () => {
      const expiredPayload = {
        ...validJwtPayload,
        exp: Math.floor(Date.now() / 1000) - 3600, // 1 hour ago
      };

      mockJwt.decode.mockReturnValue({
        header: { kid: 'test-key-id', alg: 'RS256' },
        payload: expiredPayload,
        signature: 'mock-signature',
      });

      mockJwt.verify.mockImplementation(() => {
        throw new Error('Token expired');
      });

      await expect(handler(mockEvent, mockContext)).rejects.toThrow('Unauthorized');
    });

    test('should reject JWT with missing kid', async () => {
      mockJwt.decode.mockReturnValue({
        header: { alg: 'RS256' }, // Missing kid
        payload: validJwtPayload,
        signature: 'mock-signature',
      });

      await expect(handler(mockEvent, mockContext)).rejects.toThrow();
    });

    test('should reject JWT when JWKS key fetch fails', async () => {
      mockJwt.decode.mockReturnValue({
        header: { kid: 'test-key-id', alg: 'RS256' },
        payload: validJwtPayload,
        signature: 'mock-signature',
      });

      // Temporarily override the jwks-rsa mock for this test
      const jwksRsa = require('jwks-rsa');
      jwksRsa.mockReturnValueOnce({
        getSigningKey: jest.fn((_kid, callback) => {
          callback(new Error('Failed to fetch key'), null);
        }),
      });

      await expect(handler(mockEvent, mockContext)).rejects.toThrow();
    });
  });

  describe('Token format handling', () => {
    beforeEach(() => {
      mockJwt.decode.mockReturnValue({
        header: { kid: 'test-key-id', alg: 'RS256' },
        payload: validJwtPayload,
        signature: 'mock-signature',
      });

      (mockJwt.verify as jest.Mock).mockReturnValue(validJwtPayload);

      mockCognitoClient.prototype.send = jest.fn().mockResolvedValue({
        Groups: [{ GroupName: 'fleet_readers' }],
      });
    });

    test('should handle "Bearer <token>" format', async () => {
      const eventWithBearer = {
        ...mockEvent,
        authorizationToken: 'Bearer mock-jwt-token',
      };

      const result = await handler(eventWithBearer, mockContext);
      expect(result.principalId).toBe('user-123');
    });

    test('should handle token without "Bearer" prefix', async () => {
      const eventWithoutBearer = {
        ...mockEvent,
        authorizationToken: 'mock-jwt-token',
      };

      const result = await handler(eventWithoutBearer, mockContext);
      expect(result.principalId).toBe('user-123');
    });

    test('should handle "bearer" (lowercase) prefix', async () => {
      const eventWithLowercaseBearer = {
        ...mockEvent,
        authorizationToken: 'bearer mock-jwt-token',
      };

      const result = await handler(eventWithLowercaseBearer, mockContext);
      expect(result.principalId).toBe('user-123');
    });
  });

  describe('Cognito group fetching', () => {
    beforeEach(() => {
      mockJwt.decode.mockReturnValue({
        header: { kid: 'test-key-id', alg: 'RS256' },
        payload: validJwtPayload,
        signature: 'mock-signature',
      });

      (mockJwt.verify as jest.Mock).mockReturnValue(validJwtPayload);
    });

    test('should handle Cognito API errors gracefully', async () => {
      mockCognitoClient.prototype.send = jest.fn().mockRejectedValue(
        new Error('Cognito API error')
      );

      // Should still authorize but with empty groups
      const result = await handler(mockEvent, mockContext);
      expect(result.principalId).toBe('user-123');
      
      const permissionGroups = JSON.parse((result.context?.permissionGroups as string) || '[]');
      expect(permissionGroups).toEqual([]);
    });

    test('should filter out null/undefined group names', async () => {
      mockCognitoClient.prototype.send = jest.fn().mockResolvedValue({
        Groups: [
          { GroupName: 'fleet_readers' },
          { GroupName: null },
          { GroupName: undefined },
          { GroupName: 'position_updaters' },
        ],
      });

      const result = await handler(mockEvent, mockContext);
      
      const permissionGroups = JSON.parse((result.context?.permissionGroups as string) || '[]');
      expect(permissionGroups).toEqual(['fleet_readers', 'position_updaters']);
    });
  });

  describe('IAM policy generation', () => {
    beforeEach(() => {
      mockJwt.decode.mockReturnValue({
        header: { kid: 'test-key-id', alg: 'RS256' },
        payload: validJwtPayload,
        signature: 'mock-signature',
      });

      (mockJwt.verify as jest.Mock).mockReturnValue(validJwtPayload);

      mockCognitoClient.prototype.send = jest.fn().mockResolvedValue({
        Groups: [{ GroupName: 'fleet_readers' }],
      });
    });

    test('should generate valid IAM policy document', async () => {
      const result = await handler(mockEvent, mockContext);

      expect(result.policyDocument).toBeDefined();
      expect(result.policyDocument.Version).toBe('2012-10-17');
      expect(result.policyDocument.Statement).toHaveLength(1);
      expect(result.policyDocument.Statement[0]).toEqual({
        Action: 'execute-api:Invoke',
        Effect: 'Allow',
        Resource: mockEvent.methodArn,
      });
    });

    test('should include resource ARN in policy', async () => {
      const result = await handler(mockEvent, mockContext);

      expect((result.policyDocument.Statement[0] as any).Resource).toBe(mockEvent.methodArn);
    });

    test('should set principalId to user sub (ID)', async () => {
      const result = await handler(mockEvent, mockContext);

      expect(result.principalId).toBe('user-123');
    });
  });

  describe('Requirements validation', () => {
    beforeEach(() => {
      mockJwt.decode.mockReturnValue({
        header: { kid: 'test-key-id', alg: 'RS256' },
        payload: validJwtPayload,
        signature: 'mock-signature',
      });

      (mockJwt.verify as jest.Mock).mockReturnValue(validJwtPayload);

      mockCognitoClient.prototype.send = jest.fn().mockResolvedValue({
        Groups: [{ GroupName: 'position_updaters' }],
      });
    });

    test('Requirement 4.1: Extract user identity from JWT', async () => {
      const result = await handler(mockEvent, mockContext);

      expect(result.principalId).toBe('user-123');
      expect(result.context?.userId).toBe('user-123');
      expect(result.context?.email).toBe('testuser@example.com');
    });

    test('Requirement 4.2: Check permission groups', async () => {
      const result = await handler(mockEvent, mockContext);

      const permissionGroups = JSON.parse((result.context?.permissionGroups as string) || '[]');
      expect(permissionGroups).toContain('position_updaters');
    });

    test('Requirement 4.4: Identify position_updaters group', async () => {
      const result = await handler(mockEvent, mockContext);

      const permissionGroups = JSON.parse((result.context?.permissionGroups as string) || '[]');
      expect(permissionGroups).toContain('position_updaters');
    });

    test('Requirement 4.5: Identify fleet_managers group', async () => {
      mockCognitoClient.prototype.send = jest.fn().mockResolvedValue({
        Groups: [
          { GroupName: 'fleet_managers' },
        ],
      });

      const result = await handler(mockEvent, mockContext);

      const permissionGroups = JSON.parse((result.context?.permissionGroups as string) || '[]');
      expect(permissionGroups).toContain('fleet_managers');
    });

    test('NFR-08: Secure JWT validation with signature verification', async () => {
      // Verify that JWT signature is validated
      await handler(mockEvent, mockContext);

      expect(mockJwt.verify).toHaveBeenCalledWith(
        'mock-jwt-token',
        'mock-public-key',
        expect.objectContaining({
          algorithms: ['RS256'],
          issuer: expect.stringContaining('cognito-idp'),
        })
      );
    });
  });
});
