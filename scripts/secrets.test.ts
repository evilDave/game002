import { describe, expect, it } from 'vitest';
import { pushSecrets, readPassword, SECRET_FILES, type SecretsIo } from './secrets';

/** Files kept in memory, and what was asked of GitHub and said. */
function fakeIo(files: Record<string, string>) {
  const set: Record<string, string> = {};
  const said: string[] = [];
  const io: SecretsIo = {
    exists: (path) => path in files,
    read: (path) => files[path],
    copy: (from, to) => void (files[to] = files[from]),
    setSecret: (name, value) => void (set[name] = value),
    say: (line) => void said.push(line),
  };
  return { io, files, set, said };
}

const EXAMPLE = '# The password, after the equals sign.\nADMIN_PASSWORD=\n';
const examples = Object.fromEntries(SECRET_FILES.map((s) => [`${s.file}.example`, EXAMPLE]));

describe('readPassword', () => {
  it('reads the password, skipping comments and blank lines', () => {
    expect(readPassword('# note\n\nADMIN_PASSWORD=hunter2 = x\n')).toBe('hunter2 = x');
    expect(readPassword('ADMIN_PASSWORD=pa55\r\n')).toBe('pa55');
  });

  it('finds no password when it is empty or missing', () => {
    expect(readPassword(EXAMPLE)).toBeUndefined();
    expect(readPassword('ADMIN_PASSWORD=   \n')).toBeUndefined();
    expect(readPassword('# ADMIN_PASSWORD=old\n')).toBeUndefined();
  });
});

describe('pushSecrets', () => {
  it('names a GitHub secret for each copy', () => {
    expect(SECRET_FILES.map((s) => [s.file, s.secret])).toEqual([
      ['secrets/cloudflare.env', 'ADMIN_PASSWORD'],
      ['secrets/pages.env', 'PAGES_ADMIN_PASSWORD'],
    ]);
  });

  it('makes missing files from their examples, and sets nothing until they are filled in', () => {
    const { io, files, set, said } = fakeIo({ ...examples });
    pushSecrets(io);
    expect(files['secrets/cloudflare.env']).toBe(EXAMPLE);
    expect(files['secrets/pages.env']).toBe(EXAMPLE);
    expect(set).toEqual({});
    expect(said.join('\n')).toContain('Made secrets/cloudflare.env');
  });

  it('sets each secret whose file has a password, never saying the password', () => {
    const { io, set, said } = fakeIo({
      ...examples,
      'secrets/cloudflare.env': 'ADMIN_PASSWORD=cloud-pass\n',
      'secrets/pages.env': EXAMPLE,
    });
    pushSecrets(io);
    expect(set).toEqual({ ADMIN_PASSWORD: 'cloud-pass' });
    const out = said.join('\n');
    expect(out).toContain('Set ADMIN_PASSWORD');
    expect(out).toContain('secrets/pages.env has no password yet');
    expect(out).not.toContain('cloud-pass');
  });

  it('stops at the first secret GitHub refuses, without saying the password', () => {
    const { io, said } = fakeIo({
      ...examples,
      'secrets/cloudflare.env': 'ADMIN_PASSWORD=cloud-pass\n',
      'secrets/pages.env': 'ADMIN_PASSWORD=pages-pass\n',
    });
    io.setSecret = () => {
      throw new Error('gh: not signed in (cloud-pass)');
    };
    expect(() => pushSecrets(io)).toThrow(/Could not set ADMIN_PASSWORD.*not signed in/);
    expect(() => pushSecrets(io)).not.toThrow(/cloud-pass/);
    expect(said.join('\n')).not.toContain('pass');
  });
});
