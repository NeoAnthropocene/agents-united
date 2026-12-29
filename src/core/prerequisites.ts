import path from 'node:path';
import os from 'node:os';
import fs from 'fs-extra';
import { McpLocationRegistry, type DiscoveredMcpConfig } from './mcp-locations.js';
import { claudeAddCommand, hasNoStdioDefinition, mcpAddCommand } from './mcp-add-commands.js';
import type {
  BundleDefinition,
  PrerequisiteEvaluation,
  PrerequisiteItemCheck,
  BundlePrerequisites,
  RequiredMcp,
  AgentHost,
} from './types.js';

export interface PrerequisiteCheckOptions {
  cwd?: string;
  env?: Record<string, string | undefined>;
  targetHosts?: (AgentHost | string)[];
}

export interface DiscoveredConfigFile {
  host: 'gemini' | 'cursor' | 'cline' | 'claude' | 'opencode' | 'custom' | string;
  label: string;
  path: string;
  exists: boolean;
  serverCount?: number;
}

export interface McpCheckResult {
  configured: boolean;
  host?: string;
  location?: string;
  disabled?: boolean;
  serverKey?: string;
  foundInConfigs: Array<{ id: string; host: string; label: string; path: string; disabled?: boolean; serverKey: string }>;
  missingInConfigs: Array<{ id: string; host: string; label: string; path: string }>;
}

export class PrerequisiteChecker {
  /**
   * Discovers all candidate and existing MCP configuration files across AI hosts
   */
  public static async discoverHostConfigFiles(cwd: string = process.cwd()): Promise<DiscoveredConfigFile[]> {
    const discovered = await McpLocationRegistry.discoverAll(cwd);
    return discovered.map(d => ({
      host: d.host,
      label: d.label,
      path: d.path,
      exists: d.exists,
      serverCount: d.serverCount,
    }));
  }

  /**
   * Helper that checks if a configured MCP server key or its configuration payload matches the target MCP name
   */
  public static matchesMcpServer(targetMcpName: string, serverKey: string, serverConfig: any = {}): boolean {
    const targetNorm = targetMcpName.toLowerCase().replace(/[^a-z0-9]/g, '');
    const keyNorm = serverKey.toLowerCase().replace(/[^a-z0-9]/g, '');

    // 1. Direct or Substring Key Match (e.g. "github-mcp-server" -> "github", "StitchMCP" -> "stitch")
    if (keyNorm === targetNorm) return true;
    if (keyNorm.includes(targetNorm)) return true;
    if (targetNorm.includes(keyNorm)) return true;

    // Stripping common prefixes / suffixes: mcp, server, mcpserver, domain prefixes
    const strippedKey = keyNorm
      .replace(/^githubcom/g, '')
      .replace(/^mcp/g, '')
      .replace(/mcp$/g, '')
      .replace(/^server/g, '')
      .replace(/server$/g, '');
    if (strippedKey === targetNorm || (strippedKey.length > 2 && targetNorm.includes(strippedKey)) || (targetNorm.length > 2 && strippedKey.includes(targetNorm))) {
      return true;
    }

    // 2. Executable / Package Signature Match (in command or args)
    const cmd = String(serverConfig?.command || '').toLowerCase();
    const args = Array.isArray(serverConfig?.args)
      ? serverConfig.args.map((a: any) => String(a).toLowerCase()).join(' ')
      : '';
    const fullExec = `${cmd} ${args}`;

    if (targetMcpName === 'github') {
      if (fullExec.includes('github') || fullExec.includes('ghcr.io/github')) return true;
    }
    if (targetMcpName === 'playwright') {
      if (fullExec.includes('playwright')) return true;
    }
    if (targetMcpName === 'markitdown') {
      if (fullExec.includes('markitdown')) return true;
    }
    if (targetMcpName === 'chrome-devtools-mcp' || targetMcpName === 'chrome-devtools') {
      if (fullExec.includes('chrome-devtools')) return true;
    }
    if (targetMcpName === 'stitch') {
      if (fullExec.includes('stitch') || fullExec.includes('stitch.googleapis.com')) return true;
    }
    if (targetMcpName === 'figma') {
      if (fullExec.includes('figma')) return true;
    }
    if (targetMcpName === 'firecrawl') {
      if (fullExec.includes('firecrawl')) return true;
    }
    if (targetMcpName === 'context7') {
      if (fullExec.includes('context7')) return true;
    }
    if (targetMcpName === 'supabase') {
      if (fullExec.includes('supabase')) return true;
    }

    // 3. Endpoint / URL Signature Match (in url or serverUrl)
    const url = String(serverConfig?.url || serverConfig?.serverUrl || '').toLowerCase();
    if (url.includes(targetNorm)) return true;
    if (targetMcpName === 'stitch' && url.includes('stitch.googleapis.com')) return true;
    if (targetMcpName === 'context7' && url.includes('context7.com')) return true;
    if (targetMcpName === 'firecrawl' && url.includes('firecrawl.dev')) return true;
    if (targetMcpName === 'supabase' && url.includes('supabase.com')) return true;

    return false;
  }

