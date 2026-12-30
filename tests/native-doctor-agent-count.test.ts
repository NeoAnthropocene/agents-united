import path from 'node:path';
import fs from 'fs-extra';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DoctorEngine } from '../src/core/doctor.js';
import { InstallEngine } from '../src/core/installer.js';
import { isolateHome } from './helpers/isolated-home.js';

/**
 * With the native lanes the store copies are replaced by native projections, so the store's agent list is empty. The count then falls
 * back to the role projections the lockfile records (for the host asked about, or distinct role names across hosts), so the report
 * matches what is installed.
 */

isolateHome();

const BUNDLE = 'software-engineering';
const WS = path.resolve(process.cwd(), 'scratch/test-native-doctor-count');
const STORE = path.join(WS, '.agents');

describe('doctor agent count on native installs', () => {
  beforeEach(async () => {
    await fs.remove(WS);
    await fs.ensureDir(WS);
  });
  afterEach(async () => {
    await fs.remove(WS);
  });

  const install = (fanout: string[], nativeLane?: boolean) =>
    new InstallEngine().install(BUNDLE, { targetDir: STORE, method: 'copy', fanout, ...(nativeLane === undefined ? {} : { nativeLane }) } as never);

  it('counts distinct role names across hosts when no host is asked about', async () => {
    await install(['claude'], true);
    expect((await DoctorEngine.runDoctor(STORE)).agentsCount).toBe(5);
  });

  it('counts the native Claude agents for --host claude', async () => {
    await install(['claude'], true);
    expect((await DoctorEngine.runDoctor(STORE, 'claude')).agentsCount).toBe(5);
  });

  it('keeps the store count when the store lists agents (a legacy install is unchanged)', async () => {
    await install(['claude']);
    const report = await DoctorEngine.runDoctor(STORE, 'claude');
    const lock = await fs.readJson(path.join(STORE, 'agents-universe.json'));
    expect(report.agentsCount).toBe(lock.installed.agents.length);
    expect(report.agentsCount).toBeGreaterThan(0);
  });
});
