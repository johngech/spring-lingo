import { describe, it, expect, beforeEach } from 'vitest';
import { ApprovalGate } from '../approval-gate.js';
import type { ApprovalRequest } from '../types.js';

describe('ApprovalGate', () => {
  let approvalGate: ApprovalGate;

  beforeEach(() => {
    approvalGate = new ApprovalGate();
  });

  describe('Request Approval', () => {
    it('should create an approval request', async () => {
      // Mock callback to auto-approve
      const gate = new ApprovalGate(async () => 'approved');

      const request = await gate.requestApproval(
        'file-write',
        'test.ts',
        'Write test file'
      );

      expect(request.type).toBe('file-write');
      expect(request.target).toBe('test.ts');
      expect(request.description).toBe('Write test file');
      expect(request.status).toBe('approved');
      expect(request.id).toBeDefined();
    });

    it('should track approval history', async () => {
      const gate = new ApprovalGate(async () => 'approved');

      await gate.requestApproval('file-write', 'file1.ts', 'Write file 1');
      await gate.requestApproval('bash', 'ls', 'List files');

      const history = gate.getApprovalHistory();
      expect(history.length).toBe(2);
      expect(history[0].target).toBe('file1.ts');
      expect(history[1].target).toBe('ls');
    });

    it('should handle denied approvals', async () => {
      const gate = new ApprovalGate(async () => 'denied');

      const request = await gate.requestApproval(
        'file-delete',
        'important.ts',
        'Delete important file'
      );

      expect(request.status).toBe('denied');
    });
  });

  describe('Static Methods', () => {
    it('should detect when approval is required', () => {
      const permissions = { write: 'ask', bash: 'ask', read: 'allow' };

      expect(ApprovalGate.requiresApproval('writeFile', permissions)).toBe(true);
      expect(ApprovalGate.requiresApproval('runBash', permissions)).toBe(true);
      expect(ApprovalGate.requiresApproval('readFile', permissions)).toBe(false);
    });

    it('should generate diff correctly', () => {
      const oldContent = 'line1\nline2\nline3';
      const newContent = 'line1\nmodified\nline3';
      const diff = ApprovalGate.generateDiff(oldContent, newContent, 'test.ts');

      expect(diff).toContain('--- a/test.ts');
      expect(diff).toContain('+++ b/test.ts');
      expect(diff).toContain('-line2');
      expect(diff).toContain('+modified');
    });
  });
});
