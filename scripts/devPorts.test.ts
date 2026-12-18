import { createServer, type Server } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import { firstFreePort, isPortFree } from './devPorts';

/** A port check that says every port in `busy` is in use and every other one is free. */
const freeExcept =
  (...busy: number[]) =>
  async (port: number) =>
    !busy.includes(port);

describe('firstFreePort', () => {
  it('takes the starting port when it is free', async () => {
    expect(await firstFreePort(8788, { isFree: freeExcept() })).toBe(8788);
  });

  it('moves up past ports in use', async () => {
    expect(await firstFreePort(8788, { isFree: freeExcept(8788, 8789) })).toBe(8790);
  });

  it('skips ports already given to something else', async () => {
    expect(await firstFreePort(9229, { isFree: freeExcept(9229), taken: [9230] })).toBe(9231);
  });

  it('gives up after the number of ports it was told to try', async () => {
    await expect(
      firstFreePort(8788, { isFree: freeExcept(8788, 8789, 8790), tries: 3 }),
    ).rejects.toThrow('8788 to 8790');
  });
});

describe('isPortFree', () => {
  const servers: Server[] = [];

  /** Listens on `host` (every address when undefined) and resolves with the port it got. */
  const listen = (host?: string, port = 0) =>
    new Promise<number>((resolve, reject) => {
      const server = createServer();
      servers.push(server);
      server.once('error', reject);
      server.listen({ port, host }, () => {
        const address = server.address();
        resolve(typeof address === 'object' && address ? address.port : port);
      });
    });

  afterEach(async () => {
    await Promise.all(
      servers.splice(0).map((server) => new Promise((resolve) => server.close(resolve))),
    );
  });

  /** A port nothing is listening on: one the system handed out and has just been let go. */
  const unusedPort = async () => {
    const port = await listen('127.0.0.1');
    await new Promise((resolve) => servers.pop()?.close(resolve));
    return port;
  };

  it('says a port nothing listens on is free', async () => {
    expect(await isPortFree(await unusedPort())).toBe(true);
  });

  it('says a port in use on 127.0.0.1 is taken', async () => {
    expect(await isPortFree(await listen('127.0.0.1'))).toBe(false);
  });

  it('says a port in use on every address is taken', async () => {
    // On macOS this does not stop a fresh bind on 127.0.0.1, so only answering a connection shows it.
    expect(await isPortFree(await listen())).toBe(false);
  });
});
