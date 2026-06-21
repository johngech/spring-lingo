import type { ToolDefinition, FrameworkConfig } from './types.js';
import { FilesystemTools } from './filesystem.tools.js';
import { TerminalTools } from './terminal.tools.js';
import { DelegationTools } from './delegation.tools.js';
import { ApprovalGate } from './approval-gate.js';

export interface ToolRegistryOptions {
  config: FrameworkConfig;
  agentName: string;
  permissions: Record<string, string>;
}

export class ToolRegistry {
  private tools: Map<string, ToolDefinition> = new Map();
  private filesystemTools: FilesystemTools;
  private terminalTools: TerminalTools;
  private delegationTools: DelegationTools;
  private approvalGate: ApprovalGate;
  private permissions: Record<string, string>;

  constructor(options: ToolRegistryOptions) {
    this.permissions = options.permissions;
    this.approvalGate = new ApprovalGate();

    this.filesystemTools = new FilesystemTools({
      projectRoot: options.config.projectRoot,
      approvalGate: this.approvalGate,
    });

    this.terminalTools = new TerminalTools({
      config: options.config,
      approvalGate: this.approvalGate,
    });

    this.delegationTools = new DelegationTools({
      config: options.config,
      currentAgentName: options.agentName,
    });

    this.registerAllTools();
  }

  /**
   * Register all available tools based on permissions
   */
  private registerAllTools(): void {
    // File system tools
    if (this.permissions.read === 'allow') {
      this.registerTool({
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

      this.registerTool({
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
    }

    if (this.permissions.grep === 'allow') {
      this.registerTool({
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

    if (this.permissions.write === 'allow' || this.permissions.write === 'ask') {
      this.registerTool({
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

      this.registerTool({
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

    // Terminal tools
    if (this.permissions.bash === 'allow' || this.permissions.bash === 'ask') {
      this.registerTool({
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

      this.registerTool({
        type: 'function',
        function: {
          name: 'compileJava',
          description: 'Compile Java code using Gradle',
          parameters: {
            type: 'object',
            properties: {},
            required: [],
          },
        },
      });

      this.registerTool({
        type: 'function',
        function: {
          name: 'runTests',
          description: 'Run tests using Gradle',
          parameters: {
            type: 'object',
            properties: {},
            required: [],
          },
        },
      });

      this.registerTool({
        type: 'function',
        function: {
          name: 'build',
          description: 'Build the project using Gradle',
          parameters: {
            type: 'object',
            properties: {},
            required: [],
          },
        },
      });
    }

    // Delegation tool
    if (this.permissions.delegate === 'allow') {
      this.registerTool({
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
  }

  /**
   * Register a single tool
   */
  private registerTool(tool: ToolDefinition): void {
    this.tools.set(tool.function.name, tool);
  }

  /**
   * Get all registered tools
   */
  getTools(): ToolDefinition[] {
    return Array.from(this.tools.values());
  }

  /**
   * Get a specific tool by name
   */
  getTool(name: string): ToolDefinition | undefined {
    return this.tools.get(name);
  }

  /**
   * Check if a tool is registered
   */
  hasTool(name: string): boolean {
    return this.tools.has(name);
  }

  /**
   * Execute a tool by name
   */
  async executeTool(
    name: string,
    args: Record<string, unknown>
  ): Promise<import('./types.js').ToolResult> {
    switch (name) {
      case 'readFile':
        return this.filesystemTools.readFile(args.path as string);
      case 'listFiles':
        return this.filesystemTools.listFiles(args.path as string);
      case 'searchFiles':
        return this.filesystemTools.searchFiles(args.pattern as string, args.path as string);
      case 'writeFile':
        return this.filesystemTools.writeFile(args.path as string, args.content as string);
      case 'editFile':
        return this.filesystemTools.editFile(
          args.path as string,
          args.oldString as string,
          args.newString as string
        );
      case 'runBash':
        return this.terminalTools.runBash(args.command as string);
      case 'compileJava':
        return this.terminalTools.compileJava();
      case 'runTests':
        return this.terminalTools.runTests();
      case 'build':
        return this.terminalTools.build();
      case 'callSubagent':
        return this.delegationTools.callSubagent(args.agentName as string, args.goal as string);
      default:
        return {
          success: false,
          output: '',
          error: `Unknown tool: ${name}`,
        };
    }
  }

  /**
   * Get approval gate instance
   */
  getApprovalGate(): ApprovalGate {
    return this.approvalGate;
  }
}
