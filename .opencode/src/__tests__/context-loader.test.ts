import { describe, it, expect, beforeEach } from 'vitest';
import { ContextLoader } from '../context-loader.js';
import { resolveConfig } from '../config.js';
import type { FrameworkConfig } from '../types.js';

describe('ContextLoader', () => {
  let config: FrameworkConfig;
  let contextLoader: ContextLoader;

  beforeEach(() => {
    config = resolveConfig({
      projectRoot: process.cwd(),
    });
    contextLoader = new ContextLoader(config);
  });

  describe('Agent Persona Loading', () => {
    it('should load openagent persona', () => {
      const persona = contextLoader.loadAgentPersona('openagent');

      expect(persona.name).toBe('openagent');
      expect(persona.mode).toBe('primary');
      expect(persona.systemPrompt).toBeDefined();
      expect(persona.systemPrompt.length).toBeGreaterThan(0);
      expect(persona.permissions).toBeDefined();
    });

    it('should load subagent personas', () => {
      const persona = contextLoader.loadAgentPersona('subagents/taskmanager');

      expect(persona.name).toBe('subagents/taskmanager');
      expect(persona.mode).toBe('subagent');
      expect(persona.systemPrompt).toContain('TaskManager');
    });

    it('should cache loaded personas', () => {
      const persona1 = contextLoader.loadAgentPersona('openagent');
      const persona2 = contextLoader.loadAgentPersona('openagent');

      expect(persona1).toBe(persona2); // Same reference from cache
    });

    it('should throw for non-existent agent', () => {
      expect(() => {
        contextLoader.loadAgentPersona('nonexistent');
      }).toThrow('Agent persona not found');
    });

    it('should list available agents', () => {
      const agents = contextLoader.listAvailableAgents();

      expect(agents.length).toBeGreaterThan(0);
      expect(agents).toContain('openagent');
      expect(agents).toContain('opencoder');
    });
  });

  describe('Project Context', () => {
    it('should load project context', () => {
      const context = contextLoader.loadProjectContext();

      expect(context.name).toBeDefined();
      expect(context.type).toBe('spring-boot');
      expect(context.framework).toBe('spring-boot');
      expect(context.language).toBe('java');
      expect(context.buildTool).toBe('gradle');
    });

    it('should extract conventions from AGENTS.md', () => {
      const context = contextLoader.loadProjectContext();

      // Should have some conventions loaded
      expect(context.conventions).toBeDefined();
      expect(typeof context.conventions).toBe('object');
    });
  });

  describe('Cache Management', () => {
    it('should clear persona cache', () => {
      contextLoader.loadAgentPersona('openagent');
      contextLoader.clearCache();

      // Should reload from file
      const persona = contextLoader.loadAgentPersona('openagent');
      expect(persona).toBeDefined();
    });
  });
});
