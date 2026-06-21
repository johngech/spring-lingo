import { randomUUID } from 'crypto';
import type { ApprovalRequest, ApprovalType, ApprovalStatus } from './types.js';
import { getLogger } from './logger.js';

const logger = getLogger();

export type ApprovalCallback = (request: ApprovalRequest) => Promise<ApprovalStatus>;

export class ApprovalGate {
  private pendingApprovals: Map<string, ApprovalRequest> = new Map();
  private approvalCallback: ApprovalCallback | null = null;
  private approvalHistory: ApprovalRequest[] = [];

  constructor(callback?: ApprovalCallback) {
    this.approvalCallback = callback ?? null;
  }

  /**
   * Request approval for a mutation
   */
  async requestApproval(
    type: ApprovalType,
    target: string,
    description: string,
    options?: {
      diff?: string;
      command?: string;
    }
  ): Promise<ApprovalRequest> {
    const request: ApprovalRequest = {
      id: randomUUID(),
      type,
      target,
      description,
      diff: options?.diff,
      command: options?.command,
      status: 'pending',
      timestamp: new Date(),
    };

    this.pendingApprovals.set(request.id, request);
    logger.logApprovalRequest(request.id, type, target);

    // If callback is provided, use it
    if (this.approvalCallback) {
      const decision = await this.approvalCallback(request);
      request.status = decision;
      this.approvalHistory.push(request);
      this.pendingApprovals.delete(request.id);
      logger.logApprovalDecision(request.id, decision);
      return request;
    }

    // Otherwise, present to CLI
    const decision = await this.presentToCli(request);
    request.status = decision.status;
    request.modifiedContent = decision.modifiedContent;
    this.approvalHistory.push(request);
    this.pendingApprovals.delete(request.id);
    logger.logApprovalDecision(request.id, decision.status);

    return request;
  }

  /**
   * Present approval request to CLI
   */
  private async presentToCli(
    request: ApprovalRequest
  ): Promise<{ status: ApprovalStatus; modifiedContent?: string }> {
    const { default: readline } = await import('readline');
    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
    });

    return new Promise((resolve) => {
      console.log('\n' + '='.repeat(60));
      console.log('APPROVAL REQUIRED');
      console.log('='.repeat(60));
      console.log(`Type: ${request.type}`);
      console.log(`Target: ${request.target}`);
      console.log(`Description: ${request.description}`);

      if (request.diff) {
        console.log('\nDiff:');
        console.log(request.diff);
      }

      if (request.command) {
        console.log(`\nCommand: ${request.command}`);
      }

      console.log('\nOptions:');
      console.log('  [y] Approve');
      console.log('  [n] Deny');
      console.log('  [m] Modify (for file writes)');
      console.log('='.repeat(60));

      rl.question('\nDecision: ', (answer: string) => {
        rl.close();
        const choice = answer.trim().toLowerCase();

        if (choice === 'y' || choice === 'yes') {
          resolve({ status: 'approved' });
        } else if (choice === 'm' && request.type === 'file-write') {
          // For file writes, allow modification
          rl.question('Enter modified content (or press Enter to approve original): ', (modified: string) => {
            if (modified.trim()) {
              resolve({ status: 'modified', modifiedContent: modified });
            } else {
              resolve({ status: 'approved' });
            }
          });
        } else {
          resolve({ status: 'denied' });
        }
      });
    });
  }

  /**
   * Get pending approval by ID
   */
  getPendingApproval(id: string): ApprovalRequest | undefined {
    return this.pendingApprovals.get(id);
  }

  /**
   * Get all pending approvals
   */
  getAllPendingApprovals(): ApprovalRequest[] {
    return Array.from(this.pendingApprovals.values());
  }

  /**
   * Get approval history
   */
  getApprovalHistory(): ApprovalRequest[] {
    return [...this.approvalHistory];
  }

  /**
   * Check if a specific operation requires approval
   */
  static requiresApproval(
    toolName: string,
    permissions: Record<string, string>
  ): boolean {
    const permissionMap: Record<string, string> = {
      writeFile: 'write',
      editFile: 'write',
      runBash: 'bash',
      callSubagent: 'delegate',
    };

    const permissionKey = permissionMap[toolName];
    if (!permissionKey) {
      return false;
    }

    return permissions[permissionKey] === 'ask';
  }

  /**
   * Generate diff for file edit
   */
  static generateDiff(oldContent: string, newContent: string, filePath: string): string {
    const oldLines = oldContent.split('\n');
    const newLines = newContent.split('\n');
    const diff: string[] = [];

    diff.push(`--- a/${filePath}`);
    diff.push(`+++ b/${filePath}`);

    // Simple line-by-line diff
    const maxLines = Math.max(oldLines.length, newLines.length);
    for (let i = 0; i < maxLines; i++) {
      if (i >= oldLines.length) {
        diff.push(`+${newLines[i]}`);
      } else if (i >= newLines.length) {
        diff.push(`-${oldLines[i]}`);
      } else if (oldLines[i] !== newLines[i]) {
        diff.push(`-${oldLines[i]}`);
        diff.push(`+${newLines[i]}`);
      }
    }

    return diff.join('\n');
  }
}
