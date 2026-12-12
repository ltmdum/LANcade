import { describe, it, expect } from 'vitest';
import { demoVideo, localDemoVideo } from '../demo-video.js';

describe('demo videos', () => {
  it('are published from docs/videos on the LANcade website', () => {
    expect(demoVideo('quickfire')).toBe('https://ltmdum.github.io/LANcade/videos/quickfire.mp4');
  });

  it("come from the server's own copy in captive-portal mode", () => {
    expect(localDemoVideo(demoVideo('quickfire'))).toBe('/docs/videos/quickfire.mp4');
  });

  it('leaves any other video where it is', () => {
    expect(localDemoVideo('https://example.com/videos/other.mp4')).toBe('https://example.com/videos/other.mp4');
  });
});
