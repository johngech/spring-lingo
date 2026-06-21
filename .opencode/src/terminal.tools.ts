import { exec, spawn } from 'child_process';
import { promisify } from 'util';
import type { ToolResult, FrameworkConfig } from './types.js';
import { ApprovalGate } from './approval-gate.js';
import { getLogger } from './logger.js';

const logger = getLogger();
const execAsync = promisify(exec);

export interface TerminalToolsOptions {
  config: FrameworkConfig;
  approvalGate: ApprovalGate;
}

export class TerminalTools {
  private config: FrameworkConfig;
  private approvalGate: ApprovalGate;

  constructor(options: TerminalToolsOptions) {
    this.config = options.config;
    this.approvalGate = options.approvalGate;
  }

  /**
   * Run a bash command (requires approval)
   */
  async runBash(command: string): Promise<ToolResult> {
    try {
      // Request approval
      const approval = await this.approvalGate.requestApproval(
        'bash',
        command,
        `Execute command: ${command}`,
        { command }
      );

      if (approval.status === 'denied') {
        return { success: false, output: '', error: 'Command execution denied by user' };
      }

      const { stdout, stderr } = await execAsync(command, {
        cwd: this.config.projectRoot,
        maxBuffer: 1024 * 1024 * 10, // 10MB buffer
        timeout: 300000, // 5 minutes timeout
      });

      const output = stdout || stderr;
      logger.logToolExecution('runBash', { command, exitCode: 0 });
      return { success: true, output };
    } catch (error: unknown) {
      const execError = error as { stdout?: string; stderr?: string; message?: string };
      const output = execError.stdout || execError.stderr || execError.message || 'Unknown error';
      logger.logToolResult('runBash', false, output);
      return { success: false, output: '', error: output };
    }
  }

  /**
   * Run a Gradle command (requires approval)
   */
  async runGradle(task: string): Promise<ToolResult> {
    const command = `./gradlew ${task}`;
    return this.runBash(command);
  }

  /**
   * Run a Maven command (requires approval)
   */
  async runMaven(goal: string): Promise<ToolResult> {
    const command = `./mvnw ${goal}`;
    return this.runBash(command);
  }

  /**
   * Compile Java code
   */
  async compileJava(): Promise<ToolResult> {
    logger.info('[TerminalTools] Compiling Java code...');
    return this.runGradle('compileJava');
  }

  /**
   * Run tests
   */
  async runTests(): Promise<ToolResult> {
    logger.info('[TerminalTools] Running tests...');
    return this.runGradle('test');
  }

  /**
   * Build the project
   */
  async build(): Promise<ToolResult> {
    logger.info('[TerminalTools] Building project...');
    return this.runGradle('build');
  }

  /**
   * Run Flyway migrations
   */
  async flywayMigrate(): Promise<ToolResult> {
    logger.info('[TerminalTools] Running Flyway migrations...');
    return this.runGradle('flywayMigrate');
  }

  /**
   * Clean build artifacts
   */
  async clean(): Promise<ToolResult> {
    logger.info('[TerminalTools] Cleaning build artifacts...');
    return this.runGradle('clean');
  }

  /**
   * Check if a command is safe to run
   */
  static isSafeCommand(command: string): boolean {
    const dangerousPatterns = [
      /rm\s+-rf\s+\//, // Recursive delete from root
      /sudo/, // Sudo commands
      /chmod\s+777/, // Dangerous permissions
      /curl.*\|\s*sh/, // Pipe to shell
      /wget.*\|\s*sh/, // Pipe to shell
      /eval\s/, // Eval
      />\/dev\/sd/, // Write to disk
    ];

    return !dangerousPatterns.some(pattern => pattern.test(command));
  }

  /**
   * Validate command before execution
   */
  validateCommand(command: string): { valid: boolean; reason?: string } {
    if (!TerminalTools.isSafeCommand(command)) {
      return {
        valid: false,
        reason: 'Command contains potentially dangerous patterns',
      };
    }

    // Check for Gradle wrapper existence
    if (command.startsWith('./gradlew')) {
      const { existsSync } = require('fs');
      const wrapperPath = `${this.config.projectRoot}/gradlew`;
      if (!existsSync(wrapperPath)) {
        return {
          valid: false,
          reason: 'Gradle wrapper not found',
        };
      }
    }

    return { valid: true };
  }
}
