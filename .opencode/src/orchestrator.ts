import { randomUUID } from 'crypto';
import type {
  AgentPersona,
  AgentState,
  FrameworkConfig,
  OrchestratorEvent,
  TaskPlan,
  TaskStep,
  LlmMessage,
  ToolResult,
  ToolDefinition,
} from './types.js';
import { ContextLoader } from './context-loader.js';
import { getLogger } from './logger.js';

const logger = getLogger();

export interface OrchestratorCallbacks {
  onStateChange?: (from: AgentState, to: AgentState) => void;
  onPlanCreated?: (plan: TaskPlan) => void;
  onStepStarted?: (stepId: string, description: string) => void;
  onStepCompleted?: (stepId: string, result: ToolResult) => void;
  onStepFailed?: (stepId: string, error: string) => void;
  onApprovalNeeded?: (requestId: string, description: string) => Promise<boolean>;
  onDelegationStarted?: (childAgent: string, goal: string) => void;
  onDelegationCompleted?: (childAgent: string, result: ToolResult) => void;
}

export class Orchestrator {
  private config: FrameworkConfig;
  private contextLoader: ContextLoader;
  private state: AgentState = 'IDLE';
  private events: OrchestratorEvent[] = [];
  private callbacks: OrchestratorCallbacks;
  private currentPlan: TaskPlan | null = null;
  private currentAgent: AgentPersona | null = null;
  private delegationDepth: number;

  constructor(
    config: FrameworkConfig,
    callbacks?: OrchestratorCallbacks,
    delegationDepth: number = 0
  ) {
    this.config = config;
    this.contextLoader = new ContextLoader(config);
    this.callbacks = callbacks ?? {};
    this.delegationDepth = delegationDepth;
  }

  /**
   * Get current orchestrator state
   */
  getState(): AgentState {
    return this.state;
  }

  /**
   * Get current plan
   */
  getCurrentPlan(): TaskPlan | null {
    return this.currentPlan;
  }

  /**
   * Get all events
   */
  getEvents(): OrchestratorEvent[] {
    return [...this.events];
  }

  /**
   * Main execution entry point
   */
  async execute(goal: string, agentName: string = 'openagent'): Promise<ToolResult> {
    logger.info(`[Orchestrator] Starting execution: ${agentName} — ${goal}`);

    // Check delegation depth
    if (this.delegationDepth >= this.config.orchestrator.maxDelegationDepth) {
      const error = `Maximum delegation depth (${this.config.orchestrator.maxDelegationDepth}) reached`;
      logger.error(error);
      return { success: false, output: '', error };
    }

    try {
      // Phase 1: ANALYZING
      await this.transitionTo('ANALYZING');
      this.currentAgent = this.contextLoader.loadAgentPersona(agentName);
      const projectContext = this.contextLoader.loadProjectContext();

      // Phase 2: PLANNING
      await this.transitionTo('PLANNING');
      const plan = await this.createPlan(goal, this.currentAgent, projectContext);
      this.currentPlan = plan;
      this.emitEvent('plan_created', { plan });

      // Phase 3: AWAITING_APPROVAL (for the plan)
      await this.transitionTo('AWAITING_APPROVAL');
      const planApproved = await this.requestApproval(
        `plan-${plan.id}`,
        `Approve execution plan for: ${goal}`
      );

      if (!planApproved) {
        await this.transitionTo('FAILED');
        return { success: false, output: '', error: 'Plan rejected by user' };
      }

      // Phase 4: EXECUTING
      await this.transitionTo('EXECUTING');
      const executionResult = await this.executePlan(plan);

      // Phase 5: VALIDATING
      if (this.config.orchestrator.validationEnabled) {
        await this.transitionTo('VALIDATING');
        // Validation would be done by codebuilder agent if needed
      }

      // Phase 6: COMPLETE
      await this.transitionTo('COMPLETE');

      return executionResult;
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      logger.error(`[Orchestrator] Execution failed: ${errorMessage}`);
      await this.transitionTo('FAILED');
      return { success: false, output: '', error: errorMessage };
    }
  }

  /**
   * Transition to a new state
   */
  private async transitionTo(newState: AgentState): Promise<void> {
    const oldState = this.state;
    this.state = newState;

    this.emitEvent('state_changed', {
      from: oldState,
      to: newState,
      agentName: this.currentAgent?.name,
    });

    logger.logStateTransition(this.currentAgent?.name ?? 'orchestrator', oldState, newState);
    this.callbacks.onStateChange?.(oldState, newState);
  }

  /**
   * Create an execution plan
   */
  private async createPlan(
    goal: string,
    agent: AgentPersona,
    _projectContext: ReturnType<ContextLoader['loadProjectContext']>
  ): Promise<TaskPlan> {
    // In a real implementation, this would call the LLM to generate a plan
    // For now, create a basic plan structure
    const steps: TaskStep[] = [
      {
        id: randomUUID(),
        description: `Execute goal: ${goal}`,
        status: 'pending',
      },
    ];

    return {
      id: randomUUID(),
      goal,
      agentName: agent.name,
      steps,
      createdAt: new Date(),
    };
  }

