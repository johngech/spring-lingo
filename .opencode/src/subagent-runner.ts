import type {
  AgentPersona,
  FrameworkConfig,
  LlmMessage,
  LlmResponse,
  ToolDefinition,
  ToolResult,
  ProjectContext,
} from './types.js';
import { PromptBuilder, type PromptContext } from './prompt-builder.js';
import { getLogger } from './logger.js';

const logger = getLogger();

export interface LlmClient {
  chat(params: {
    model: string;
    messages: LlmMessage[];
    tools?: ToolDefinition[];
    maxTokens?: number;
    temperature?: number;
  }): Promise<LlmResponse>;
}

export interface SubagentRunnerOptions {
  config: FrameworkConfig;
  agent: AgentPersona;
  projectContext: ProjectContext;
  llmClient?: LlmClient;
}

export class SubagentRunner {
  private config: FrameworkConfig;
  private agent: AgentPersona;
  private projectContext: ProjectContext;
  private promptBuilder: PromptBuilder;
  private llmClient: LlmClient | null;
  private tokenUsage: { prompt: number; completion: number } = { prompt: 0, completion: 0 };

  constructor(options: SubagentRunnerOptions) {
    this.config = options.config;
    this.agent = options.agent;
    this.projectContext = options.projectContext;
    this.promptBuilder = new PromptBuilder();
    this.llmClient = options.llmClient ?? null;
  }

  /**
   * Run the sub-agent with a user goal
   */
  async run(
    goal: string,
    tools?: ToolDefinition[],
    relevantFiles?: string[]
  ): Promise<LlmResponse> {
    logger.info(`[SubagentRunner] Running ${this.agent.name}: ${goal}`);

    const promptContext: PromptContext = {
      agent: this.agent,
      projectContext: this.projectContext,
      relevantFiles,
    };

    const messages: LlmMessage[] = [
      { role: 'user', content: goal },
    ];

    // If no LLM client, return a mock response
    if (!this.llmClient) {
      logger.warn('[SubagentRunner] No LLM client configured, returning mock response');
      return this.createMockResponse(goal);
    }

    try {
      const response = await this.llmClient.chat({
        model: this.config.llm.model,
        messages: this.promptBuilder.buildMessages(promptContext, messages.map(m => ({ content: m.content, role: m.role as 'user' }))),
        tools,
        maxTokens: this.config.llm.maxTokens,
        temperature: this.config.llm.temperature,
      });

      // Track token usage
      if (response.usage) {
        this.tokenUsage.prompt += response.usage.promptTokens;
        this.tokenUsage.completion += response.usage.completionTokens;
        logger.logTokenUsage(this.agent.name, response.usage.promptTokens, response.usage.completionTokens);
      }

      return response;
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      logger.error(`[SubagentRunner] LLM call failed: ${errorMessage}`);
      throw error;
    }
  }

  /**
   * Process a tool call result
   */
  async processToolResult(
    toolCallId: string,
    result: ToolResult
  ): Promise<LlmMessage> {
    return this.promptBuilder.buildToolResultMessage(toolCallId, {
      success: result.success,
      output: result.output,
      error: result.error,
    });
  }

  /**
   * Get total token usage
   */
  getTokenUsage(): { prompt: number; completion: number } {
    return { ...this.tokenUsage };
  }

  /**
   * Create a mock response for testing or when no LLM client is available
   */
  private createMockResponse(goal: string): LlmResponse {
    // Parse the goal to determine what tool calls to make
    const toolCalls: LlmResponse['toolCalls'] = [];

    // Simple heuristic for mock responses
    if (goal.toLowerCase().includes('read') || goal.toLowerCase().includes('show')) {
      toolCalls?.push({
        id: 'mock-tool-1',
        type: 'function',
        function: {
          name: 'readFile',
          arguments: JSON.stringify({ path: 'src/main/java/com/marakicode/lingo/auth/AuthController.java' }),
        },
      });
    } else if (goal.toLowerCase().includes('create') || goal.toLowerCase().includes('add')) {
      toolCalls?.push({
        id: 'mock-tool-1',
        type: 'function',
        function: {
          name: 'writeFile',
          arguments: JSON.stringify({
            path: 'src/main/java/com/marakicode/lingo/chat/ChatController.java',
            content: '// New chat controller\n@RestController\n@RequestMapping("/api/v1/chat")\n@AllArgsConstructor\npublic class ChatController {\n    // TODO: Implement\n}',
          }),
        },
      });
    } else if (goal.toLowerCase().includes('review')) {
      return {
        content: `## Code Review Summary\n\n### Overall Assessment\nNEEDS_REVISION\n\n### Issues Found\n1. Consider using constructor injection with @AllArgsConstructor\n2. Ensure all responses are wrapped in ApiResponse<T>\n\n### Recommendations\n- Follow existing project conventions\n- Add proper error handling`,
        finishReason: 'stop',
      };
    }

    if (toolCalls && toolCalls.length > 0) {
      return {
        content: null,
        toolCalls,
        finishReason: 'tool_calls',
      };
    }

    return {
      content: `Task completed: ${goal}\n\nThis is a mock response. Configure an LLM client for real responses.`,
      finishReason: 'stop',
    };
  }

  /**
   * Check if agent has permission for a tool
   */
  hasPermission(toolName: string): boolean {
    const permissionMap: Record<string, keyof typeof this.agent.permissions> = {
      readFile: 'read',
      listFiles: 'read',
      searchFiles: 'grep',
      writeFile: 'write',
      editFile: 'write',
      runBash: 'bash',
      callSubagent: 'delegate',
    };

    const permissionKey = permissionMap[toolName];
    if (!permissionKey) {
      return false;
    }

    return this.agent.permissions[permissionKey] === 'allow';
  }

  /**
   * Check if tool requires approval
   */
  requiresApproval(toolName: string): boolean {
    const approvalRequired: Record<string, keyof typeof this.agent.permissions> = {
      writeFile: 'write',
      editFile: 'write',
      runBash: 'bash',
      callSubagent: 'delegate',
    };

    const permissionKey = approvalRequired[toolName];
    if (!permissionKey) {
      return false;
    }

    return this.agent.permissions[permissionKey] === 'ask';
  }
}