  /**
   * Discovers whether an MCP server is configured across supported host runtimes
   * (Antigravity/Gemini, Cursor, Cline, Claude Code, etc.)
   */
  public static async isMcpConfigured(
    mcpName: string,
    cwd: string = process.cwd()
  ): Promise<McpCheckResult> {
    const discovered = await McpLocationRegistry.discoverAll(cwd);
    const foundInConfigs: McpCheckResult['foundInConfigs'] = [];
    const missingInConfigs: McpCheckResult['missingInConfigs'] = [];

    // 1. Check all discovered configuration files
    for (const file of discovered) {
      if (!file.exists) {
        missingInConfigs.push({
          id: file.id,
          host: file.host,
          label: file.label,
          path: file.path,
        });
        continue;
      }

      let matched = false;
      if (file.servers && typeof file.servers === 'object') {
        for (const [key, serverDef] of Object.entries(file.servers)) {
          if (PrerequisiteChecker.matchesMcpServer(mcpName, key, serverDef)) {
            const isDisabled = (serverDef as any)?.disabled === true;
            foundInConfigs.push({
              id: file.id,
              host: file.host,
              label: file.label,
              path: file.path,
              disabled: isDisabled,
              serverKey: key,
            });
            matched = true;
            break;
          }
        }
      }

      if (!matched) {
        missingInConfigs.push({
          id: file.id,
          host: file.host,
          label: file.label,
          path: file.path,
        });
      }
    }

    // 2. Also check directory-based MCP definitions (e.g. Antigravity folder ~/.gemini/antigravity/mcp/<serverName>)
    const homeDir = os.homedir();
    const dirCandidates = [
      path.join(cwd, '.gemini', 'antigravity', 'mcp'),
      path.join(homeDir, '.gemini', 'antigravity', 'mcp'),
    ];
    for (const dir of dirCandidates) {
      if (await fs.pathExists(dir)) {
        const entries = await fs.readdir(dir).catch(() => []);
        for (const entry of entries) {
          if (PrerequisiteChecker.matchesMcpServer(mcpName, entry, {})) {
            foundInConfigs.push({
              id: 'antigravity-dir',
              host: 'gemini',
              label: 'Google Antigravity MCP Directory',
              path: path.join(dir, entry),
              disabled: false,
              serverKey: entry,
            });
            break;
          }
        }
      }
    }

    const isConfigured = foundInConfigs.length > 0;
    const firstFound = foundInConfigs[0];

    return {
      configured: isConfigured,
      host: firstFound?.host,
      location: firstFound?.path,
      disabled: firstFound?.disabled,
      serverKey: firstFound?.serverKey,
      foundInConfigs,
      missingInConfigs,
    };
  }

  /**
   * Checks if an npm package is installed in node_modules or declared in package.json
   */
  public static async isPackageInstalled(
    pkgName: string,
    cwd: string = process.cwd()
  ): Promise<{ installed: boolean; location?: string }> {
    // 1. Direct node_modules check
    const modulePath = path.join(cwd, 'node_modules', ...pkgName.split('/'));
    if (await fs.pathExists(modulePath)) {
      return { installed: true, location: modulePath };
    }

    // 2. package.json dependencies check
    const pkgJsonPath = path.join(cwd, 'package.json');
    if (await fs.pathExists(pkgJsonPath)) {
      try {
        const pkg = await fs.readJson(pkgJsonPath);
        const deps = {
          ...pkg.dependencies,
          ...pkg.devDependencies,
          ...pkg.peerDependencies,
        };
        if (deps[pkgName]) {
          return { installed: true, location: pkgJsonPath };
        }
      } catch {
        // Ignore malformed package.json
      }
    }

    return { installed: false };
  }

