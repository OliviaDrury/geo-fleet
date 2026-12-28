/**
 * Unit tests for validation module
 * 
 * Requirements: 6.3, 14, NFR-14
 */

import {
  validateLatitude,
  validateLongitude,
  validateCoordinates,
  validateTimestamp,
  validateVehicleCode,
  validateVehicleClasses,
  validateTimeWindow,
  validateDistance,
  validateSourceCode,
  validateBoundingBox,
  sanitizeString,
} from './validation';

describe('validateLatitude', () => {
  it('should accept valid latitude at equator', () => {
    const result = validateLatitude(0);
    expect(result.valid).toBe(true);
    expect(result.latitude).toBe(0);
  });

  it('should accept valid latitude at north pole', () => {
    const result = validateLatitude(90);
    expect(result.valid).toBe(true);
    expect(result.latitude).toBe(90);
  });

  it('should accept valid latitude at south pole', () => {
    const result = validateLatitude(-90);
    expect(result.valid).toBe(true);
    expect(result.latitude).toBe(-90);
  });

  it('should accept valid latitude with decimals', () => {
    const result = validateLatitude(45.5);
    expect(result.valid).toBe(true);
    expect(result.latitude).toBe(45.5);
  });

  it('should round latitude to 6 decimal places', () => {
    const result = validateLatitude(45.1234567890);
    expect(result.valid).toBe(true);
    expect(result.latitude).toBe(45.123457);
  });

  it('should reject latitude above 90', () => {
    const result = validateLatitude(90.1);
    expect(result.valid).toBe(false);
    expect(result.error).toContain('between -90 and 90');
  });

  it('should reject latitude below -90', () => {
    const result = validateLatitude(-90.1);
    expect(result.valid).toBe(false);
    expect(result.error).toContain('between -90 and 90');
  });

  it('should reject non-number latitude', () => {
    const result = validateLatitude('45' as any);
    expect(result.valid).toBe(false);
    expect(result.error).toContain('must be a number');
  });

  it('should reject NaN latitude', () => {
    const result = validateLatitude(NaN);
    expect(result.valid).toBe(false);
    expect(result.error).toContain('must be a number');
  });
});

describe('validateLongitude', () => {
  it('should accept valid longitude at prime meridian', () => {
    const result = validateLongitude(0);
    expect(result.valid).toBe(true);
    expect(result.longitude).toBe(0);
  });

  it('should accept valid longitude at dateline east', () => {
    const result = validateLongitude(180);
    expect(result.valid).toBe(true);
    expect(result.longitude).toBe(180);
  });

  it('should accept valid longitude at dateline west', () => {
    const result = validateLongitude(-180);
    expect(result.valid).toBe(true);
    expect(result.longitude).toBe(-180);
  });

  it('should accept valid longitude with decimals', () => {
    const result = validateLongitude(9.2);
    expect(result.valid).toBe(true);
    expect(result.longitude).toBe(9.2);
  });

  it('should round longitude to 6 decimal places', () => {
    const result = validateLongitude(9.1234567890);
    expect(result.valid).toBe(true);
    expect(result.longitude).toBe(9.123457);
  });

  it('should reject longitude above 180', () => {
    const result = validateLongitude(180.1);
    expect(result.valid).toBe(false);
    expect(result.error).toContain('between -180 and 180');
  });

  it('should reject longitude below -180', () => {
    const result = validateLongitude(-180.1);
    expect(result.valid).toBe(false);
    expect(result.error).toContain('between -180 and 180');
  });

  it('should reject non-number longitude', () => {
    const result = validateLongitude('9.2' as any);
    expect(result.valid).toBe(false);
    expect(result.error).toContain('must be a number');
  });
});

describe('validateCoordinates', () => {
  it('should accept valid coordinates', () => {
    const result = validateCoordinates(45.5, 9.2);
    expect(result.valid).toBe(true);
    expect(result.latitude).toBe(45.5);
    expect(result.longitude).toBe(9.2);
  });

  it('should reject invalid latitude', () => {
    const result = validateCoordinates(91, 9.2);
    expect(result.valid).toBe(false);
    expect(result.field).toBe('latitude');
  });

  it('should reject invalid longitude', () => {
    const result = validateCoordinates(45.5, 181);
    expect(result.valid).toBe(false);
    expect(result.field).toBe('longitude');
  });

  it('should round both coordinates', () => {
    const result = validateCoordinates(45.1234567, 9.9876543);
    expect(result.valid).toBe(true);
    expect(result.latitude).toBe(45.123457);
    expect(result.longitude).toBe(9.987654);
  });
});

