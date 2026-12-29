import { describe, it, expect } from 'vitest';
import { programPath, runProgram } from '../server-program.js';

describe("where a preset's build puts a server program", () => {
  it('is the path in the build folder on Linux and macOS', () => {
    expect(programPath('dev', 'test-host/lancade-test-server', 'linux')).toBe(
      'server/build/dev/test-host/lancade-test-server',
    );
  });

  it("is in the preset's configuration folder, with .exe, on Windows", () => {
    expect(programPath('release', 'desktop/lancade-server', 'win32')).toBe(
      'server/build/release/desktop/Release/lancade-server.exe',
    );
    expect(programPath('dev', 'test-host/lancade-test-server', 'win32')).toBe(
      'server/build/dev/test-host/Debug/lancade-test-server.exe',
    );
  });
});

describe('running a server program', () => {
  it('ends with its exit code', async () => {
    await expect(runProgram([process.execPath, '-e', 'process.exit(3)'])).resolves.toBe(3);
  });
});
