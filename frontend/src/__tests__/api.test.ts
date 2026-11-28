import { describe, it, expect } from 'vitest';
import { resolveApiBaseUrl } from '../api/api';

describe('resolveApiBaseUrl', () => {
  it('defaults to localhost api v1 when unset', () => {
    expect(resolveApiBaseUrl(undefined)).toBe('http://localhost:8000/api/v1');
    expect(resolveApiBaseUrl('')).toBe('http://localhost:8000/api/v1');
  });

  it('appends /api/v1 to bare origin URLs', () => {
    expect(resolveApiBaseUrl('https://grievai-backend.onrender.com')).toBe(
      'https://grievai-backend.onrender.com/api/v1'
    );
    expect(resolveApiBaseUrl('https://grievai-backend.onrender.com/')).toBe(
      'https://grievai-backend.onrender.com/api/v1'
    );
  });

  it('does not duplicate /api/v1 when already present', () => {
    expect(resolveApiBaseUrl('/api/v1')).toBe('/api/v1');
    expect(resolveApiBaseUrl('/api/v1/')).toBe('/api/v1');
    expect(resolveApiBaseUrl('https://grievai-api.onrender.com/api/v1')).toBe(
      'https://grievai-api.onrender.com/api/v1'
    );
  });
});