describe('validateTimestamp', () => {
  it('should accept current timestamp', () => {
    const now = new Date();
    const result = validateTimestamp(now);
    expect(result.valid).toBe(true);
    expect(result.timestamp).toEqual(now);
  });

  it('should accept ISO 8601 string with Z', () => {
    // Use a recent date (1 hour ago)
    const date = new Date(Date.now() - 60 * 60 * 1000);
    const isoString = date.toISOString().split('.')[0] + 'Z'; // Remove milliseconds
    const result = validateTimestamp(isoString);
    expect(result.valid).toBe(true);
  });

  it('should accept ISO 8601 string with milliseconds', () => {
    // Use a recent date (1 hour ago)
    const date = new Date(Date.now() - 60 * 60 * 1000);
    const isoString = date.toISOString(); // Includes milliseconds
    const result = validateTimestamp(isoString);
    expect(result.valid).toBe(true);
  });

  it('should accept ISO 8601 string with timezone offset', () => {
    // Use a recent date (1 hour ago) with timezone offset
    const date = new Date(Date.now() - 60 * 60 * 1000);
    const isoString = date.toISOString().replace('Z', '+00:00');
    const result = validateTimestamp(isoString);
    expect(result.valid).toBe(true);
  });

  it('should accept timestamp from 1 hour ago', () => {
    const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);
    const result = validateTimestamp(oneHourAgo);
    expect(result.valid).toBe(true);
  });

  it('should accept timestamp from 6 days ago', () => {
    const sixDaysAgo = new Date(Date.now() - 6 * 24 * 60 * 60 * 1000);
    const result = validateTimestamp(sixDaysAgo);
    expect(result.valid).toBe(true);
  });

  it('should reject timestamp in the future', () => {
    const future = new Date(Date.now() + 60 * 60 * 1000);
    const result = validateTimestamp(future);
    expect(result.valid).toBe(false);
    expect(result.error).toContain('cannot be in the future');
  });

  it('should reject timestamp more than 7 days old', () => {
    const eightDaysAgo = new Date(Date.now() - 8 * 24 * 60 * 60 * 1000);
    const result = validateTimestamp(eightDaysAgo);
    expect(result.valid).toBe(false);
    expect(result.error).toContain('more than 7 days old');
  });

  it('should reject timestamp before 2000', () => {
    const result = validateTimestamp('1999-12-31T23:59:59Z');
    expect(result.valid).toBe(false);
    expect(result.error).toContain('after 2000-01-01');
  });

  it('should reject non-ISO 8601 format', () => {
    const result = validateTimestamp('2024-12-26 10:30:00');
    expect(result.valid).toBe(false);
    expect(result.error).toContain('ISO 8601 format');
  });

  it('should reject invalid date string', () => {
    const result = validateTimestamp('not a date');
    expect(result.valid).toBe(false);
    expect(result.error).toContain('ISO 8601 format');
  });

  it('should reject non-string non-date input', () => {
    const result = validateTimestamp(12345 as any);
    expect(result.valid).toBe(false);
    expect(result.error).toContain('must be a string or Date object');
  });
});

describe('validateVehicleCode', () => {
  it('should accept simple vehicle code', () => {
    const result = validateVehicleCode('APS.12345');
    expect(result.valid).toBe(true);
  });

  it('should accept vehicle code with dash', () => {
    const result = validateVehicleCode('vehicle-a');
    expect(result.valid).toBe(true);
  });

  it('should accept vehicle code with underscore', () => {
    const result = validateVehicleCode('vehicle_a');
    expect(result.valid).toBe(true);
  });

  it('should accept vehicle code with space', () => {
    const result = validateVehicleCode('vehicle a');
    expect(result.valid).toBe(true);
  });

  it('should accept alphanumeric vehicle code', () => {
    const result = validateVehicleCode('ABC123XYZ789');
    expect(result.valid).toBe(true);
  });

  it('should trim whitespace', () => {
    const result = validateVehicleCode('  APS.12345  ');
    expect(result.valid).toBe(true);
  });

  it('should reject empty string', () => {
    const result = validateVehicleCode('');
    expect(result.valid).toBe(false);
    expect(result.error).toContain('cannot be empty');
  });

  it('should reject whitespace-only string', () => {
    const result = validateVehicleCode('   ');
    expect(result.valid).toBe(false);
    expect(result.error).toContain('cannot be empty');
  });

  it('should reject vehicle code longer than 100 characters', () => {
    const longCode = 'A'.repeat(101);
    const result = validateVehicleCode(longCode);
    expect(result.valid).toBe(false);
    expect(result.error).toContain('too long');
  });

  it('should reject vehicle code with special characters', () => {
    const result = validateVehicleCode('APS.12345;DROP TABLE');
    expect(result.valid).toBe(false);
    expect(result.error).toContain('invalid characters');
  });

  it('should reject vehicle code with control characters', () => {
    const result = validateVehicleCode('APS\x00123');
    expect(result.valid).toBe(false);
    expect(result.error).toContain('control characters');
  });

  it('should reject non-string input', () => {
    const result = validateVehicleCode(12345 as any);
    expect(result.valid).toBe(false);
    expect(result.error).toContain('must be a string');
  });
});

