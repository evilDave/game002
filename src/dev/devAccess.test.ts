import { describe, expect, it } from 'vitest';
import { devMenuAccess } from './devAccess';

describe('devMenuAccess', () => {
  it('opens the dev menu when running locally with npm start', () => {
    expect(devMenuAccess({ devServer: true, deployTarget: undefined })).toBe('open');
  });

  it('opens the dev menu on the GitHub Pages copy', () => {
    expect(devMenuAccess({ devServer: false, deployTarget: 'pages' })).toBe('open');
  });

  it('has no dev menu on the Cloudflare copy', () => {
    expect(devMenuAccess({ devServer: false, deployTarget: 'cloudflare' })).toBe('off');
  });

  it('has no dev menu in a build that does not say where it is deployed', () => {
    expect(devMenuAccess({ devServer: false, deployTarget: undefined })).toBe('off');
    expect(devMenuAccess({ devServer: false, deployTarget: '' })).toBe('off');
    expect(devMenuAccess({ devServer: false, deployTarget: 'Pages' })).toBe('off');
  });
});