  /**
   * Checks if an environment variable is defined in process.env or local .env files
   */
  public static async isEnvVarSet(
    varName: string,
    cwd: string = process.cwd(),
    customEnv?: Record<string, string | undefined>
  ): Promise<{ set: boolean; source?: string }> {
    const envSource = customEnv || process.env;
    if (envSource[varName] && envSource[varName]?.trim() !== '') {
      return { set: true, source: 'process.env' };
    }

    // Check local .env and .env.local in cwd
    const envFiles = [
      path.join(cwd, '.env.local'),
      path.join(cwd, '.env'),
    ];

    for (const envFile of envFiles) {
      if (await fs.pathExists(envFile)) {
        try {
          const content = await fs.readFile(envFile, 'utf8');
          const lines = content.split('\n');
          for (const line of lines) {
            const trimmed = line.trim();
            if (trimmed.startsWith('#') || !trimmed.includes('=')) continue;
            const [k, ...v] = trimmed.split('=');
            if (k.trim() === varName && v.join('=').trim() !== '') {
              return { set: true, source: path.basename(envFile) };
            }
          }
        } catch {
          // Ignore read errors
        }
      }
    }

    return { set: false };
  }

  /**
   * Evaluates all prerequisites declared on a bundle, supporting target host scoping and multi-host partial breakdowns
   */
  public async evaluate(
    bundle: BundleDefinition,
    options: PrerequisiteCheckOptions = {}
  ): Promise<PrerequisiteEvaluation> {
    const cwd = options.cwd || process.cwd();
    const env = options.env || process.env;
    const tier = bundle.tier || 'domain';
    const prereqs: BundlePrerequisites = bundle.prerequisites || {};

    const targetHosts = options.targetHosts || ['agents'];
    const targetHostKeys = new Set(targetHosts.map(h => (h === 'agents' ? 'gemini' : h)));

    const items: PrerequisiteItemCheck[] = [];

    // 1. Evaluate Required MCPs
    if (prereqs.requiredMcps && prereqs.requiredMcps.length > 0) {
      for (const mcp of prereqs.requiredMcps) {
        const check = await PrerequisiteChecker.isMcpConfigured(mcp.name, cwd);

        // Discovered configs filtered by target host(s)
        const relevantFound = check.foundInConfigs.filter(c => targetHostKeys.has(c.host));
        const hostCleanNames: Record<string, string> = {
          gemini: 'Google Antigravity',
          agents: 'Google Antigravity',
          cline: 'Cline',
          cursor: 'Cursor',
          claude: 'Claude Code',
          opencode: 'OpenCode',
          windsurf: 'Windsurf',
        };

        const detectedHostLabels = Array.from(new Set(relevantFound.map(c => hostCleanNames[c.host] || c.host)));
        const detectedHostKeys = new Set(relevantFound.map(c => c.host));
        const missingHostKeys = Array.from(targetHostKeys).filter(h => !detectedHostKeys.has(h));
        const missingHostLabels = missingHostKeys.map(h => hostCleanNames[h] || h);

        let satisfied = false;
        let status: 'ok' | 'missing' | 'partial' = 'missing';
        let details = 'Not found in host MCP configuration';

        if (relevantFound.length > 0 && missingHostKeys.length === 0) {
          satisfied = true;
          status = 'ok';
          details = `Configured in ${detectedHostLabels.join(', ')}`;
        } else if (relevantFound.length > 0 && missingHostKeys.length > 0) {
          satisfied = false;
          status = 'partial';
          details = `Detected in ${detectedHostLabels.join(', ')}; Missing in ${missingHostLabels.join(', ')}`;
        } else if (check.foundInConfigs.length > 0 && relevantFound.length === 0) {
          const otherLabels = Array.from(new Set(check.foundInConfigs.map(c => hostCleanNames[c.host] || c.host)));
          satisfied = false;
          status = 'partial';
          details = `Detected in ${otherLabels.join(', ')}; Missing in target (${Array.from(targetHostKeys).map(h => hostCleanNames[h] || h).join(', ')})`;
        }
        // ADR 0079: a server of the media set (hosted HTTP or the image server) has one command that the mcp-setup references give, and the panel prints it for Claude Code.
        // ADR 0138: GitHub's hosted server has a form of its own on every host, so each missing host is told what to do.
        if (!satisfied && mcp.name.toLowerCase() === 'github') {
          for (const key of missingHostKeys) {
            details += `; ${hostCleanNames[key] || key}: ${mcpAddCommand(key === 'gemini' ? 'antigravity' : key, mcp.name, cwd)}`;
          }
        } else if (!satisfied && missingHostKeys.includes('claude')) {
          const addCommand = claudeAddCommand(mcp.name);
          if (addCommand !== undefined) details += `; add it with: ${addCommand}`;
        }

        items.push({
          type: 'mcp',
          name: mcp.name,
          purpose: mcp.purpose,
          satisfied,
          status,
          details,
          optionalForBrainstorming: mcp.optionalForBrainstorming ?? true,
          ...(mcp.optional === true ? { optional: true } : {}),
          detectedInHosts: detectedHostLabels,
          missingInHosts: missingHostLabels,
        });
      }
    }

    // 2. Evaluate Required Packages
    if (prereqs.requiredPackages && prereqs.requiredPackages.length > 0) {
      for (const pkg of prereqs.requiredPackages) {
        const check = await PrerequisiteChecker.isPackageInstalled(pkg, cwd);
        items.push({
          type: 'package',
          name: pkg,
          satisfied: check.installed,
          status: check.installed ? 'ok' : 'missing',
          details: check.installed ? 'Installed in workspace' : 'Not found in node_modules or package.json',
          optionalForBrainstorming: false,
        });
      }
    }

    // 3. Evaluate Required Environment Variables
    if (prereqs.requiredEnvVars && prereqs.requiredEnvVars.length > 0) {
      for (const envVar of prereqs.requiredEnvVars) {
        const check = await PrerequisiteChecker.isEnvVarSet(envVar, cwd, env);
        items.push({
          type: 'env',
          name: envVar,
          satisfied: check.set,
          status: check.set ? 'ok' : 'missing',
          details: check.set ? `Defined in ${check.source}` : 'Environment variable not set',
          optionalForBrainstorming: true,
        });
      }
    }

    const hasPrerequisites = items.length > 0;
    // An optional extra is shown but never stops the gate (Plan 035 N1): the lead reports it when callable and does not count it.
    const allSatisfied = items.length === 0 || items.every(i => i.satisfied || i.optional === true);
    const operationalPossible = allSatisfied;

    return {
      bundleName: bundle.name,
      tier,
      hasPrerequisites,
      allSatisfied,
      operationalPossible,
      items,
      modes: bundle.modes,
    };
  }