describe('validateVehicleClasses', () => {
  it('should accept single vehicle class', () => {
    const result = validateVehicleClasses(['APS']);
    expect(result.valid).toBe(true);
  });

  it('should accept multiple vehicle classes', () => {
    const result = validateVehicleClasses(['APS', 'AV', 'AB']);
    expect(result.valid).toBe(true);
  });

  it('should reject empty array', () => {
    const result = validateVehicleClasses([]);
    expect(result.valid).toBe(false);
    expect(result.error).toContain('cannot be empty');
  });

  it('should reject non-array input', () => {
    const result = validateVehicleClasses('APS' as any);
    expect(result.valid).toBe(false);
    expect(result.error).toContain('must be an array');
  });

  it('should reject array with non-string element', () => {
    const result = validateVehicleClasses(['APS', 123 as any]);
    expect(result.valid).toBe(false);
    expect(result.error).toContain('must be a string');
  });

  it('should reject array with empty string', () => {
    const result = validateVehicleClasses(['APS', '']);
    expect(result.valid).toBe(false);
    expect(result.error).toContain('cannot be empty');
  });

  it('should reject array with too many elements', () => {
    const manyClasses = Array(51).fill('APS');
    const result = validateVehicleClasses(manyClasses);
    expect(result.valid).toBe(false);
    expect(result.error).toContain('Too many vehicle classes');
  });

  it('should reject array with element too long', () => {
    const longClass = 'A'.repeat(51);
    const result = validateVehicleClasses([longClass]);
    expect(result.valid).toBe(false);
    expect(result.error).toContain('too long');
  });

  it('should reject array with invalid characters', () => {
    const result = validateVehicleClasses(['APS', 'AV;DROP']);
    expect(result.valid).toBe(false);
    expect(result.error).toContain('invalid characters');
  });
});

describe('validateTimeWindow', () => {
  it('should accept zero time window', () => {
    const result = validateTimeWindow(0);
    expect(result.valid).toBe(true);
  });

  it('should accept 1 hour time window', () => {
    const result = validateTimeWindow(3600);
    expect(result.valid).toBe(true);
  });

  it('should accept 24 hour time window', () => {
    const result = validateTimeWindow(86400);
    expect(result.valid).toBe(true);
  });

  it('should accept 30 day time window', () => {
    const result = validateTimeWindow(30 * 24 * 60 * 60);
    expect(result.valid).toBe(true);
  });

  it('should reject negative time window', () => {
    const result = validateTimeWindow(-1);
    expect(result.valid).toBe(false);
    expect(result.error).toContain('cannot be negative');
  });

  it('should reject time window longer than 30 days', () => {
    const result = validateTimeWindow(31 * 24 * 60 * 60);
    expect(result.valid).toBe(false);
    expect(result.error).toContain('too large');
  });

  it('should reject non-number input', () => {
    const result = validateTimeWindow('3600' as any);
    expect(result.valid).toBe(false);
    expect(result.error).toContain('must be a number');
  });

  it('should reject NaN input', () => {
    const result = validateTimeWindow(NaN);
    expect(result.valid).toBe(false);
    expect(result.error).toContain('must be a number');
  });
});

