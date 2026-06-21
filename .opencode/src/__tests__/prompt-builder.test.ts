import { describe, it, expect, beforeEach } from 'vitest';
import { PromptBuilder } from '../prompt-builder.js';
import type { AgentPersona, ProjectContext } from '../types.js';

describe('PromptBuilder', () => {
  let promptBuilder: PromptBuilder;
  let mockAgent: AgentPersona;
  let mockContext: ProjectContext;

  beforeEach(() => {
    promptBuilder = new PromptBuilder();

    mockAgent = {
      name: 'test-agent',
      description: 'Test agent for unit tests',
      mode: 'subagent',
      permissions: {
        bash: 'deny',
        read: 'allow',
        grep: 'allow',
        write: 'deny',
        delegate: 'deny',
        task: 'deny',
        todowrite: 'deny',
        lsp: 'deny',
        skill: 'deny',
      },
      systemPrompt: 'You are a test agent. Your purpose is to run unit tests.',
    };

    mockContext = {
      name: 'lingo',
      type: 'spring-boot',
      buildTool: 'gradle',
      language: 'java',
      framework: 'spring-boot',
      conventions: {
        'Constructor injection': '@AllArgsConstructor preferred',
        'Response wrapper': 'ApiResponse<T>',
      },
    };
  });

  describe('System Prompt', () => {
    it('should build system prompt from agent and context', () => {
      const prompt = promptBuilder.buildSystemPrompt({
        agent: mockAgent,
        projectContext: mockContext,
      });

      expect(prompt).toContain(mockAgent.systemPrompt);
      expect(prompt).toContain(mockContext.name);
      expect(prompt).toContain(mockContext.framework);
      expect(prompt).toContain('Constructor injection');
    });

    it('should include relevant files when provided', () => {
      const prompt = promptBuilder.buildSystemPrompt({
        agent: mockAgent,
        projectContext: mockContext,
        relevantFiles: ['src/auth/AuthController.java', 'src/user/UserService.java'],
      });

      expect(prompt).toContain('Relevant Files');
      expect(prompt).toContain('AuthController.java');
      expect(prompt).toContain('UserService.java');
    });
  });

  describe('Messages', () => {
    it('should build messages array', () => {
      const messages = promptBuilder.buildMessages(
        { agent: mockAgent, projectContext: mockContext },
        [
          { content: 'Hello' },
          { content: 'Hi there', role: 'assistant' },
        ]
      );

      expect(messages.length).toBe(3); // system + 2 user/assistant
      expect(messages[0].role).toBe('system');
      expect(messages[1].role).toBe('user');
      expect(messages[2].role).toBe('assistant');
    });

    it('should build messages with tools', () => {
      const { messages, tools } = promptBuilder.buildMessagesWithTools(
        { agent: mockAgent, projectContext: mockContext },
        [{ content: 'Test' }],
        [
          {
            type: 'function',
            function: {
              name: 'testTool',
              description: 'A test tool',
              parameters: {
                type: 'object',
                properties: {},
              },
            },
          },
        ]
      );

      expect(messages.length).toBe(2);
      expect(tools.length).toBe(1);
      expect(tools[0].function.name).toBe('testTool');
    });
  });

  describe('Tool Result', () => {
    it('should build tool result message', () => {
      const message = promptBuilder.buildToolResultMessage('call-123', {
        success: true,
        output: 'Operation completed',
      });

      expect(message.role).toBe('tool');
      expect(message.toolCallId).toBe('call-123');
      expect(message.content).toContain('successful');
      expect(message.content).toContain('Operation completed');
    });

    it('should build error tool result message', () => {
      const message = promptBuilder.buildToolResultMessage('call-456', {
        success: false,
        output: '',
        error: 'Something went wrong',
      });

      expect(message.role).toBe('tool');
      expect(message.content).toContain('failed');
      expect(message.content).toContain('Something went wrong');
    });
  });

  describe('Delegation', () => {
    it('should build delegation prompt', () => {
      const prompt = promptBuilder.buildDelegationPrompt(
        mockAgent,
        'code-reviewer',
        'Review the auth controller',
        mockContext
      );

      expect(prompt).toContain('Delegation Request');
      expect(prompt).toContain(mockAgent.name);
      expect(prompt).toContain('code-reviewer');
      expect(prompt).toContain('Review the auth controller');
      expect(prompt).toContain(mockContext.name);
    });
  });
});