  /**
   * Execute a plan
   */
  private async executePlan(plan: TaskPlan): Promise<ToolResult> {
    const results: string[] = [];

    for (const step of plan.steps) {
      logger.info(`[Orchestrator] Executing step: ${step.description}`);
      this.emitEvent('step_started', { stepId: step.id, description: step.description });
      this.callbacks.onStepStarted?.(step.id, step.description);

      step.status = 'in_progress';

      // In a real implementation, this would call the LLM to execute the step
      // and then execute the resulting tool calls
      const result: ToolResult = {
        success: true,
        output: `Step completed: ${step.description}`,
      };

      step.status = 'completed';
      step.result = result;
      results.push(result.output);

      this.emitEvent('step_completed', { stepId: step.id, result });
      this.callbacks.onStepCompleted?.(step.id, result);
    }

    return {
      success: true,
      output: results.join('\n'),
    };
  }

  /**
   * Request approval from user
   */
  private async requestApproval(requestId: string, description: string): Promise<boolean> {
    logger.logApprovalRequest(requestId, 'plan', description);
    this.emitEvent('approval_requested', { requestId, description });

    if (this.config.approval.mode === 'auto') {
      logger.info('Auto-approval mode: approving automatically');
      this.emitEvent('approval_resolved', { requestId, decision: 'approved' });
      return true;
    }

    // Call the callback if provided
    if (this.callbacks.onApprovalNeeded) {
      return await this.callbacks.onApprovalNeeded(requestId, description);
    }

    // Default to approve if no callback
    return true;
  }

  /**
   * Emit an event
   */
  private emitEvent(type: OrchestratorEvent['type'], data: Record<string, unknown>): void {
    const event: OrchestratorEvent = {
      type,
      timestamp: new Date(),
      data,
      agentName: this.currentAgent?.name,
      planId: this.currentPlan?.id,
    };

    this.events.push(event);
    logger.logEvent(event);
  }

  /**
   * Delegate to a sub-agent
   */
  async delegate(agentName: string, goal: string): Promise<ToolResult> {
    if (this.currentAgent?.permissions.delegate !== 'allow') {
      return {
        success: false,
        output: '',
        error: `Agent ${this.currentAgent?.name} does not have delegate permission`,
      };
    }

    logger.logDelegation(this.currentAgent.name, agentName, goal);
    this.emitEvent('delegation_started', { childAgent: agentName, goal });
    this.callbacks.onDelegationStarted?.(agentName, goal);

    const childOrchestrator = new Orchestrator(
      this.config,
      this.callbacks,
      this.delegationDepth + 1
    );

    const result = await childOrchestrator.execute(goal, agentName);

    this.emitEvent('delegation_completed', { childAgent: agentName, result });
    this.callbacks.onDelegationCompleted?.(agentName, result);

    return result;
  }

  /**
   * Get tool definitions based on current agent permissions
   */
  getToolDefinitions(): ToolDefinition[] {
    const tools: ToolDefinition[] = [];
    const permissions = this.currentAgent?.permissions;

    if (!permissions) {
      return tools;
    }

    // File system tools
    if (permissions.read === 'allow') {
      tools.push({
        type: 'function',
        function: {
          name: 'readFile',
          description: 'Read the contents of a file',
          parameters: {
            type: 'object',
            properties: {
              path: { type: 'string', description: 'Path to the file' },
            },
            required: ['path'],
          },
        },
      });

      tools.push({
        type: 'function',
        function: {
          name: 'listFiles',
          description: 'List files in a directory',
          parameters: {
            type: 'object',
            properties: {
              path: { type: 'string', description: 'Directory path' },
            },
            required: ['path'],
          },
        },
      });

      tools.push({
        type: 'function',
        function: {
          name: 'searchFiles',
          description: 'Search for files matching a pattern',
          parameters: {
            type: 'object',
            properties: {
              pattern: { type: 'string', description: 'Glob pattern' },
              path: { type: 'string', description: 'Directory to search in' },
            },
            required: ['pattern'],
          },
        },
      });
    }

    if (permissions.write === 'allow' || permissions.write === 'ask') {
      tools.push({
        type: 'function',
        function: {
          name: 'writeFile',
          description: 'Write content to a file',
          parameters: {
            type: 'object',
            properties: {
              path: { type: 'string', description: 'Path to the file' },
              content: { type: 'string', description: 'Content to write' },
            },
            required: ['path', 'content'],
          },
        },
      });

      tools.push({
        type: 'function',
        function: {
          name: 'editFile',
          description: 'Edit a file with string replacement',
          parameters: {
            type: 'object',
            properties: {
              path: { type: 'string', description: 'Path to the file' },
              oldString: { type: 'string', description: 'String to replace' },
              newString: { type: 'string', description: 'Replacement string' },
            },
            required: ['path', 'oldString', 'newString'],
          },
        },
      });
    }

    // Bash tools
    if (permissions.bash === 'allow' || permissions.bash === 'ask') {
      tools.push({
        type: 'function',
        function: {
          name: 'runBash',
          description: 'Execute a bash command',
          parameters: {
            type: 'object',
            properties: {
              command: { type: 'string', description: 'Command to execute' },
            },
            required: ['command'],
          },
        },
      });
    }

    // Delegation tool
    if (permissions.delegate === 'allow') {
      tools.push({
        type: 'function',
        function: {
          name: 'callSubagent',
          description: 'Delegate a task to a specialized sub-agent',
          parameters: {
            type: 'object',
            properties: {
              agentName: { type: 'string', description: 'Name of the sub-agent' },
              goal: { type: 'string', description: 'Task to delegate' },
            },
            required: ['agentName', 'goal'],
          },
        },
      });
    }

    return tools;
  }
}
