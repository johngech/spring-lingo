import { readFileSync, writeFileSync, existsSync, readdirSync, statSync } from 'fs';
import { resolve, join, relative } from 'path';
import type { ToolResult } from './types.js';
import { ApprovalGate } from './approval-gate.js';
import { getLogger } from './logger.js';

const logger = getLogger();

export interface FilesystemToolsOptions {
  projectRoot: string;
  approvalGate: ApprovalGate;
}

export class FilesystemTools {
  private projectRoot: string;
  private approvalGate: ApprovalGate;

  constructor(options: FilesystemToolsOptions) {
    this.projectRoot = options.projectRoot;
    this.approvalGate = options.approvalGate;
  }

  /**
   * Read a file's contents
   */
  async readFile(path: string): Promise<ToolResult> {
    const fullPath = this.resolvePath(path);

    try {
      if (!existsSync(fullPath)) {
        return { success: false, output: '', error: `File not found: ${path}` };
      }

      const content = readFileSync(fullPath, 'utf-8');
      logger.logToolExecution('readFile', { path });
      return { success: true, output: content };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      logger.logToolResult('readFile', false, errorMessage);
      return { success: false, output: '', error: errorMessage };
    }
  }

  /**
   * List files in a directory
   */
  async listFiles(path: string): Promise<ToolResult> {
    const fullPath = this.resolvePath(path);

    try {
      if (!existsSync(fullPath)) {
        return { success: false, output: '', error: `Directory not found: ${path}` };
      }

      const stat = statSync(fullPath);
      if (!stat.isDirectory()) {
        return { success: false, output: '', error: `Not a directory: ${path}` };
      }

      const entries = readdirSync(fullPath);
      const output = entries.map(entry => {
        const entryPath = join(fullPath, entry);
        const isDir = statSync(entryPath).isDirectory();
        return `${isDir ? '📁' : '📄'} ${entry}`;
      }).join('\n');

      logger.logToolExecution('listFiles', { path });
      return { success: true, output };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      logger.logToolResult('listFiles', false, errorMessage);
      return { success: false, output: '', error: errorMessage };
    }
  }

  /**
   * Search for files matching a pattern (simple implementation)
   */
  async searchFiles(pattern: string, path?: string): Promise<ToolResult> {
    try {
      const searchPath = path ? this.resolvePath(path) : this.projectRoot;
      const files = this.findFilesRecursive(searchPath, pattern);

      const output = files.length > 0
        ? files.map(f => relative(this.projectRoot, f)).join('\n')
        : 'No files found matching pattern';

      logger.logToolExecution('searchFiles', { pattern, path, results: files.length });
      return { success: true, output };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      logger.logToolResult('searchFiles', false, errorMessage);
      return { success: false, output: '', error: errorMessage };
    }
  }

  /**
   * Simple recursive file finder
   */
  private findFilesRecursive(dir: string, pattern: string): string[] {
    const results: string[] = [];
    try {
      const entries = readdirSync(dir);
      for (const entry of entries) {
        const fullPath = join(dir, entry);
        try {
          const stat = statSync(fullPath);
          if (stat.isDirectory()) {
            if (!entry.startsWith('.') && entry !== 'node_modules') {
              results.push(...this.findFilesRecursive(fullPath, pattern));
            }
          } else if (entry.includes(pattern) || this.matchGlob(entry, pattern)) {
            results.push(fullPath);
          }
        } catch {
          // Skip inaccessible files
        }
      }
    } catch {
      // Skip inaccessible directories
    }
    return results;
  }

  /**
   * Simple glob pattern matching
   */
  private matchGlob(filename: string, pattern: string): boolean {
    const regex = new RegExp(
      '^' + pattern.replace(/\./g, '\\.').replace(/\*/g, '.*').replace(/\?/g, '.') + '$'
    );
    return regex.test(filename);
  }

  /**
   * Write content to a file (requires approval)
   */
  async writeFile(path: string, content: string): Promise<ToolResult> {
    const fullPath = this.resolvePath(path);

    try {
      // Request approval
      const approval = await this.approvalGate.requestApproval(
        'file-write',
        path,
        `Write content to ${path}`,
        {
          diff: existsSync(fullPath)
            ? ApprovalGate.generateDiff(readFileSync(fullPath, 'utf-8'), content, path)
            : `New file: ${path}`,
        }
      );

      if (approval.status === 'denied') {
        return { success: false, output: '', error: 'Write operation denied by user' };
      }

      const finalContent = approval.modifiedContent ?? content;
      writeFileSync(fullPath, finalContent, 'utf-8');

      logger.logToolExecution('writeFile', { path, bytes: finalContent.length });
      return { success: true, output: `Successfully wrote ${finalContent.length} bytes to ${path}` };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      logger.logToolResult('writeFile', false, errorMessage);
      return { success: false, output: '', error: errorMessage };
    }
  }

  /**
   * Edit a file with string replacement (requires approval)
   */
  async editFile(path: string, oldString: string, newString: string): Promise<ToolResult> {
    const fullPath = this.resolvePath(path);

    try {
      if (!existsSync(fullPath)) {
        return { success: false, output: '', error: `File not found: ${path}` };
      }

      const oldContent = readFileSync(fullPath, 'utf-8');
      if (!oldContent.includes(oldString)) {
        return { success: false, output: '', error: `String not found in ${path}` };
      }

      const newContent = oldContent.replace(oldString, newString);

      // Request approval
      const approval = await this.approvalGate.requestApproval(
        'file-edit',
        path,
        `Edit ${path}`,
        {
          diff: ApprovalGate.generateDiff(oldContent, newContent, path),
        }
      );

      if (approval.status === 'denied') {
        return { success: false, output: '', error: 'Edit operation denied by user' };
      }

      const finalContent = approval.modifiedContent ?? newContent;
      writeFileSync(fullPath, finalContent, 'utf-8');

      logger.logToolExecution('editFile', { path });
      return { success: true, output: `Successfully edited ${path}` };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      logger.logToolResult('editFile', false, errorMessage);
      return { success: false, output: '', error: errorMessage };
    }
  }

  /**
   * Resolve a path relative to project root
   */
  private resolvePath(path: string): string {
    if (path.startsWith('/')) {
      return path;
    }
    return resolve(this.projectRoot, path);
  }
}
