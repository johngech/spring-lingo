import type { FrameworkConfig, ToolResult } from './types.js';
import { ContextLoader } from './context-loader.js';
import { SubagentRunner } from './subagent-runner.js';
import { getLogger } from './logger.js';

const logger = getLogger();

export interface DelegationToolsOptions {
  config: FrameworkConfig;
  currentAgentName: string;
}

export class DelegationTools {
  private config: FrameworkConfig;
  private currentAgentName: string;
  private contextLoader: ContextLoader;

  constructor(options: DelegationToolsOptions) {
    this.config = options.config;
    this.currentAgentName = options.currentAgentName;
    this.contextLoader = new ContextLoader(this.config);
  }

  /**
   * Delegate a task to a sub-agent
   */
  async callSubagent(agentName: string, goal: string): Promise<ToolResult> {
    logger.logDelegation(this.currentAgentName, agentName, goal);

    try {
      // Load the target agent's persona
      const targetAgent = this.contextLoader.loadAgentPersona(agentName);

      // Load project context
      const projectContext = this.contextLoader.loadProjectContext();

      // Create a sub-agent runner
      const runner = new SubagentRunner({
        config: this.config,
        agent: targetAgent,
        projectContext,
      });

      // Run the sub-agent
      const response = await runner.run(goal);

      // Return the result
      return {
        success: true,
        output: response.content ?? 'Task completed',
      };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      logger.error(`[DelegationTools] Delegation failed: ${errorMessage}`);
      return {
        success: false,
        output: '',
        error: `Failed to delegate to ${agentName}: ${errorMessage}`,
      };
    }
  }

  /**
   * Get list of available sub-agents
   */
  getAvailableAgents(): string[] {
    return this.contextLoader.listAvailableAgents();
  }

  /**
   * Check if delegation is allowed
   */
  canDelegate(): boolean {
    // In a real implementation, check the current agent's permissions
    return true;
  }

  /**
   * Get delegation depth limit
   */
  getDelegationDepthLimit(): number {
    return this.config.orchestrator.maxDelegationDepth;
  }
}
