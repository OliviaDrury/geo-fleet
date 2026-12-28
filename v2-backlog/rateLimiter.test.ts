/**
 * Rate Limiter Unit Tests
 * 
 * Tests rate limiting logic against Requirements 10
 */

import {
  checkRateLimit,
  incrementRateLimit,
  getRateLimitWarning,
  RATE_LIMITS,
} from './rateLimiter';
import {
  DynamoDBDocumentClient,
  GetCommand,
  UpdateCommand,
} from '@aws-sdk/lib-dynamodb';

// Mock AWS SDK
jest.mock('@aws-sdk/client-dynamodb');
jest.mock('@aws-sdk/lib-dynamodb');

describe('Rate Limiter', () => {
  let mockSend: jest.Mock;

  beforeEach(() => {
    jest.clearAllMocks();
    
    // Mock DynamoDB send method
    mockSend = jest.fn();
    (DynamoDBDocumentClient.from as jest.Mock) = jest.fn().mockReturnValue({
      send: mockSend,
    });

    // Set environment variables
    process.env.RATE_LIMITS_TABLE = 'test-rate-limits-table';
    process.env.REGION = 'ca-central-1';
    process.env.LOG_LEVEL = 'ERROR'; // Suppress logs during tests
  });

  describe('checkRateLimit', () => {
    it('should allow request when no limits exceeded', async () => {
      // Mock DynamoDB response with no usage
      mockSend.mockResolvedValueOnce({
        Item: null, // No existing record
      });

      const result = await checkRateLimit('user123', false, 'req-1');

      expect(result.allowed).toBe(true);
      expect(result.currentUsage).toBeDefined();
    });

    it('should block request when requests per minute limit exceeded', async () => {
      const now = new Date();
      const nextMinute = new Date(now);
      nextMinute.setSeconds(0, 0);
      nextMinute.setMinutes(nextMinute.getMinutes() + 1);

      mockSend.mockResolvedValueOnce({
        Item: {
          PK: 'USER#user123',
          SK: 'RATE_LIMIT#2024-12-26',
          requests_per_minute: 60, // At limit
          requests_per_minute_reset: nextMinute.toISOString(),
          api_calls_today: 0,
          position_updates_per_minute: 0,
          position_updates_in_10_min: [],
          daily_reset: new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString(),
          ttl: Math.floor(now.getTime() / 1000) + 2 * 24 * 60 * 60,
        },
      });

      const result = await checkRateLimit('user123', false, 'req-1');

      expect(result.allowed).toBe(false);
      expect(result.limitType).toBe('requests_per_minute');
      expect(result.message).toContain('catch up');
    });

    it('should allow request when requests per minute limit reset time passed', async () => {
      const now = new Date();
      const pastMinute = new Date(now);
      pastMinute.setMinutes(pastMinute.getMinutes() - 1);

      mockSend.mockResolvedValueOnce({
        Item: {
          PK: 'USER#user123',
          SK: 'RATE_LIMIT#2024-12-26',
          requests_per_minute: 60, // At limit but expired
          requests_per_minute_reset: pastMinute.toISOString(),
          api_calls_today: 0,
          position_updates_per_minute: 0,
          position_updates_in_10_min: [],
          daily_reset: new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString(),
          ttl: Math.floor(now.getTime() / 1000) + 2 * 24 * 60 * 60,
        },
      });

      const result = await checkRateLimit('user123', false, 'req-1');

      expect(result.allowed).toBe(true);
    });

    it('should block request when API calls per day limit exceeded', async () => {
      const now = new Date();
      const nextMinute = new Date(now);
      nextMinute.setMinutes(nextMinute.getMinutes() + 1);

      mockSend.mockResolvedValueOnce({
        Item: {
          PK: 'USER#user123',
          SK: 'RATE_LIMIT#2024-12-26',
          requests_per_minute: 0,
          requests_per_minute_reset: nextMinute.toISOString(),
          api_calls_today: 200, // At daily limit
          position_updates_per_minute: 0,
          position_updates_in_10_min: [],
          daily_reset: new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString(),
          ttl: Math.floor(now.getTime() / 1000) + 2 * 24 * 60 * 60,
        },
      });

      const result = await checkRateLimit('user123', false, 'req-1');

      expect(result.allowed).toBe(false);
      expect(result.limitType).toBe('api_calls_per_day');
      expect(result.message).toContain('daily limit');
      expect(result.message).toContain('olivia-dru@example.com');
    });

    it('should block position update when position updates per minute limit exceeded', async () => {
      const now = new Date();
      const nextMinute = new Date(now);
      nextMinute.setMinutes(nextMinute.getMinutes() + 1);

      mockSend.mockResolvedValueOnce({
        Item: {
          PK: 'USER#user123',
          SK: 'RATE_LIMIT#2024-12-26',
          requests_per_minute: 0,
          requests_per_minute_reset: nextMinute.toISOString(),
          api_calls_today: 0,
          position_updates_per_minute: 10, // At limit
          position_updates_in_10_min: [],
          daily_reset: new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString(),
          ttl: Math.floor(now.getTime() / 1000) + 2 * 24 * 60 * 60,
        },
      });

      const result = await checkRateLimit('user123', true, 'req-1');

      expect(result.allowed).toBe(false);
      expect(result.limitType).toBe('position_updates_per_minute');
      expect(result.message).toContain('position update rate limit');
      expect(result.message).toContain('10 per minute');
    });

    it('should allow position update when not a position update request', async () => {
      const now = new Date();
      const nextMinute = new Date(now);
      nextMinute.setMinutes(nextMinute.getMinutes() + 1);

      mockSend.mockResolvedValueOnce({
        Item: {
          PK: 'USER#user123',
          SK: 'RATE_LIMIT#2024-12-26',
          requests_per_minute: 0,
          requests_per_minute_reset: nextMinute.toISOString(),
          api_calls_today: 0,
          position_updates_per_minute: 10, // At limit but not checking
          position_updates_in_10_min: [],
          daily_reset: new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString(),
          ttl: Math.floor(now.getTime() / 1000) + 2 * 24 * 60 * 60,
        },
      });

      const result = await checkRateLimit('user123', false, 'req-1');

      expect(result.allowed).toBe(true);
    });

    it('should fail open on DynamoDB error', async () => {
      mockSend.mockRejectedValueOnce(new Error('DynamoDB error'));

      const result = await checkRateLimit('user123', false, 'req-1');

      expect(result.allowed).toBe(true);
    });
  });

  describe('incrementRateLimit', () => {
    beforeEach(() => {
      // Mock GetCommand response for incrementRateLimit
      mockSend.mockImplementation((command) => {
        if (command instanceof GetCommand) {
          const now = new Date();
          return Promise.resolve({
            Item: {
              PK: 'USER#user123',
              SK: 'RATE_LIMIT#2024-12-26',
              requests_per_minute: 0,
              requests_per_minute_reset: new Date(now.getTime() + 60000).toISOString(),
              api_calls_today: 0,
              position_updates_per_minute: 0,
              position_updates_in_10_min: [],
              daily_reset: new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString(),
              ttl: Math.floor(now.getTime() / 1000) + 2 * 24 * 60 * 60,
            },
          });
        }
        if (command instanceof UpdateCommand) {
          return Promise.resolve({});
        }
        return Promise.resolve({});
      });
    });

    it('should increment request counter', async () => {
      await incrementRateLimit('user123', 0, false, 'req-1');

      // Verify UpdateCommand was called
      const updateCalls = mockSend.mock.calls.filter(
        call => call[0] instanceof UpdateCommand
      );
      expect(updateCalls.length).toBe(1);

      const updateCommand = updateCalls[0][0] as UpdateCommand;
      expect(updateCommand.input.Key).toEqual({
        PK: 'USER#user123',
        SK: expect.stringContaining('RATE_LIMIT#'),
      });
      expect(updateCommand.input.UpdateExpression).toContain('requests_per_minute');
    });

    it('should increment API call counter', async () => {
      await incrementRateLimit('user123', 3, false, 'req-1');

      const updateCalls = mockSend.mock.calls.filter(
        call => call[0] instanceof UpdateCommand
      );
      expect(updateCalls.length).toBe(1);

      const updateCommand = updateCalls[0][0] as UpdateCommand;
      expect(updateCommand.input.UpdateExpression).toContain('api_calls_today');
      expect(updateCommand.input.ExpressionAttributeValues).toHaveProperty(':apiCallInc', 3);
    });

    it('should increment position update counter and track timestamps', async () => {
      await incrementRateLimit('user123', 1, true, 'req-1');

      const updateCalls = mockSend.mock.calls.filter(
        call => call[0] instanceof UpdateCommand
      );
      expect(updateCalls.length).toBe(1);

      const updateCommand = updateCalls[0][0] as UpdateCommand;
      expect(updateCommand.input.UpdateExpression).toContain('position_updates_per_minute');
      expect(updateCommand.input.UpdateExpression).toContain('position_updates_in_10_min');
    });

    it('should detect bulk position update pattern', async () => {
      // Mock existing timestamps showing 4 previous updates
      const now = new Date();
      const timestamps = [
        now.getTime() - 9 * 60 * 1000, // 9 minutes ago
        now.getTime() - 8 * 60 * 1000,
        now.getTime() - 7 * 60 * 1000,
        now.getTime() - 6 * 60 * 1000,
      ];

      mockSend.mockImplementation((command) => {
        if (command instanceof GetCommand) {
          return Promise.resolve({
            Item: {
              PK: 'USER#user123',
              SK: 'RATE_LIMIT#2024-12-26',
              requests_per_minute: 0,
              requests_per_minute_reset: new Date(now.getTime() + 60000).toISOString(),
              api_calls_today: 0,
              position_updates_per_minute: 4,
              position_updates_in_10_min: timestamps,
              daily_reset: new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString(),
              ttl: Math.floor(now.getTime() / 1000) + 2 * 24 * 60 * 60,
            },
          });
        }
        return Promise.resolve({});
      });

      const consoleWarnSpy = jest.spyOn(console, 'warn').mockImplementation();

      // This 5th update should trigger bulk detection
      await incrementRateLimit('user123', 1, true, 'req-1');

      expect(consoleWarnSpy).toHaveBeenCalledWith(
        expect.stringContaining('Potential bulk position update operation'),
        expect.objectContaining({
          userId: 'user123',
          updateCount: 5,
        })
      );

      consoleWarnSpy.mockRestore();
    });

    it('should not throw on DynamoDB error', async () => {
      mockSend.mockRejectedValue(new Error('DynamoDB error'));

      await expect(
        incrementRateLimit('user123', 0, false, 'req-1')
      ).resolves.not.toThrow();
    });
  });

  describe('getRateLimitWarning', () => {
    it('should return warning at 75% of daily limit', () => {
      const warning = getRateLimitWarning({
        requestsThisMinute: 10,
        apiCallsToday: 150, // 75% of 200
        positionUpdatesThisMinute: 2,
      });

      expect(warning).toContain('150');
      expect(warning).toContain('200');
      expect(warning).toContain('50');
    });

    it('should return warning between 75% and 100% of daily limit', () => {
      const warning = getRateLimitWarning({
        requestsThisMinute: 10,
        apiCallsToday: 190, // 95% of 200
        positionUpdatesThisMinute: 2,
      });

      expect(warning).toContain('190');
      expect(warning).toContain('200');
      expect(warning).toContain('10');
    });

    it('should return null when below 75% threshold', () => {
      const warning = getRateLimitWarning({
        requestsThisMinute: 10,
        apiCallsToday: 100, // 50% of 200
        positionUpdatesThisMinute: 2,
      });

      expect(warning).toBeNull();
    });

    it('should return null when at or above 100% limit', () => {
      const warning = getRateLimitWarning({
        requestsThisMinute: 10,
        apiCallsToday: 200, // 100% of 200
        positionUpdatesThisMinute: 2,
      });

      expect(warning).toBeNull();
    });

    it('should return null when no usage provided', () => {
      const warning = getRateLimitWarning(undefined);
      expect(warning).toBeNull();
    });

    it('should return null when apiCallsToday not provided', () => {
      const warning = getRateLimitWarning({
        requestsThisMinute: 10,
        positionUpdatesThisMinute: 2,
      });
      expect(warning).toBeNull();
    });
  });

  describe('Rate limit constants', () => {
    it('should have correct rate limit values from requirements', () => {
      expect(RATE_LIMITS.REQUESTS_PER_MINUTE).toBe(60);
      expect(RATE_LIMITS.API_CALLS_PER_DAY).toBe(200);
      expect(RATE_LIMITS.API_CALLS_WARNING_THRESHOLD).toBe(150);
      expect(RATE_LIMITS.API_CALLS_ALERT_THRESHOLD).toBe(180);
      expect(RATE_LIMITS.POSITION_UPDATES_PER_MINUTE).toBe(10);
      expect(RATE_LIMITS.POSITION_UPDATES_BULK_THRESHOLD).toBe(5);
      expect(RATE_LIMITS.POSITION_UPDATES_BULK_WINDOW).toBe(10 * 60 * 1000);
    });
  });
});
