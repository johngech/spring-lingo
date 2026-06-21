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

  private formatMessage(level: LogLevel, message: string, data?: unknown): string {
    const timestamp = new Date().toISOString();
    const levelName = LogLevel[level];
    const prefix = `[${timestamp}] [${levelName}]`;
    const suffix = data !== undefined ? `\n${JSON.stringify(data, null, 2)}` : '';
    return `${prefix} ${message}${suffix}`;
  }

  private write(level: LogLevel, message: string, data?: unknown): void {
    if (level < this.level) return;

    const formatted = this.formatMessage(level, message, data);

    if (this.enableConsole) {
      const color = LOG_LEVEL_COLORS[level];
      console.log(`${color}${formatted}${RESET_COLOR}`);
    }

    if (this.enableFile) {
      const logFile = resolve(this.logDir, `${new Date().toISOString().split('T')[0]}.log`);
      appendFileSync(logFile, formatted + '\n', 'utf-8');
    }
  }

  debug(message: string, data?: unknown): void {
    this.write(LogLevel.DEBUG, message, data);
  }

  info(message: string, data?: unknown): void {
    this.write(LogLevel.INFO, message, data);
  }

  warn(message: string, data?: unknown): void {
    this.write(LogLevel.WARN, message, data);
  }

  error(message: string, data?: unknown): void {
    this.write(LogLevel.ERROR, message, data);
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
