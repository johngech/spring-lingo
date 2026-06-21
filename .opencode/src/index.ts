#!/usr/bin/env node

import { resolve } from 'path';
import { resolveConfig, getAgentsDir } from './config.js';
import { Orchestrator, type OrchestratorCallbacks } from './orchestrator.js';
import { Logger, LogLevel } from './logger.js';
import type { ToolResult } from './types.js';

// ============================================================================
// CLI Argument Parsing
// ============================================================================

interface CliArgs {
  agent?: string;
  goal?: string;
  approvalMode?: 'strict' | 'auto';
  projectRoot?: string;
  verbose?: boolean;
  listAgents?: boolean;
  help?: boolean;
}

function parseArgs(): CliArgs {
  const args: CliArgs = {};
  const argv = process.argv.slice(2);

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];

    if (arg === '--agent' || arg === '-a') {
      args.agent = argv[++i];
    } else if (arg === '--goal' || arg === '-g') {
      args.goal = argv[++i];
    } else if (arg === '--approval-mode') {
      args.approvalMode = argv[++i] as 'strict' | 'auto';
    } else if (arg === '--project' || arg === '-p') {
      args.projectRoot = argv[++i];
    } else if (arg === '--verbose' || arg === '-v') {
      args.verbose = true;
    } else if (arg === '--list' || arg === '-l') {
      args.listAgents = true;
    } else if (arg === '--help' || arg === '-h') {
      args.help = true;
    } else if (!arg.startsWith('-')) {
      // Positional argument is the goal
      if (!args.goal) {
        args.goal = arg;
      }
    }
  }

  return args;
}

function printHelp(): void {
  console.log(`
Lingo Agent Framework - TypeScript Multi-Agent System for Spring Boot

Usage:
  opencode [options] <goal>

Options:
  --agent, -a <name>         Agent to use (default: openagent)
  --goal, -g <text>          Goal to execute
  --approval-mode <mode>     Approval mode: strict or auto (default: strict)
  --project, -p <path>       Project root directory
  --verbose, -v              Enable verbose logging
  --list, -l                 List available agents
  --help, -h                 Show this help message

Examples:
  opencode "Add a chat module with WebSocket support"
  opencode -a subagents/codereviewer "Review the auth controller"
  opencode --approval-mode auto "Create a new REST endpoint"
  opencode --list

Available Agents:
  openagent                  General coordinator (max 4 files)
  opcoder                    Production development (unlimited files)
  subagents/taskmanager      Task decomposition
  subagents/contextscout     Pattern discovery
  subagents/codereviewer     Code review
  subagents/codebuilder      Build validation
  subagents/openbuilder      Module scaffolding
  subagents/testengineer     Test authoring
  subagents/securityreviewer Security audit
  subagents/devopsengineer   DevOps/Docker/CI
  subagents/docswriter       Documentation
`);
}

// ============================================================================
// Main Entry Point
// ============================================================================

async function main(): Promise<void> {
  const args = parseArgs();

  // Handle help
  if (args.help) {
    printHelp();
    process.exit(0);
  }

  // Initialize logger
  const logger = new Logger({
    level: args.verbose ? LogLevel.DEBUG : LogLevel.INFO,
    enableConsole: true,
    enableFile: true,
  });

  // Resolve configuration
  const config = resolveConfig({
    projectRoot: args.projectRoot ? resolve(args.projectRoot) : undefined,
    approval: {
      mode: args.approvalMode ?? 'strict',
      timeout: 30000,
    },
  });

  logger.info('[Main] Configuration loaded', { projectRoot: config.projectRoot });

  // Handle list agents
  if (args.listAgents) {
    const { ContextLoader } = await import('./context-loader.js');
    const contextLoader = new ContextLoader(config);
    const agents = contextLoader.listAvailableAgents();

    console.log('\nAvailable Agents:');
    console.log('='.repeat(40));
    for (const agent of agents) {
      console.log(`  ${agent}`);
    }
    console.log('');
    process.exit(0);
  }

  // Validate goal
  if (!args.goal) {
    console.error('Error: No goal specified. Use --help for usage information.');
    process.exit(1);
  }

  // Create approval callback for interactive mode
  const approvalCallback = async (requestId: string, description: string): Promise<boolean> => {
    const { default: readline } = await import('readline');
    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
    });

    return new Promise((resolve) => {
      console.log('\n' + '='.repeat(60));
      console.log('APPROVAL REQUIRED');
      console.log('='.repeat(60));
      console.log(`Request ID: ${requestId}`);
      console.log(`Description: ${description}`);
      console.log('\nOptions:');
      console.log('  [y] Approve');
      console.log('  [n] Deny');
      console.log('='.repeat(60));

      rl.question('\nDecision: ', (answer: string) => {
        rl.close();
        const choice = answer.trim().toLowerCase();
        resolve(choice === 'y' || choice === 'yes');
      });
    });
  };

  // Create orchestrator callbacks
  const callbacks: OrchestratorCallbacks = {
    onStateChange: (from, to) => {
      logger.info(`State: ${from} → ${to}`);
    },
    onPlanCreated: (plan) => {
      console.log('\n📋 Execution Plan:');
      console.log('='.repeat(40));
      console.log(`Goal: ${plan.goal}`);
      console.log(`Agent: ${plan.agentName}`);
      console.log(`Steps: ${plan.steps.length}`);
      for (const step of plan.steps) {
        console.log(`  - ${step.description}`);
      }
      console.log('');
    },
    onStepStarted: (stepId, description) => {
      console.log(`\n▶️  Step: ${description}`);
    },
    onStepCompleted: (stepId, result) => {
      console.log(`✅ Completed: ${result.output.substring(0, 100)}`);
    },
    onStepFailed: (stepId, error) => {
      console.error(`❌ Failed: ${error}`);
    },
    onApprovalNeeded: args.approvalMode === 'auto'
      ? undefined
      : approvalCallback,
  };

  // Create and run orchestrator
  const orchestrator = new Orchestrator(config, callbacks);

  console.log(`\n🚀 Starting execution with agent: ${args.agent ?? 'openagent'}`);
  console.log(`📝 Goal: ${args.goal}\n`);

  const result = await orchestrator.execute(args.goal, args.agent);

  // Print final result
  console.log('\n' + '='.repeat(60));
  console.log('EXECUTION RESULT');
  console.log('='.repeat(60));

  if (result.success) {
    console.log('✅ Status: SUCCESS');
    console.log(`\nOutput:\n${result.output}`);
  } else {
    console.log('❌ Status: FAILED');
    console.log(`\nError:\n${result.error}`);
  }

  console.log('='.repeat(60));

  process.exit(result.success ? 0 : 1);
}

// Run if executed directly
if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((error) => {
    console.error('Fatal error:', error);
    process.exit(1);
  });
}

export { main };
