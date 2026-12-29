import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import path from 'node:path';
import os from 'node:os';
import fs from 'fs-extra';
import { execSync, spawnSync } from 'node:child_process';
import { PrerequisiteChecker } from '../src/core/prerequisites.js';
import { McpLocationRegistry } from '../src/core/mcp-locations.js';
import { RegistryResolver } from '../src/core/registry.js';
import type { BundleDefinition } from '../src/core/types.js';

describe('PrerequisiteChecker & Organization Bundles', () => {
  let testWorkspace: string;
  let registry: RegistryResolver;

  beforeEach(async () => {
    testWorkspace = path.join(os.tmpdir(), `au-prereq-test-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);
    await fs.ensureDir(testWorkspace);
    registry = new RegistryResolver();
  });

  afterEach(async () => {
    await fs.remove(testWorkspace);
  });

  it('should evaluate bundle without prerequisites as fully satisfied', async () => {
    const checker = new PrerequisiteChecker();
    const softwareBundle = await registry.getBundle('software-engineering');
    expect(softwareBundle).toBeDefined();
    expect(softwareBundle?.status).toBe('stable');

    const result = await checker.evaluate(softwareBundle!, { cwd: testWorkspace });
    expect(result.hasPrerequisites).toBe(false);
    expect(result.allSatisfied).toBe(true);
    expect(result.operationalPossible).toBe(true);
    expect(result.items.length).toBe(0);
  });

  it('should evaluate digital-agency organization bundle prerequisites', async () => {
    const checker = new PrerequisiteChecker();
    const agencyBundle = await registry.getBundle('digital-agency');
    expect(agencyBundle).toBeDefined();
    expect(agencyBundle?.tier).toBe('organization');
    // Plan 035 S9: the experimental label is removed after the live hardening; no status claims more than that.
    expect(agencyBundle?.status).toBeUndefined();
    expect(agencyBundle?.category).not.toMatch(/experimental/i);
    expect(agencyBundle?.prerequisites?.requiredMcps).toBeDefined();
    expect(agencyBundle?.modes?.operational).toBeDefined();
    expect(agencyBundle?.modes?.brainstorming).toBeDefined();

    const result = await checker.evaluate(agencyBundle!, {
      cwd: testWorkspace,
      env: {}, // empty env
    });

    expect(result.hasPrerequisites).toBe(true);
    expect(result.tier).toBe('organization');
    expect(result.allSatisfied).toBe(false);

    // MCP checks
    const firecrawlCheck = result.items.find(i => i.name === 'firecrawl');
    expect(firecrawlCheck).toBeDefined();
    expect(firecrawlCheck?.type).toBe('mcp');
  });

  it('should detect MCP when configured in .cursor/mcp.json', async () => {
    const cursorDir = path.join(testWorkspace, '.cursor');
    await fs.ensureDir(cursorDir);
    await fs.writeJson(path.join(cursorDir, 'mcp.json'), {
      mcpServers: {
        'custom-test-mcp': {
          command: 'npx',
          args: ['-y', 'custom-test-mcp'],
        },
      },
    });

    const check = await PrerequisiteChecker.isMcpConfigured('custom-test-mcp', testWorkspace);
    expect(check.configured).toBe(true);
    expect(check.host).toBe('cursor');
  });

  it('should detect MCP when configured in cline_mcp_settings.json', async () => {
    await fs.writeJson(path.join(testWorkspace, 'cline_mcp_settings.json'), {
      mcpServers: {
        'custom-cline-mcp': {
          command: 'npx',
          args: ['-y', 'custom-cline-mcp'],
        },
      },
    });

    const check = await PrerequisiteChecker.isMcpConfigured('custom-cline-mcp', testWorkspace);
    expect(check.configured).toBe(true);
    expect(check.host).toBe('cline');
  });

  it('should detect environment variable in process.env and local .env.local', async () => {
    // Custom env
    const check1 = await PrerequisiteChecker.isEnvVarSet('TEST_API_TOKEN', testWorkspace, {
      TEST_API_TOKEN: 'secret-val-123',
    });
    expect(check1.set).toBe(true);

    // .env.local file
    await fs.writeFile(path.join(testWorkspace, '.env.local'), 'MY_CUSTOM_KEY=abc123xyz\n');
    const check2 = await PrerequisiteChecker.isEnvVarSet('MY_CUSTOM_KEY', testWorkspace, {});
    expect(check2.set).toBe(true);
    expect(check2.source).toBe('.env.local');
  });

  it('should detect installed package in package.json dependencies', async () => {
    await fs.writeJson(path.join(testWorkspace, 'package.json'), {
      name: 'test-app',
      devDependencies: {
        '@playwright/test': '^1.40.0',
      },
    });

    const check = await PrerequisiteChecker.isPackageInstalled('@playwright/test', testWorkspace);
    expect(check.installed).toBe(true);
  });

  it('should auto-configure host MCP settings file in workspace via autoConfigureHost', async () => {
    const res = await PrerequisiteChecker.autoConfigureHost(
      'cursor',
      ['github', 'firecrawl', 'context7'],
      testWorkspace,
      'operational'
    );
    expect(res.configured).toBe(true);
    // ADR 0138: GitHub's hosted server takes the user's token, so no entry is written for it and it is reported as skipped.
    expect([res.addedServers, res.skippedServers]).toEqual([['firecrawl', 'context7'], ['github']]);

    const targetJson = await fs.readJson(path.join(testWorkspace, '.cursor', 'mcp.json'));
    expect(targetJson.mcpServers.github).toBeUndefined();
    expect(targetJson.mcpServers.firecrawl).toBeDefined();
    expect(targetJson.mcpServers.context7).toBeDefined();
  });

  it('should match MCP servers using multi-signal hybrid matching (aliases, docker, URLs)', async () => {
    // 1. Key alias matches
    expect(PrerequisiteChecker.matchesMcpServer('github', 'github-mcp-server')).toBe(true);
    expect(PrerequisiteChecker.matchesMcpServer('stitch', 'StitchMCP')).toBe(true);
    expect(PrerequisiteChecker.matchesMcpServer('playwright', 'playwright-mcp')).toBe(true);

    // 2. Executable / Docker image matches
    expect(
      PrerequisiteChecker.matchesMcpServer('github', 'custom-name', {
        command: 'docker',
        args: ['run', 'ghcr.io/github/github-mcp-server'],
      })
    ).toBe(true);

    // 3. Remote URL matches
    expect(
      PrerequisiteChecker.matchesMcpServer('stitch', 'my-remote-ui', {
        url: 'https://stitch.googleapis.com/mcp',
      })
    ).toBe(true);

    expect(
      PrerequisiteChecker.matchesMcpServer('context7', 'c7', {
        serverUrl: 'https://mcp.context7.com/mcp',
      })
    ).toBe(true);
  });

  it('should auto-enable disabled MCP servers without overwriting credentials', async () => {
    const configPath = path.join(testWorkspace, 'mcp_test_config.json');
    await fs.writeJson(configPath, {
      mcpServers: {
        StitchMCP: {
          command: 'npx',
          args: ['-y', 'mcp-remote', 'https://stitch.googleapis.com/mcp', '--header', 'X-Goog-Api-Key: secret123'],
          disabled: true,
        },
      },
    });

    const res = await PrerequisiteChecker.autoConfigureConfigFile(configPath, ['stitch', 'figma'], 'operational');
    expect(res.success).toBe(true);
    expect(res.enabledServers).toContain('StitchMCP');
    expect(res.addedServers).toContain('figma');

    const updated = await fs.readJson(configPath);
    expect(updated.mcpServers.StitchMCP.disabled).toBe(false);
    expect(updated.mcpServers.StitchMCP.args).toContain('X-Goog-Api-Key: secret123');
    expect(updated.mcpServers.figma).toBeDefined();
  });

  it('should discover host config files across workspace and system candidates', async () => {
    const discovered = await PrerequisiteChecker.discoverHostConfigFiles(testWorkspace);
    expect(discovered.length).toBeGreaterThan(0);
    const geminiCandidate = discovered.find(d => d.host === 'gemini');
    expect(geminiCandidate).toBeDefined();
  });

  it('should resolve primary write path for hosts in McpLocationRegistry', () => {
    const geminiPath = McpLocationRegistry.getPrimaryWritePath('gemini', testWorkspace);
    expect(geminiPath).toContain('mcp_config.json');

    const clinePath = McpLocationRegistry.getPrimaryWritePath('cline', testWorkspace);
    expect(clinePath).toContain('cline_mcp_settings.json');

    const cursorPath = McpLocationRegistry.getPrimaryWritePath('cursor', testWorkspace);
    expect(cursorPath).toContain('.cursor');
  });

  it('should evaluate partial status when MCP is present in one target host and missing in another', async () => {
    const checker = new PrerequisiteChecker();
    const mockBundle: BundleDefinition = {
      name: 'test-partial-bundle',
      description: 'Fixture bundle whose MCP prerequisite is present in one target host only.',
      tier: 'organization',
      prerequisites: {
        requiredMcps: [{ name: 'custom-partial-mcp' }],
      },
    };

    // Create a mock Antigravity config containing custom-partial-mcp
    const geminiDir = path.join(testWorkspace, '.gemini', 'config');
    await fs.ensureDir(geminiDir);
    await fs.writeJson(path.join(geminiDir, 'mcp_config.json'), {
      mcpServers: {
        'custom-partial-mcp': {
          command: 'npx',
          args: ['-y', 'custom-partial-mcp'],
        },
      },
    });

    // Evaluate for both Antigravity ('agents') and 'cursor'
    const evalResult = await checker.evaluate(mockBundle, {
      cwd: testWorkspace,
      targetHosts: ['agents', 'cursor'],
    });

    const mcpCheck = evalResult.items.find(i => i.name === 'custom-partial-mcp');
    expect(mcpCheck).toBeDefined();
    // It is detected in Antigravity, but missing in Cursor -> Partial
    expect(mcpCheck?.status).toBe('partial');
    expect(mcpCheck?.satisfied).toBe(false);
    expect(mcpCheck?.details).toContain('Google Antigravity');
    expect(mcpCheck?.details).toContain('Cursor');
  });
});

describe('the firecrawl definition: the tested pin and the library-skills switch', () => {
  const version = (JSON.parse(fs.readFileSync(path.resolve('registry/tested-pins.json'), 'utf8')) as { entries: { id: string; pin: { version: string } }[] })
    .entries.find(entry => entry.id === 'firecrawl-mcp')!.pin.version;
  const args = ['-y', `firecrawl-mcp@${version}`];
  const SWITCH = { FIRECRAWL_MCP_LIBRARY_SKILLS: 'false' };
  let savedKey: string | undefined;

  beforeEach(() => {
    savedKey = process.env.FIRECRAWL_API_KEY;
    delete process.env.FIRECRAWL_API_KEY;
  });
  afterEach(() => {
    if (savedKey === undefined) delete process.env.FIRECRAWL_API_KEY;
    else process.env.FIRECRAWL_API_KEY = savedKey;
  });

  it('holds the switch next to the key', () => {
    expect(PrerequisiteChecker.getMcpDefinition('firecrawl', 'operational', { FIRECRAWL_API_KEY: 'k' }))
      .toEqual({ command: 'npx', args, env: { ...SWITCH, FIRECRAWL_API_KEY: 'k' } });
    process.env.FIRECRAWL_API_KEY = 'from-process';
    expect(PrerequisiteChecker.getMcpDefinition('firecrawl', 'operational', {})?.env).toEqual({ ...SWITCH, FIRECRAWL_API_KEY: 'from-process' });
  });

  it('holds the switch next to the URL in limited-operational mode', () => {
    expect(PrerequisiteChecker.getMcpDefinition('firecrawl', 'limited-operational', { FIRECRAWL_API_URL: 'http://localhost:3002' }))
      .toEqual({ command: 'npx', args, env: { ...SWITCH, FIRECRAWL_API_URL: 'http://localhost:3002' } });
  });

  it('holds the switch with neither a key nor a URL', () => {
    for (const mode of ['operational', 'limited-operational'] as const) {
      expect(PrerequisiteChecker.getMcpDefinition('firecrawl', mode, {}), mode).toEqual({ command: 'npx', args, env: SWITCH });
    }
  });

  it('writes the pin and the switch into the config file', async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'au-firecrawl-pin-'));
    try {
      const file = path.join(dir, 'mcp.json');
      await PrerequisiteChecker.autoConfigureConfigFile(file, ['firecrawl'], 'operational');
      expect((await fs.readJson(file)).mcpServers.firecrawl).toEqual({ command: 'npx', args, env: SWITCH });
    } finally {
      await fs.remove(dir);
    }
  });
});

describe('CLI Organization Bundles, Lifecycle Badges & Gates', () => {
  const cliPath = path.resolve(process.cwd(), 'dist/cli.js');

  it('should list Organization Bundles in a separate dedicated section with status badges', () => {
    const stdout = execSync(`node "${cliPath}" list`, { encoding: 'utf8' });
    expect(stdout).toContain('Organization Bundles (Cross-Functional)');
    expect(stdout).toContain('digital-agency');
    // Plan 035 S9: no bundle is experimental any more, so the badge no longer appears for digital-agency.
    expect(stdout).not.toContain('[Experimental]');
    expect(stdout).toContain('mock-organization-under-construction');
    expect(stdout).toContain('[Under Construction (TBA)]');
    expect(stdout).toContain('[Prerequisites Required]');
    expect(stdout).toContain('universal-skills');
    expect(stdout).toContain('[Recommended]');
    expect(stdout).toContain('Prerequisites:');
    expect(stdout).toContain('Execution Modes:');
  });

  it('should output digital-agency with tier, status, and prerequisites in list --json', () => {
    const stdout = execSync(`node "${cliPath}" list --json`, { encoding: 'utf8' });
    const bundles = JSON.parse(stdout);
    const agency = bundles.find((b: any) => b.name === 'digital-agency');
    const mock = bundles.find((b: any) => b.name === 'mock-organization-under-construction');
    const engineering = bundles.find((b: any) => b.name === 'software-engineering');
    const design = bundles.find((b: any) => b.name === 'product-design');
    const universalSkills = bundles.find((b: any) => b.name === 'universal-skills');

    expect(agency).toBeDefined();
    expect(agency.tier).toBe('organization');
    expect(agency.status).toBeUndefined();
    expect(agency.prerequisites.requiredMcps.length).toBeGreaterThan(0);
    expect(agency.modes.operational).toBeDefined();
    expect(agency.modes.limitedOperational || agency.modes['limited-operational']).toBeDefined();
    expect(agency.modes.brainstorming).toBeDefined();
    
    expect(mock).toBeDefined();
    expect(mock.status).toBe('under-construction');

    expect(engineering).toBeDefined();
    expect(engineering.status).toBe('stable');

    expect(design).toBeDefined();
    expect(design.status).toBe('stable');

    expect(universalSkills).toBeDefined();
    expect(universalSkills.domain).toBe('universal');
  });

  it('should block headless install for under-construction bundles', () => {
    const res = spawnSync('node', [cliPath, 'add', 'mock-organization-under-construction', '-y', '--dry-run'], {
      encoding: 'utf8',
    });
    expect(res.status).toBe(1);
    expect(res.stdout + res.stderr).toContain('under construction');
  });

  it('should allow install when --allow-under-construction and --mode brainstorming are passed', () => {
    const stdout = execSync(
      `node "${cliPath}" add mock-organization-under-construction --allow-under-construction --mode brainstorming -y --dry-run`,
      { encoding: 'utf8' }
    );
    expect(stdout).toContain('[DRY RUN] Would install');
  });

  it('should allow install when --allow-under-construction and --allow-missing-prereqs', () => {
    const stdout = execSync(
      `node "${cliPath}" add mock-organization-under-construction --allow-under-construction --allow-missing-prereqs -y --dry-run`,
      { encoding: 'utf8' }
    );
    expect(stdout).toContain('[DRY RUN] Would install');
  });

  it('should allow install of organization bundle in limited-operational mode', () => {
    const stdout = execSync(
      `node "${cliPath}" add digital-agency --mode limited-operational -y --dry-run`,
      { encoding: 'utf8' }
    );
    expect(stdout).toContain('[DRY RUN] Would install');
  });
});