  /**
   * Returns canonical command and environment definitions for known MCP servers, or undefined for a server that has none to write (ADR 0079, ADR 0138): GitHub's hosted server takes the user's token, the four hosted media servers need a
   * sign-in and the image server needs the user's own key, so none of them may fall through to `npx -y <name>`; their add command is printed instead (`mcp-add-commands.ts`).
   */
  public static getMcpDefinition(
    mcpName: string,
    mode: 'operational' | 'limited-operational' = 'operational',
    envVars: Record<string, string | undefined> = {}
  ): { command: string; args: string[]; env?: Record<string, string> } | undefined {
    const norm = mcpName.trim().toLowerCase();
    if (hasNoStdioDefinition(norm)) return undefined;
    switch (norm) {
      case 'firecrawl':
        return {
          command: 'npx',
          // The version is the tested pin: move it together with its row in registry/tested-pins.json.
          args: ['-y', 'firecrawl-mcp@3.43.1'],
          env: {
            // Without the switch the server offers a tool (firecrawl_save_skill) that can overwrite or disable a team's saved instructions.
            FIRECRAWL_MCP_LIBRARY_SKILLS: 'false',
            ...(mode === 'operational' && (envVars.FIRECRAWL_API_KEY || process.env.FIRECRAWL_API_KEY)
              ? { FIRECRAWL_API_KEY: envVars.FIRECRAWL_API_KEY || process.env.FIRECRAWL_API_KEY || '' }
              : mode === 'limited-operational' && envVars.FIRECRAWL_API_URL
              ? { FIRECRAWL_API_URL: envVars.FIRECRAWL_API_URL }
              : {}),
          },
        };
      case 'apify':
        return {
          command: 'npx',
          args: ['-y', '@apify/actors-mcp-server'],
          ...(mode === 'operational' && (envVars.APIFY_TOKEN || process.env.APIFY_TOKEN)
            ? { env: { APIFY_TOKEN: envVars.APIFY_TOKEN || process.env.APIFY_TOKEN || '' } }
            : {}),
        };
      case 'context7':
        return {
          command: 'npx',
          args: ['-y', '@upstash/context7-mcp'],
          ...(mode === 'operational' && envVars.CONTEXT7_API_KEY ? { env: { CONTEXT7_API_KEY: envVars.CONTEXT7_API_KEY } } : {}),
        };
      case 'playwright':
        return {
          command: 'npx',
          args: ['-y', '@playwright/mcp'],
        };
      case 'markitdown':
        return {
          command: 'uvx',
          args: ['markitdown-mcp'],
        };
      case 'chrome-devtools-mcp':
      case 'chrome-devtools':
        return {
          command: 'npx',
          args: ['-y', 'chrome-devtools-mcp'],
        };
      case 'stitch':
        return {
          command: 'npx',
          // mcp-remote sends no key on its own: the header names the variable, which mcp-remote fills from its environment.
          args: ['-y', 'mcp-remote', 'https://stitch.googleapis.com/mcp', '--header', 'X-Goog-Api-Key:${STITCH_API_KEY}'],
          ...(mode === 'operational' && (envVars.STITCH_API_KEY || process.env.STITCH_API_KEY)
            ? { env: { STITCH_API_KEY: envVars.STITCH_API_KEY || process.env.STITCH_API_KEY || '' } }
            : {}),
        };
      case 'figma':
        return {
          command: 'npx',
          args: ['-y', 'ai-figma-mcp'],
          ...(mode === 'operational' && (envVars.FIGMA_ACCESS_TOKEN || process.env.FIGMA_ACCESS_TOKEN)
            ? { env: { FIGMA_ACCESS_TOKEN: envVars.FIGMA_ACCESS_TOKEN || process.env.FIGMA_ACCESS_TOKEN || '' } }
            : {}),
        };
      default:
        return {
          command: 'npx',
          args: ['-y', norm],
        };
    }
  }

