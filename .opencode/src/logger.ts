import { appendFileSync, existsSync, mkdirSync } from 'fs';
import { resolve } from 'path';
import type { OrchestratorEvent, AgentState } from './types.js';

export enum LogLevel {
  DEBUG = 0,
  INFO = 1,
  WARN = 2,
  ERROR = 3,
}

const LOG_LEVEL_COLORS: Record<LogLevel, string> = {
  [LogLevel.DEBUG]: '\x1b[36m', // Cyan
  [LogLevel.INFO]: '\x1b[32m',  // Green
  [LogLevel.WARN]: '\x1b[33m',  // Yellow
  [LogLevel.ERROR]: '\x1b[31m', // Red
};

const RESET_COLOR = '\x1b[0m';

const AGENT_COLORS: Record<string, string> = {
  'openagent': '\x1b[35m',   // Magenta
  'opencoder': '\x1b[36m',   // Cyan
  'orchestrator': '\x1b[37m', // White
  'contextloader': '\x1b[34m', // Blue
  'promptbuilder': '\x1b[32m', // Green
  'subagentrunner': '\x1b[33m', // Yellow
  'approvalgate': '\x1b[31m', // Red
  'taskplanner': '\x1b[95m',  // Bright Magenta
  'codeanalyzer': '\x1b[94m', // Bright Blue
  'codewriter': '\x1b[92m',   // Bright Green
  'codereviewer': '\x1b[93m', // Bright Yellow
  'testrunner': '\x1b[91m',   // Bright Red
  'debugger': '\x1b[96m',     // Bright Cyan
  'documenter': '\x1b[90m',   // Gray
  'securityreviewer': '\x1b[35m', // Magenta
  'devopsengineer': '\x1b[36m',   // Cyan
};

const FALLBACK_COLORS = [
  '\x1b[36m', '\x1b[32m', '\x1b[33m', '\x1b[31m', '\x1b[35m',
  '\x1b[94m', '\x1b[92m', '\x1b[93m', '\x1b[91m', '\x1b[96m'
];

function getAgentColor(agentName: string): string {
  const lower = agentName.toLowerCase();
  if (AGENT_COLORS[lower]) return AGENT_COLORS[lower];
  const hash = lower.split('').reduce((acc, c) => acc + c.charCodeAt(0), 0);
  return FALLBACK_COLORS[hash % FALLBACK_COLORS.length];
}

export class Logger {
  private level: LogLevel;
  private logDir: string;
  private enableConsole: boolean;
  private enableFile: boolean;

  constructor(options?: {
    level?: LogLevel;
    logDir?: string;
    enableConsole?: boolean;
    enableFile?: boolean;
  }) {
    this.level = options?.level ?? LogLevel.INFO;
    this.logDir = options?.logDir ?? resolve(process.cwd(), '.opencode', 'logs');
    this.enableConsole = options?.enableConsole ?? true;
    this.enableFile = options?.enableFile ?? true;

    if (this.enableFile && !existsSync(this.logDir)) {
      mkdirSync(this.logDir, { recursive: true });
    }
  }

  private formatMessage(level: LogLevel, message: string, data?: unknown, agentName?: string): string {
    const timestamp = new Date().toISOString();
    const levelName = LogLevel[level];
    const agentColor = agentName ? getAgentColor(agentName) : '';
    const resetAgent = agentName ? RESET_COLOR : '';
    const prefix = `[${timestamp}] [${levelName}]`;
    const suffix = data !== undefined ? `\n${JSON.stringify(data, null, 2)}` : '';
    return `${prefix} ${agentColor}${agentName ? `[${agentName}] ` : ''}${RESET_COLOR}${message}${suffix}`;
  }

  private write(level: LogLevel, message: string, data?: unknown, agentName?: string): void {
    if (level < this.level) return;

    const formatted = this.formatMessage(level, message, data, agentName);

    if (this.enableConsole) {
      const color = LOG_LEVEL_COLORS[level];
      console.log(`${color}${formatted}${RESET_COLOR}`);
    }

    if (this.enableFile) {
      const logFile = resolve(this.logDir, `${new Date().toISOString().split('T')[0]}.log`);
      appendFileSync(logFile, formatted + '\n', 'utf-8');
    }
  }

  debug(message: string, data?: unknown, agentName?: string): void {
    this.write(LogLevel.DEBUG, message, data, agentName);
  }

  info(message: string, data?: unknown, agentName?: string): void {
    this.write(LogLevel.INFO, message, data, agentName);
  }

  warn(message: string, data?: unknown, agentName?: string): void {
    this.write(LogLevel.WARN, message, data, agentName);
  }

  error(message: string, data?: unknown, agentName?: string): void {
    this.write(LogLevel.ERROR, message, data, agentName);
  }

  // Specialized logging methods

  logStateTransition(agentName: string, from: AgentState, to: AgentState): void {
    this.info(`[${agentName}] State transition: ${from} → ${to}`);
  }

  logEvent(event: OrchestratorEvent): void {
    this.debug(`[${event.agentName ?? 'orchestrator'}] Event: ${event.type}`, event.data);
  }

  logApprovalRequest(requestId: string, type: string, target: string): void {
    this.info(`Approval requested: [${requestId}] ${type} — ${target}`);
  }

  logApprovalDecision(requestId: string, decision: string): void {
    this.info(`Approval decision: [${requestId}] ${decision}`);
  }

  logToolExecution(toolName: string, args: Record<string, unknown>): void {
    this.debug(`Tool execution: ${toolName}`, args);
  }

  logToolResult(toolName: string, success: boolean, output: string): void {
    if (success) {
      this.debug(`Tool success: ${toolName} — ${output.substring(0, 100)}`);
    } else {
      this.warn(`Tool failure: ${toolName} — ${output}`);
    }
  }

  logDelegation(parentAgent: string, childAgent: string, goal: string): void {
    this.info(`[${parentAgent}] Delegating to ${childAgent}: ${goal.substring(0, 50)}...`);
  }

  logTokenUsage(agentName: string, promptTokens: number, completionTokens: number): void {
    this.debug(`[${agentName}] Token usage: ${promptTokens} prompt + ${completionTokens} completion`);
  }

  logError(error: Error, context?: string): void {
    this.error(`${context ? `[${context}] ` : ''}${error.message}`, error.stack);
  }
}

// Singleton logger instance
let globalLogger: Logger | null = null;

export function getLogger(options?: {
  level?: LogLevel;
  logDir?: string;
  enableConsole?: boolean;
  enableFile?: boolean;
}): Logger {
  if (!globalLogger) {
    globalLogger = new Logger(options);
  }
  return globalLogger;
}

export function resetLogger(): void {
  globalLogger = null;
}
