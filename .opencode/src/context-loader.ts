import { readFileSync, existsSync, readdirSync } from 'fs';
import { resolve } from 'path';
import matter from 'gray-matter';
import type { AgentPersona, FrameworkConfig, ProjectContext } from './types.js';
import { AgentPersonaSchema, ProjectContextSchema } from './types.js';
import { getAgentPath, getSubAgentPath, getContextDir, getAgentsDir } from './config.js';
import { getLogger } from './logger.js';

const logger = getLogger();

export class ContextLoader {
  private config: FrameworkConfig;
  private personaCache: Map<string, AgentPersona> = new Map();

  constructor(config: FrameworkConfig) {
    this.config = config;
  }

  /**
   * Load an agent persona from markdown file with YAML frontmatter
   */
  loadAgentPersona(agentName: string): AgentPersona {
    const cached = this.personaCache.get(agentName);
    if (cached) {
      logger.debug(`Loaded persona from cache: ${agentName}`);
      return cached;
    }

    // Try main agents directory first, then subagents
    let filePath = getAgentPath(this.config, agentName);
    if (!existsSync(filePath)) {
      filePath = getSubAgentPath(this.config, agentName);
    }

    if (!existsSync(filePath)) {
      throw new Error(`Agent persona not found: ${agentName} (searched ${getAgentsDir(this.config)})`);
    }

    const content = readFileSync(filePath, 'utf-8');
    const { data, content: systemPrompt } = matter(content);

    const persona: AgentPersona = {
      name: agentName,
      description: data.description ?? '',
      mode: data.mode ?? 'subagent',
      permissions: {
        bash: data.permission?.bash ?? 'deny',
        read: data.permission?.read ?? 'allow',
        grep: data.permission?.grep ?? 'allow',
        write: data.permission?.write ?? 'deny',
        delegate: data.permission?.delegate ?? 'deny',
        task: data.permission?.task ?? 'deny',
        todowrite: data.permission?.todowrite ?? 'deny',
        lsp: data.permission?.lsp ?? 'deny',
        skill: data.permission?.skill ?? 'deny',
      },
      systemPrompt: systemPrompt.trim(),
      filePath,
    };

    // Validate with Zod
    const validated = AgentPersonaSchema.parse(persona);
    this.personaCache.set(agentName, validated);

    logger.info(`Loaded agent persona: ${agentName} (${validated.mode})`);
    return validated;
  }

  /**
   * List all available agent names
   */
  listAvailableAgents(): string[] {
    const agents: string[] = [];
    const agentsDir = getAgentsDir(this.config);

    // Check main agents directory
    try {
      const files = readdirSync(agentsDir);
      for (const file of files) {
        if (file.endsWith('.md') && file !== 'README.md') {
          agents.push(file.replace('.md', ''));
        }
      }
    } catch {
      // Directory might not exist
    }

    // Check subagents directory
    const subagentsDir = resolve(agentsDir, 'subagents');
    try {
      const files = readdirSync(subagentsDir);
      for (const file of files) {
        if (file.endsWith('.md') && file !== 'README.md') {
          agents.push(`subagents/${file.replace('.md', '')}`);
        }
      }
    } catch {
      // Directory might not exist
    }

    return agents;
  }

  /**
   * Load project context from AGENTS.md and build files
   */
  loadProjectContext(): ProjectContext {
    const contextDir = getContextDir(this.config);
    const projectRoot = this.config.projectRoot;

    // Try to extract from AGENTS.md
    const agentsMdPath = resolve(projectRoot, 'AGENTS.md');
    let conventions: Record<string, string> = {};

    if (existsSync(agentsMdPath)) {
      const content = readFileSync(agentsMdPath, 'utf-8');
      conventions = this.extractConventions(content);
    }

    // Detect build tool
    const buildTool = existsSync(resolve(projectRoot, 'build.gradle.kts'))
      ? 'gradle'
      : existsSync(resolve(projectRoot, 'pom.xml'))
        ? 'maven'
        : 'gradle';

    // Detect project name from settings.gradle.kts or directory name
    let projectName = this.config.projectRoot.split('/').pop() ?? 'unknown';
    const settingsPath = resolve(projectRoot, 'settings.gradle.kts');
    if (existsSync(settingsPath)) {
      const settingsContent = readFileSync(settingsPath, 'utf-8');
      const rootMatch = settingsContent.match(/rootProject\.name\s*=\s*["']([^"']+)["']/);
      if (rootMatch) {
        projectName = rootMatch[1];
      }
    }

    const context: ProjectContext = {
      name: projectName,
      type: 'spring-boot',
      buildTool,
      language: 'java',
      framework: 'spring-boot',
      conventions,
      relevantFiles: [],
    };

    return ProjectContextSchema.parse(context);
  }

  /**
   * Extract conventions from AGENTS.md content
   */
  private extractConventions(content: string): Record<string, string> {
    const conventions: Record<string, string> = {};

    // Extract key conventions using simple parsing
    const lines = content.split('\n');
    let currentSection = '';

    for (const line of lines) {
      const trimmed = line.trim();

      // Detect section headers
      if (trimmed.startsWith('## ') || trimmed.startsWith('### ')) {
        currentSection = trimmed.replace(/^#+\s*/, '');
        continue;
      }

      // Extract key-value conventions
      const kvMatch = trimmed.match(/^[-*]\s*\*\*(.+?)\*\*:\s*(.+)/);
      if (kvMatch) {
        const key = kvMatch[1].trim();
        const value = kvMatch[2].trim();
        conventions[key] = value;
      }
    }

    return conventions;
  }

  /**
   * Clear persona cache
   */
  clearCache(): void {
    this.personaCache.clear();
  }
}
