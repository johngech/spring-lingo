import { describe, it, expect, beforeEach } from 'vitest';
import { Orchestrator } from '../orchestrator.js';
import { resolveConfig } from '../config.js';
import type { FrameworkConfig, ToolResult } from '../types.js';

describe('Orchestrator', () => {
  let config: FrameworkConfig;

  beforeEach(() => {
    config = resolveConfig({
      projectRoot: process.cwd(),
      approval: {
        mode: 'auto', // Auto-approve for tests
        timeout: 5000,
      },
    });
  });

  describe('State Machine', () => {
    it('should start in IDLE state', () => {
      const orchestrator = new Orchestrator(config);
      expect(orchestrator.getState()).toBe('IDLE');
    });

    it('should transition through states on execution', async () => {
      const stateTransitions: string[] = [];
      const orchestrator = new Orchestrator(config, {
        onStateChange: (from, to) => {
          stateTransitions.push(`${from}→${to}`);
        },
      });

      await orchestrator.execute('Test goal', 'openagent');

      expect(stateTransitions).toContain('IDLE→ANALYZING');
      expect(stateTransitions).toContain('ANALYZING→PLANNING');
      expect(stateTransitions).toContain('PLANNING→AWAITING_APPROVAL');
      expect(stateTransitions).toContain('AWAITING_APPROVAL→EXECUTING');
    });

    it('should complete execution successfully', async () => {
      const orchestrator = new Orchestrator(config);
      const result = await orchestrator.execute('Test goal', 'openagent');

      expect(result.success).toBe(true);
      expect(orchestrator.getState()).toBe('COMPLETE');
    });

    it('should handle delegation depth limit', async () => {
      const deepConfig = resolveConfig({
        projectRoot: process.cwd(),
        orchestrator: {
          maxDelegationDepth: 0,
          maxRetries: 3,
          validationEnabled: false,
        },
        approval: {
          mode: 'auto',
          timeout: 5000,
        },
      });

      const orchestrator = new Orchestrator(deepConfig);
      const result = await orchestrator.execute('Test goal', 'openagent');

      expect(result.success).toBe(false);
      expect(result.error).toContain('Maximum delegation depth');
    });
  });

  describe('Tool Definitions', () => {
    it('should return tools based on agent permissions', () => {
      const orchestrator = new Orchestrator(config);

      // Mock loading an agent
      const tools = orchestrator.getToolDefinitions();

      // Should return an array (empty until agent is loaded)
      expect(Array.isArray(tools)).toBe(true);
    });
  });

  describe('Events', () => {
    it('should track events during execution', async () => {
      const orchestrator = new Orchestrator(config);
      await orchestrator.execute('Test goal', 'openagent');

      const events = orchestrator.getEvents();
      expect(events.length).toBeGreaterThan(0);

      // Should have state change events
      const stateEvents = events.filter(e => e.type === 'state_changed');
      expect(stateEvents.length).toBeGreaterThan(0);
    });
  });
});
