import { describe, expect, it } from 'vitest';
import { readVisitor, withVisitor } from './visitor';

describe('withVisitor', () => {
  it('passes on the address Cloudflare reports, with the country and city', () => {
    const request = new Request('https://game002.example/api/player', {
      headers: { 'CF-Connecting-IP': '203.0.113.7' },
    });
    const passed = withVisitor(request, { country: 'NZ', city: 'Wellington' });
    expect(readVisitor(passed.headers)).toEqual({
      ip: '203.0.113.7',
      country: 'NZ',
      city: 'Wellington',
    });
  });

  it('never keeps what the browser claims', () => {
    const request = new Request('https://game002.example/api/player', {
      headers: {
        'X-Visitor-Ip': '1.2.3.4',
        'X-Visitor-Country': 'XX',
        'X-Visitor-City': 'Nowhere',
      },
    });
    expect(readVisitor(withVisitor(request, undefined).headers)).toEqual({
      ip: '',
      country: '',
      city: '',
    });
  });

  it('keeps the request otherwise as it was', async () => {
    const request = new Request('https://game002.example/api/player/name', {
      method: 'PUT',
      headers: { 'X-Player-Key': 'abc' },
      body: '{"name":"A"}',
    });
    const passed = withVisitor(request, undefined);
    expect(passed.method).toBe('PUT');
    expect(passed.url).toBe(request.url);
    expect(passed.headers.get('X-Player-Key')).toBe('abc');
    expect(await passed.text()).toBe('{"name":"A"}');
  });

  it('keeps a city with letters beyond ASCII', () => {
    const request = new Request('https://game002.example/api/player');
    const passed = withVisitor(request, { country: 'FR', city: 'Besançon' });
    expect(readVisitor(passed.headers).city).toBe('Besançon');
  });
});
