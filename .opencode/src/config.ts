import { resolve, join } from 'path';
import { existsSync, readFileSync } from 'fs';
import { FrameworkConfigSchema, type FrameworkConfig } from './types.js';

const CONFIG_FILE_NAME = 'framework.config.json';

function findProjectRoot(startDir: string): string {
  let current = startDir;
  while (current !== '/') {
    if (existsSync(join(current, 'build.gradle.kts')) || existsSync(join(current, 'pom.xml'))) {
      return current;
    }
    current = resolve(current, '..');
  }
  return startDir;
}

function loadConfigFile(projectRoot: string): Partial<FrameworkConfig> {
  const configPath = join(projectRoot, '.opencode', CONFIG_FILE_NAME);
  if (existsSync(configPath)) {
    try {
      const raw = readFileSync(configPath, 'utf-8');
      return JSON.parse(raw);
    } catch {
      return {};
    }
  }
  return {};
}

export function resolveConfig(overrides?: Partial<FrameworkConfig>): FrameworkConfig {
  const projectRoot = overrides?.projectRoot ?? findProjectRoot(process.cwd());

  // Check if agents exist in .opencode/agents (relative to project root)
  const opencodeAgentsDir = resolve(projectRoot, '.opencode', 'agents');
  const rootAgentsDir = resolve(projectRoot, '.agents');
  
  const agentsDir = existsSync(opencodeAgentsDir) ? '.opencode/agents' : 
                    existsSync(rootAgentsDir) ? '.agents' : '.opencode/agents';

  const defaults: FrameworkConfig = {
    projectRoot,
    agentsDir: '.opencode/agents',
    contextDir: '.opencode/context',
    llm: {
      model: 'gpt-4',
      apiKey: process.env.OPENAI_API_KEY,
      baseUrl: process.env.OPENAI_BASE_URL,
      maxTokens: 4096,
      temperature: 0.7,
    },
    approval: {
      mode: 'strict',
      timeout: 30000,
    },
    orchestrator: {
      maxDelegationDepth: 3,
      maxRetries: 3,
      validationEnabled: true,
    },
  };

  const fileConfig = loadConfigFile(projectRoot);
  const merged = {
    ...defaults,
    ...fileConfig,
    ...overrides,
    llm: { ...defaults.llm, ...fileConfig.llm, ...overrides?.llm },
    approval: { ...defaults.approval, ...fileConfig.approval, ...overrides?.approval },
    orchestrator: { ...defaults.orchestrator, ...fileConfig.orchestrator, ...overrides?.orchestrator },
  };

  return FrameworkConfigSchema.parse(merged);
}

export function getAgentsDir(config: FrameworkConfig): string {
  return resolve(config.projectRoot, config.agentsDir);
}

export function getContextDir(config: FrameworkConfig): string {
  return resolve(config.projectRoot, config.contextDir);
}

export function getAgentPath(config: FrameworkConfig, agentName: string): string {
  return resolve(getAgentsDir(config), `${agentName}.md`);
}

export function getSubAgentPath(config: FrameworkConfig, agentName: string): string {
  return resolve(getAgentsDir(config), 'subagents', `${agentName}.md`);
}