  /**
   * Generates client-specific MCP configuration objects for Cursor, Cline, Claude, or Antigravity
   */
  public static generateClientConfig(
    client: 'cursor' | 'cline' | 'claude' | 'antigravity',
    mcpNames: string[],
    mode: 'operational' | 'limited-operational' = 'operational',
    envVars: Record<string, string | undefined> = {}
  ): Record<string, any> {
    const servers: Record<string, any> = {};

    for (const name of mcpNames) {
      const def = PrerequisiteChecker.getMcpDefinition(name, mode, envVars);
      if (def === undefined) continue;
      if (client === 'cline') {
        servers[name] = {
          ...def,
          disabled: false,
          autoApprove: [],
        };
      } else {
        servers[name] = def;
      }
    }

    return { mcpServers: servers };
  }

  /**
   * Attempts to automatically provision a missing MCP server using the native CLI.
   */
  public static async provisionMcpServer(
    mcpName: string,
    options: { cwd?: string; env?: Record<string, string | undefined> } = {}
  ): Promise<{ success: boolean; output?: string }> {
    try {
      const { execSync } = await import('node:child_process');
      const cmd = `npx @antigravity/cli mcp add ${mcpName} --type stdio`;
      const output = execSync(cmd, { 
        cwd: options.cwd || process.cwd(), 
        env: options.env || process.env,
        encoding: 'utf8' 
      });
      return { success: true, output };
    } catch (err: any) {
      return { success: false, output: err.message || String(err) };
    }
  }

