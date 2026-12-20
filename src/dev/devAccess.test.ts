import { describe, expect, it } from 'vitest';
import { DevGate, devMenuAccess } from './devAccess';

describe('devMenuAccess', () => {
  it('puts the dev menu behind an admin sign-in when running locally with npm start', () => {
    expect(devMenuAccess({ devServer: true, deployTarget: undefined, pagesPassword: false })).toBe(
      'admin',
    );
  });

  it('puts the dev menu behind an admin sign-in on the Cloudflare copy', () => {
    expect(
      devMenuAccess({ devServer: false, deployTarget: 'cloudflare', pagesPassword: false }),
    ).toBe('admin');
  });

  it('puts the dev menu behind the Pages copy’s own password, when it was built with one', () => {
    expect(devMenuAccess({ devServer: false, deployTarget: 'pages', pagesPassword: true })).toBe(
      'admin',
    );
    expect(devMenuAccess({ devServer: false, deployTarget: 'pages', pagesPassword: false })).toBe(
      'off',
    );
  });

  it('has no dev menu in a build that does not say where it is deployed', () => {
    for (const deployTarget of [undefined, '', 'Pages']) {
      expect(devMenuAccess({ devServer: false, deployTarget, pagesPassword: true })).toBe('off');
    }
  });
});

describe('DevGate', () => {
  function gate(access: 'admin' | 'off', signedIn: boolean) {
    const calls = { asked: 0 };
    const devGate = new DevGate(access, {
      signedIn: async () => {
        calls.asked++;
        return signedIn;
      },
    });
    return { devGate, calls };
  }

  it('opens for a browser signed in as admin, asking only once', async () => {
    const { devGate, calls } = gate('admin', true);
    expect(await devGate.check()).toBe(true);
    expect(await devGate.check()).toBe(true);
    expect(calls.asked).toBe(1);
  });

  it('stays shut for a browser not signed in', async () => {
    expect(await gate('admin', false).devGate.check()).toBe(false);
  });

  it('never opens where there is no menu, without asking', async () => {
    const { devGate, calls } = gate('off', true);
    expect(await devGate.check()).toBe(false);
    expect(calls.asked).toBe(0);
  });

  it('stays shut when the server does not answer', async () => {
    const devGate = new DevGate('admin', {
      signedIn: () => Promise.reject(new Error('offline')),
    });
    expect(await devGate.check()).toBe(false);
  });
});
