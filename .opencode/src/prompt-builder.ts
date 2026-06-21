import type { AgentPersona, LlmMessage, ToolDefinition, ProjectContext } from './types.js';

export interface PromptContext {
  agent: AgentPersona;
  projectContext: ProjectContext;
  relevantFiles?: string[];
  additionalContext?: string;
}

export class PromptBuilder {
  /**
   * Build the system prompt from agent persona and project context
   */
  buildSystemPrompt(context: PromptContext): string {
    const sections: string[] = [];

    // Agent's base system prompt
    sections.push(context.agent.systemPrompt);

    // Project context section
    sections.push(this.buildProjectContextSection(context.projectContext));

    // Relevant files section
    if (context.relevantFiles && context.relevantFiles.length > 0) {
      sections.push(this.buildRelevantFilesSection(context.relevantFiles));
    }

    // Additional context
    if (context.additionalContext) {
      sections.push(`## Additional Context\n\n${context.additionalContext}`);
    }

    return sections.join('\n\n---\n\n');
  }

  /**
   * Build complete message array for LLM call
   */
  buildMessages(
    context: PromptContext,
    userMessages: Array<{ content: string; role?: 'user' | 'assistant' | 'tool' }>
  ): LlmMessage[] {
    const messages: LlmMessage[] = [];

    // System prompt
    messages.push({
      role: 'system',
      content: this.buildSystemPrompt(context),
    });

    // User and assistant messages
    for (const msg of userMessages) {
      messages.push({
        role: msg.role ?? 'user',
        content: msg.content,
      });
    }

    return messages;
  }

  /**
   * Build prompt with tool definitions for function calling
   */
  buildMessagesWithTools(
    context: PromptContext,
    userMessages: Array<{ content: string; role?: 'user' | 'assistant' | 'tool' }>,
    tools: ToolDefinition[]
  ): { messages: LlmMessage[]; tools: ToolDefinition[] } {
    return {
      messages: this.buildMessages(context, userMessages),
      tools,
    };
  }

  /**
   * Build project context section
   */
  private buildProjectContextSection(projectContext: ProjectContext): string {
    const lines: string[] = ['## Project Context'];

    lines.push(`**Project:** ${projectContext.name}`);
    lines.push(`**Type:** ${projectContext.type}`);
    lines.push(`**Framework:** ${projectContext.framework}`);
    lines.push(`**Language:** ${projectContext.language}`);
    lines.push(`**Build Tool:** ${projectContext.buildTool}`);

    if (projectContext.conventions && Object.keys(projectContext.conventions).length > 0) {
      lines.push('\n### Project Conventions');
      for (const [key, value] of Object.entries(projectContext.conventions)) {
        lines.push(`- **${key}:** ${value}`);
      }
    }

    return lines.join('\n');
  }

  /**
   * Build relevant files section
   */
  private buildRelevantFilesSection(files: string[]): string {
    const lines: string[] = ['## Relevant Files'];

    for (const file of files) {
      lines.push(`- \`${file}\``);
    }

    return lines.join('\n');
  }

  /**
   * Build prompt for tool result processing
   */
  buildToolResultMessage(
    toolCallId: string,
    result: { success: boolean; output: string; error?: string }
  ): LlmMessage {
    const content = result.success
      ? `Tool execution successful:\n${result.output}`
      : `Tool execution failed:\n${result.error ?? result.output}`;

    return {
      role: 'tool',
      content,
      toolCallId,
    };
  }

  /**
   * Build delegation prompt
   */
  buildDelegationPrompt(
    parentAgent: AgentPersona,
    childAgentName: string,
    goal: string,
    projectContext: ProjectContext
  ): string {
    return `## Delegation Request

**From:** ${parentAgent.name}
**To:** ${childAgentName}
**Goal:** ${goal}

### Project Context
- Project: ${projectContext.name}
- Framework: ${projectContext.framework}
- Language: ${projectContext.language}

Please execute this task and return your result.`;
  }
}
