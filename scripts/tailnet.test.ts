import { describe, expect, it } from 'vitest';
import { tailnetHostFromStatus } from './tailnet';

describe('tailnetHostFromStatus', () => {
  it('gives the machine’s MagicDNS name, without its final dot', () => {
    const status = { Self: { DNSName: 'macbook.tail0.ts.net.', TailscaleIPs: ['100.1.2.3'] } };
    expect(tailnetHostFromStatus(status)).toBe('macbook.tail0.ts.net');
  });

  it('gives the machine’s IPv4 address when MagicDNS has no name for it', () => {
    const status = { Self: { DNSName: '', TailscaleIPs: ['fd7a:115c::1', '100.1.2.3'] } };
    expect(tailnetHostFromStatus(status)).toBe('100.1.2.3');
  });

  it('gives nothing when Tailscale is not connected or says nothing useful', () => {
    expect(tailnetHostFromStatus({ BackendState: 'Stopped', Self: { DNSName: 'a.ts.net.' } })).toBe(
      null,
    );
    expect(tailnetHostFromStatus({})).toBe(null);
    expect(tailnetHostFromStatus(null)).toBe(null);
  });
});
