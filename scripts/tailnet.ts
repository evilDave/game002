// Finds this machine's name on the tailnet, so `npm start` can print a link that opens the game
// on a phone through Tailscale.

import { execFileSync } from 'node:child_process';

/** How long to wait for the Tailscale command to answer, in ms. */
const TAILSCALE_TIMEOUT_MS = 2000;

interface TailscaleStatus {
  BackendState?: string;
  Self?: { DNSName?: string; TailscaleIPs?: string[] };
}

/**
 * The host name other devices on the tailnet reach this machine by, from `tailscale status
 * --json`: its MagicDNS name, or its IPv4 address without one. Null when Tailscale is not running.
 */
export function tailnetHostFromStatus(status: unknown): string | null {
  const s = (status ?? {}) as TailscaleStatus;
  if (s.BackendState !== undefined && s.BackendState !== 'Running') return null;
  const name = s.Self?.DNSName?.replace(/\.$/, '');
  if (name) return name;
  return s.Self?.TailscaleIPs?.find((ip) => /^\d+\.\d+\.\d+\.\d+$/.test(ip)) ?? null;
}

/** This machine's tailnet host name, or null when Tailscale is not installed or not running. */
export function tailnetHost(): string | null {
  try {
    const out = execFileSync('tailscale', ['status', '--json'], {
      timeout: TAILSCALE_TIMEOUT_MS,
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    return tailnetHostFromStatus(JSON.parse(out.toString()));
  } catch {
    return null;
  }
}
