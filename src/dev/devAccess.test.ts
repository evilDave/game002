import { describe, expect, it } from 'vitest';
import { DevGate, devMenuAccess } from './devAccess';

describe('devMenuAccess', () => {
  it('opens the dev menu when running locally with npm start', () => {
    expect(devMenuAccess({ devServer: true, deployTarget: undefined })).toBe('open');
  });

  it('opens the dev menu on the GitHub Pages copy', () => {
    expect(devMenuAccess({ devServer: false, deployTarget: 'pages' })).toBe('open');
  });

  it('puts the dev menu behind the admin password on the Cloudflare copy', () => {
    expect(devMenuAccess({ devServer: false, deployTarget: 'cloudflare' })).toBe('password');
  });

  it('has no dev menu in a build that does not say where it is deployed', () => {
    expect(devMenuAccess({ devServer: false, deployTarget: undefined })).toBe('off');
    expect(devMenuAccess({ devServer: false, deployTarget: '' })).toBe('off');
    expect(devMenuAccess({ devServer: false, deployTarget: 'Pages' })).toBe('off');
  });
});

describe('DevGate', () => {
  function gate(access: 'open' | 'password' | 'off', signedIn: boolean, rightPassword: boolean) {
    const calls = { asked: 0, prompted: 0 };
    const devGate = new DevGate(access, {
      signedIn: async () => {
        calls.asked++;
        return signedIn;
      },
      askPassword: async () => {
        calls.prompted++;
        return rightPassword;
      },
    });
    return { devGate, calls };
  }

  it('is open with no questions where the menu needs no password', async () => {
    const { devGate, calls } = gate('open', false, false);
    expect(await devGate.check()).toBe(true);
    expect(await devGate.unlock()).toBe(true);
    expect(calls).toEqual({ asked: 0, prompted: 0 });
  });

  it('never opens where there is no menu', async () => {
    const { devGate, calls } = gate('off', true, true);
    expect(await devGate.check()).toBe(false);
    expect(await devGate.unlock()).toBe(false);
    expect(calls).toEqual({ asked: 0, prompted: 0 });
  });

  it('opens without the password when the browser is signed in to admin', async () => {
    const { devGate, calls } = gate('password', true, false);
    expect(await devGate.unlock()).toBe(true);
    expect(calls).toEqual({ asked: 1, prompted: 0 });
    expect(await devGate.unlock()).toBe(true);
    expect(calls.asked).toBe(1);
  });

  it('asks for the password when not signed in, and opens only if it is right', async () => {
    expect(await gate('password', false, true).devGate.unlock()).toBe(true);
    expect(await gate('password', false, false).devGate.unlock()).toBe(false);
  });

  it('checks the session without asking for the password', async () => {
    const { devGate, calls } = gate('password', false, true);
    expect(await devGate.check()).toBe(false);
    expect(calls).toEqual({ asked: 1, prompted: 0 });
  });

  it('stays shut when the server does not answer', async () => {
    const devGate = new DevGate('password', {
      signedIn: () => Promise.reject(new Error('offline')),
      askPassword: async () => true,
    });
    expect(await devGate.check()).toBe(false);
  });
});