describe('validateDistance', () => {
  it('should accept 1 meter distance', () => {
    const result = validateDistance(1);
    expect(result.valid).toBe(true);
  });

  it('should accept 5km distance', () => {
    const result = validateDistance(5000);
    expect(result.valid).toBe(true);
  });

  it('should accept 1000km distance', () => {
    const result = validateDistance(1000000);
    expect(result.valid).toBe(true);
  });

  it('should reject zero distance', () => {
    const result = validateDistance(0);
    expect(result.valid).toBe(false);
    expect(result.error).toContain('must be positive');
  });

  it('should reject negative distance', () => {
    const result = validateDistance(-100);
    expect(result.valid).toBe(false);
    expect(result.error).toContain('must be positive');
  });

  it('should reject distance over 1000km', () => {
    const result = validateDistance(1000001);
    expect(result.valid).toBe(false);
    expect(result.error).toContain('too large');
  });

  it('should reject non-number input', () => {
    const result = validateDistance('5000' as any);
    expect(result.valid).toBe(false);
    expect(result.error).toContain('must be a number');
  });
});

describe('validateSourceCode', () => {
  it('should accept valid source code', () => {
    const result = validateSourceCode('GPS-TRACKER-01');
    expect(result.valid).toBe(true);
  });

  it('should accept alphanumeric source code', () => {
    const result = validateSourceCode('source123');
    expect(result.valid).toBe(true);
  });

  it('should trim whitespace', () => {
    const result = validateSourceCode('  source123  ');
    expect(result.valid).toBe(true);
  });

  it('should reject empty string', () => {
    const result = validateSourceCode('');
    expect(result.valid).toBe(false);
    expect(result.error).toContain('cannot be empty');
  });

  it('should reject source code longer than 50 characters', () => {
    const longCode = 'A'.repeat(51);
    const result = validateSourceCode(longCode);
    expect(result.valid).toBe(false);
    expect(result.error).toContain('too long');
  });

  it('should reject source code with special characters', () => {
    const result = validateSourceCode('source;DROP');
    expect(result.valid).toBe(false);
    expect(result.error).toContain('invalid characters');
  });

  it('should reject non-string input', () => {
    const result = validateSourceCode(123 as any);
    expect(result.valid).toBe(false);
    expect(result.error).toContain('must be a string');
  });
});

describe('validateBoundingBox', () => {
  it('should accept valid bounding box', () => {
    const result = validateBoundingBox(46, 9, 45, 10);
    expect(result.valid).toBe(true);
  });

  it('should reject invalid top-left latitude', () => {
    const result = validateBoundingBox(91, 9, 45, 10);
    expect(result.valid).toBe(false);
    expect(result.field).toBe('top_left_lat');
  });

  it('should reject invalid top-left longitude', () => {
    const result = validateBoundingBox(46, 181, 45, 10);
    expect(result.valid).toBe(false);
    expect(result.field).toBe('top_left_lon');
  });

  it('should reject invalid bottom-right latitude', () => {
    const result = validateBoundingBox(46, 9, -91, 10);
    expect(result.valid).toBe(false);
    expect(result.field).toBe('bottom_right_lat');
  });

  it('should reject invalid bottom-right longitude', () => {
    const result = validateBoundingBox(46, 9, 45, 181);
    expect(result.valid).toBe(false);
    expect(result.field).toBe('bottom_right_lon');
  });

  it('should reject top latitude below bottom latitude', () => {
    const result = validateBoundingBox(45, 9, 46, 10);
    expect(result.valid).toBe(false);
    expect(result.error).toContain('must be greater than');
  });

  it('should reject left longitude right of right longitude', () => {
    const result = validateBoundingBox(46, 10, 45, 9);
    expect(result.valid).toBe(false);
    expect(result.error).toContain('must be less than');
  });

  it('should reject equal latitudes', () => {
    const result = validateBoundingBox(45, 9, 45, 10);
    expect(result.valid).toBe(false);
    expect(result.error).toContain('must be greater than');
  });
});

describe('sanitizeString', () => {
  it('should return unchanged valid string', () => {
    const result = sanitizeString('APS.12345');
    expect(result).toBe('APS.12345');
  });

  it('should trim whitespace', () => {
    const result = sanitizeString('  APS.12345  ');
    expect(result).toBe('APS.12345');
  });

  it('should remove control characters', () => {
    const result = sanitizeString('APS\x00\x01\x02123');
    expect(result).toBe('APS123');
  });

  it('should remove null bytes', () => {
    const result = sanitizeString('APS\x00123');
    expect(result).toBe('APS123');
  });

  it('should handle empty string', () => {
    const result = sanitizeString('');
    expect(result).toBe('');
  });

  it('should handle non-string input', () => {
    const result = sanitizeString(123 as any);
    expect(result).toBe('');
  });
});
