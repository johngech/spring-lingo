import type { Plugin } from '@opencode-ai/plugin';
import { tool } from '@opencode-ai/plugin';
import { readFileSync, writeFileSync, existsSync, readdirSync, statSync } from 'fs';
import { resolve, join, relative } from 'path';
import { exec } from 'child_process';
import { promisify } from 'util';

const execAsync = promisify(exec);

// Use the zod instance from the tool helper (SDK's zod 4.x)
const z = tool.schema as any;

export const LingoPlugin: Plugin = async ({ project, client, $, directory, worktree }) => {
  await client.app.log({
    body: {
      service: 'lingo-plugin',
      level: 'info',
      message: `Lingo plugin initialized for project: ${project.id}`,
    },
  });

  return {
    tool: {
      // ========================================================================
      // File System Tools
      // ========================================================================

      lingo_read_file: tool({
        description: 'Read the contents of a file from the project',
        args: {
          path: z.string().describe('Path to the file (relative to project root)'),
        },
        async execute(args, context) {
          const fullPath = resolve(worktree, args.path);

          try {
            if (!existsSync(fullPath)) {
              return { output: '', title: `File not found: ${args.path}` };
            }

            const content = readFileSync(fullPath, 'utf-8');
            return {
              title: `Read ${args.path}`,
              output: content,
            };
          } catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            return { output: '', title: `Error reading ${args.path}: ${message}` };
          }
        },
      }),

      lingo_list_files: tool({
        description: 'List files in a directory',
        args: {
          path: z.string().describe('Directory path (relative to project root)'),
        },
        async execute(args, context) {
          const fullPath = resolve(worktree, args.path);

          try {
            if (!existsSync(fullPath)) {
              return { output: '', title: `Directory not found: ${args.path}` };
            }

            const stat = statSync(fullPath);
            if (!stat.isDirectory()) {
              return { output: '', title: `Not a directory: ${args.path}` };
            }

            const entries = readdirSync(fullPath);
            const output = entries.map(entry => {
              const entryPath = join(fullPath, entry);
              try {
                const isDir = statSync(entryPath).isDirectory();
                return `${isDir ? '📁' : '📄'} ${entry}`;
              } catch {
                return `📄 ${entry}`;
              }
            }).join('\n');

            return {
              title: `List ${args.path}`,
              output,
            };
          } catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            return { output: '', title: `Error listing ${args.path}: ${message}` };
          }
        },
      }),

      lingo_search_files: tool({
        description: 'Search for files matching a pattern',
        args: {
          pattern: z.string().describe('Search pattern (filename substring)'),
          path: z.string().optional().describe('Directory to search in'),
        },
        async execute(args, context) {
          const searchPath = args.path ? resolve(worktree, args.path) : worktree;

          try {
            const files = findFilesRecursive(searchPath, args.pattern, worktree);
            const output = files.length > 0
              ? files.join('\n')
              : 'No files found matching pattern';

            return {
              title: `Search: ${args.pattern}`,
              output,
            };
          } catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            return { output: '', title: `Search error: ${message}` };
          }
        },
      }),

      lingo_write_file: tool({
        description: 'Write content to a file',
        args: {
          path: z.string().describe('Path to the file (relative to project root)'),
          content: z.string().describe('Content to write'),
        },
        async execute(args, context) {
          const fullPath = resolve(worktree, args.path);

          try {
            writeFileSync(fullPath, args.content, 'utf-8');
            return {
              title: `Wrote ${args.path}`,
              output: `Successfully wrote ${args.content.length} bytes to ${args.path}`,
            };
          } catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            return { output: '', title: `Error writing ${args.path}: ${message}` };
          }
        },
      }),

      lingo_edit_file: tool({
        description: 'Edit a file by replacing a string with new content',
        args: {
          path: z.string().describe('Path to the file (relative to project root)'),
          oldString: z.string().describe('String to replace'),
          newString: z.string().describe('Replacement string'),
        },
        async execute(args, context) {
          const fullPath = resolve(worktree, args.path);

          try {
            if (!existsSync(fullPath)) {
              return { output: '', title: `File not found: ${args.path}` };
            }

            const oldContent = readFileSync(fullPath, 'utf-8');
            if (!oldContent.includes(args.oldString)) {
              return { output: '', title: `String not found in ${args.path}` };
            }

            const newContent = oldContent.replace(args.oldString, args.newString);
            writeFileSync(fullPath, newContent, 'utf-8');

            return {
              title: `Edited ${args.path}`,
              output: `Successfully edited ${args.path}`,
            };
          } catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            return { output: '', title: `Error editing ${args.path}: ${message}` };
          }
        },
      }),

      // ========================================================================
      // Terminal Tools
      // ========================================================================

      lingo_run_bash: tool({
        description: 'Execute a bash command in the project directory',
        args: {
          command: z.string().describe('Command to execute'),
        },
        async execute(args, context) {
          try {
            const { stdout, stderr } = await execAsync(args.command, {
              cwd: directory,
              maxBuffer: 1024 * 1024 * 10,
              timeout: 300000,
            });

            const output = stdout || stderr || 'Command executed successfully';
            return {
              title: `Run: ${args.command.substring(0, 50)}`,
              output,
            };
          } catch (error: unknown) {
            const execError = error as { stdout?: string; stderr?: string; message?: string };
            const output = execError.stdout || execError.stderr || execError.message || 'Unknown error';
            return {
              output: '',
              title: `Command failed: ${args.command.substring(0, 50)}`,
            };
          }
        },
      }),

      lingo_compile_java: tool({
        description: 'Compile Java code using Gradle',
        args: {},
        async execute(args, context) {
          try {
            const { stdout, stderr } = await execAsync('./gradlew compileJava', {
              cwd: directory,
              maxBuffer: 1024 * 1024 * 10,
              timeout: 300000,
            });

            return {
              title: 'Compile Java',
              output: stdout || 'Compilation successful',
            };
          } catch (error: unknown) {
            const execError = error as { stdout?: string; stderr?: string; message?: string };
            return {
              output: '',
              title: 'Compilation failed',
            };
          }
        },
      }),

      lingo_run_tests: tool({
        description: 'Run tests using Gradle',
        args: {},
        async execute(args, context) {
          try {
            const { stdout, stderr } = await execAsync('./gradlew test', {
              cwd: directory,
              maxBuffer: 1024 * 1024 * 10,
              timeout: 600000,
            });

            return {
              title: 'Run Tests',
              output: stdout || 'Tests passed',
            };
          } catch (error: unknown) {
            const execError = error as { stdout?: string; stderr?: string; message?: string };
            return {
              output: '',
              title: 'Tests failed',
            };
          }
        },
      }),

      lingo_build_project: tool({
        description: 'Build the project using Gradle',
        args: {},
        async execute(args, context) {
          try {
            const { stdout, stderr } = await execAsync('./gradlew build', {
              cwd: directory,
              maxBuffer: 1024 * 1024 * 10,
              timeout: 600000,
            });

            return {
              title: 'Build Project',
              output: stdout || 'Build successful',
            };
          } catch (error: unknown) {
            const execError = error as { stdout?: string; stderr?: string; message?: string };
            return {
              output: '',
              title: 'Build failed',
            };
          }
        },
      }),
    },

    // ========================================================================
    // Event Hooks
    // ========================================================================

    event: async ({ event }) => {
      // Track session events
      if (event.type === 'session.idle') {
        await client.app.log({
          body: {
            service: 'lingo-plugin',
            level: 'info',
            message: `Session completed: ${event.properties?.sessionID}`,
          },
        });
      }
    },

    // ========================================================================
    // Tool Execution Hooks
    // ========================================================================

    'tool.execute.before': async (input, output) => {
      // Log tool executions
      if (input.tool.startsWith('lingo_')) {
        await client.app.log({
          body: {
            service: 'lingo-plugin',
            level: 'debug',
            message: `Tool executing: ${input.tool}`,
            extra: { args: JSON.stringify(output.args) },
          },
        });
      }
    },

    'tool.execute.after': async (input, output) => {
      // Log tool results
      if (input.tool.startsWith('lingo_')) {
        await client.app.log({
          body: {
            service: 'lingo-plugin',
            level: 'debug',
            message: `Tool completed: ${input.tool}`,
            extra: { title: output.title },
          },
        });
      }
    },
  };
};

// ============================================================================
// Helper Functions
// ============================================================================

function findFilesRecursive(dir: string, pattern: string, worktree: string): string[] {
  const results: string[] = [];
  try {
    const entries = readdirSync(dir);
    for (const entry of entries) {
      if (entry.startsWith('.') || entry === 'node_modules') continue;

      const fullPath = join(dir, entry);
      try {
        const stat = statSync(fullPath);
        if (stat.isDirectory()) {
          results.push(...findFilesRecursive(fullPath, pattern, worktree));
        } else if (entry.includes(pattern)) {
          results.push(relative(worktree, fullPath));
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

export default LingoPlugin;