  /**
   * Automatically configures missing MCP servers into a specific MCP JSON configuration file,
   * activating disabled servers and appending missing definitions.
   */
  public static async autoConfigureConfigFile(
    targetFilePath: string,
    mcpNames: string[],
    mode: 'operational' | 'limited-operational' = 'operational',
    envVars: Record<string, string | undefined> = {}
  ): Promise<{ success: boolean; targetFile: string; addedServers: string[]; enabledServers: string[]; skippedServers: string[] }> {
    await fs.ensureDir(path.dirname(targetFilePath));
    let existingConfig: any = {};
    if (await fs.pathExists(targetFilePath)) {
      try {
        existingConfig = await fs.readJson(targetFilePath);
      } catch {
        existingConfig = {};
      }
    }

    const isServersProp = Boolean(existingConfig.servers && !existingConfig.mcpServers);
    const existingServers = (isServersProp ? existingConfig.servers : existingConfig.mcpServers) || {};
    const addedServers: string[] = [];
    const enabledServers: string[] = [];
    const skippedServers: string[] = [];

    for (const mcp of mcpNames) {
      let foundKey: string | null = null;
      for (const [key, serverDef] of Object.entries(existingServers)) {
        if (PrerequisiteChecker.matchesMcpServer(mcp, key, serverDef)) {
          foundKey = key;
          if ((serverDef as any)?.disabled === true) {
            (existingServers[key] as any).disabled = false;
            enabledServers.push(key);
          }
          break;
        }
      }

      if (!foundKey) {
        const def = PrerequisiteChecker.getMcpDefinition(mcp, mode, envVars);
        if (def === undefined) {
          skippedServers.push(mcp);
          continue;
        }
        existingServers[mcp] = def;
        addedServers.push(mcp);
      }
    }

    if (isServersProp) {
      existingConfig.servers = existingServers;
    } else {
      existingConfig.mcpServers = existingServers;
    }

    await fs.writeJson(targetFilePath, existingConfig, { spaces: 2 });
    return {
      success: true,
      targetFile: targetFilePath,
      addedServers,
      enabledServers,
      skippedServers,
    };
  }

  /**
   * Automatically configures missing MCP servers into a specific AI host's configuration file.
   */
  public static async autoConfigureHost(
    host: string,
    mcpNames: string[],
    cwd: string = process.cwd(),
    mode: 'operational' | 'limited-operational' = 'operational',
    envVars: Record<string, string | undefined> = {}
  ): Promise<{ configured: boolean; targetFile: string; addedServers: string[]; skippedServers: string[] }> {
    const targetFile = McpLocationRegistry.getPrimaryWritePath(host as AgentHost, cwd);
    const res = await PrerequisiteChecker.autoConfigureConfigFile(targetFile, mcpNames, mode, envVars);
    return {
      configured: res.success,
      targetFile: res.targetFile,
      addedServers: [...res.addedServers, ...res.enabledServers],
      skippedServers: res.skippedServers,
    };
  }

  /**
   * Automatically installs missing NPM packages into the workspace.
   */
  public static async autoInstallPackages(
    packages: string[],
    cwd: string = process.cwd()
  ): Promise<{ success: boolean; output: string }> {
    try {
      const { execSync } = await import('node:child_process');
      const cmd = `npm install -D ${packages.join(' ')}`;
      const output = execSync(cmd, { cwd, encoding: 'utf8' });
      return { success: true, output };
    } catch (err: any) {
      return { success: false, output: err.message || String(err) };
    }
  }
}

/**
 * Plan 035 N1 — the servers that no installed bundle requires and at least one lists as an optional extra, lower-cased. The doctor leaves them out of its
 * missing-server warnings. A server another installed bundle requires is not here, and neither is one that no bundle lists: the doctor keeps warning for those.
 */
export function optionalMcpNames(bundles: readonly BundleDefinition[]): Set<string> {
  const optional = new Set<string>();
  const required = new Set<string>();
  for (const bundle of bundles) {
    for (const mcp of bundle.prerequisites?.requiredMcps ?? []) {
      (mcp.optional === true ? optional : required).add(mcp.name.toLowerCase());
    }
  }
  for (const name of required) optional.delete(name);
  return optional;
}

/** How the install panel labels one evaluated item. An unmet optional extra is neither a failure nor a warning. */
export function prerequisiteStatusLabel(item: PrerequisiteItemCheck): { label: string; tone: 'ok' | 'partial' | 'missing' | 'optional' } {
  if (item.satisfied) return { label: 'Detected', tone: 'ok' };
  if (item.optional === true) return { label: 'Optional, not configured', tone: 'optional' };
  if (item.status === 'partial') return { label: 'Partial', tone: 'partial' };
  return { label: 'Missing', tone: 'missing' };
}

/** The MCP names of a bundle's prerequisites for a list line, an optional extra marked as such. */
export function describeRequiredMcps(requiredMcps: readonly RequiredMcp[]): string {
  return requiredMcps.map(mcp => (mcp.optional === true ? `${mcp.name} (optional)` : mcp.name)).join(', ');
}
