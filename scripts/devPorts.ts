// Finds free ports for the local dev servers, so every checkout of the repo (the main one and
// each worktree) can run `npm start` at once, each with its own records server.

import { connect, createServer } from 'node:net';

/** How long to wait for something on a port to answer before taking it as nothing, in ms. */
const ANSWER_TIMEOUT_MS = 300;
/** How many ports upwards from the first to try before giving up. */
const DEFAULT_TRIES = 100;
/** The loopback addresses a local server might be bound to. */
const LOOPBACK_HOSTS = ['127.0.0.1', '::1'];

/** Whether something answers a connection on `port` at `host`. */
const isAnswering = (port: number, host: string) =>
  new Promise<boolean>((resolve) => {
    const socket = connect({ port, host });
    socket.setTimeout(ANSWER_TIMEOUT_MS);
    socket.once('connect', () => {
      socket.destroy();
      resolve(true);
    });
    socket.once('timeout', () => {
      socket.destroy();
      resolve(false);
    });
    socket.once('error', () => resolve(false));
  });

/** Whether a server could listen on `port` at `host`. */
const canListen = (port: number, host: string) =>
  new Promise<boolean>((resolve) => {
    const server = createServer();
    server.once('error', (error: NodeJS.ErrnoException) =>
      // A machine without that loopback address (no IPv6) has nothing there to clash with.
      resolve(error.code === 'EADDRNOTAVAIL' || error.code === 'EAFNOSUPPORT'),
    );
    server.listen({ port, host, exclusive: true }, () => server.close(() => resolve(true)));
  });

/**
 * Whether `port` is free for a local server. Being able to listen is not enough on its own: on
 * macOS a server listening on every address does not stop another listening on 127.0.0.1, so a
 * port where something answers a connection counts as taken too.
 */
export async function isPortFree(port: number): Promise<boolean> {
  for (const host of LOOPBACK_HOSTS) {
    if ((await isAnswering(port, host)) || !(await canListen(port, host))) return false;
  }
  return true;
}

export interface FirstFreePortOptions {
  /** Says whether a port is free; checks the machine's loopback addresses by default. */
  isFree?: (port: number) => Promise<boolean>;
  /** Ports already handed to something else in this run, which are not to be given again. */
  taken?: Iterable<number>;
  /** How many ports to try, counting up from the first. */
  tries?: number;
}

/** The first free port from `start` upwards. Throws if none of the ports it tries is free. */
export async function firstFreePort(
  start: number,
  { isFree = isPortFree, taken = [], tries = DEFAULT_TRIES }: FirstFreePortOptions = {},
): Promise<number> {
  const handedOut = new Set(taken);
  const last = start + tries - 1;
  for (let port = start; port <= last; port++) {
    if (!handedOut.has(port) && (await isFree(port))) return port;
  }
  throw new Error(`No free port from ${start} to ${last}.`);
}
