import { describe, it, expect } from 'vitest';
import { isSafeDirectUrl } from '../utils/urlSecurity';

describe('URL sanitization guards', () => {
  it('blocks javascript:, vbscript:, SVG, and HTML data URLs', () => {
    expect(isSafeDirectUrl('javascript:alert(1)', true)).toBe(false);
    expect(isSafeDirectUrl('vbscript:msgbox(1)', false)).toBe(false);
    expect(isSafeDirectUrl('data:text/html,<script>alert(1)</script>', false)).toBe(false);
    expect(isSafeDirectUrl('data:image/svg+xml;base64,PHN2Zy8+', true)).toBe(false);
    expect(isSafeDirectUrl('//evil.example/payload', true)).toBe(false);
  });

  it('allows safe blob, relative, https, and raster image base64 data URLs', () => {
    expect(isSafeDirectUrl('blob:http://localhost:5173/abc-123', false)).toBe(true);
    expect(isSafeDirectUrl('/api/v1/grievances/1/evidence/2', false)).toBe(true);
    expect(isSafeDirectUrl('https://griev-ai.vercel.app/img.png', true)).toBe(true);
    expect(isSafeDirectUrl('data:image/png;base64,iVBORw0KGgo=', true)).toBe(true);
  });
});
