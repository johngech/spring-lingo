import { z } from 'zod';

// ============================================================================
// Agent Persona Types
// ============================================================================

export const PermissionSchema = z.object({
  bash: z.enum(['allow', 'deny', 'ask']).default('deny'),
  read: z.enum(['allow', 'deny', 'ask']).default('allow'),
  grep: z.enum(['allow', 'deny', 'ask']).default('allow'),
  write: z.enum(['allow', 'deny', 'ask']).default('ask'),
  delegate: z.enum(['allow', 'deny', 'ask']).default('deny'),
  task: z.enum(['allow', 'deny', 'ask']).default('deny'),
  todowrite: z.enum(['allow', 'deny', 'ask']).default('deny'),
  lsp: z.enum(['allow', 'deny', 'ask']).default('deny'),
  skill: z.enum(['allow', 'deny', 'ask']).default('deny'),
});

export type Permission = z.infer<typeof PermissionSchema>;

export const AgentModeSchema = z.enum(['primary', 'subagent', 'all']);
export type AgentMode = z.infer<typeof AgentModeSchema>;

export const AgentPersonaSchema = z.object({
  name: z.string(),
  description: z.string(),
  mode: AgentModeSchema,
  permissions: PermissionSchema,
  systemPrompt: z.string(),
  filePath: z.string().optional(),
});

export type AgentPersona = z.infer<typeof AgentPersonaSchema>;

// ============================================================================
// State Machine Types
// ============================================================================

export const AgentStateSchema = z.enum([
  'IDLE',
  'ANALYZING',
  'PLANNING',
  'AWAITING_APPROVAL',
  'EXECUTING',
  'VALIDATING',
  'COMPLETE',
  'FAILED',
]);

export type AgentState = z.infer<typeof AgentStateSchema>;

// ============================================================================
// LLM Types
// ============================================================================

export const LlmRoleSchema = z.enum(['system', 'user', 'assistant', 'tool']);
export type LlmRole = z.infer<typeof LlmRoleSchema>;

export const LlmMessageSchema = z.object({
  role: LlmRoleSchema,
  content: z.string(),
  toolCallId: z.string().optional(),
  toolCalls: z.array(z.object({
    id: z.string(),
    type: z.literal('function'),
    function: z.object({
      name: z.string(),
      arguments: z.string(),
    }),
  })).optional(),
});

export type LlmMessage = z.infer<typeof LlmMessageSchema>;

export const ToolParameterSchema = z.object({
  type: z.literal('object'),
  properties: z.record(z.object({
    type: z.string(),
    description: z.string().optional(),
    enum: z.array(z.string()).optional(),
  })),
  required: z.array(z.string()).optional(),
});

export type ToolParameter = z.infer<typeof ToolParameterSchema>;

export const ToolDefinitionSchema = z.object({
  type: z.literal('function'),
  function: z.object({
    name: z.string(),
    description: z.string(),
    parameters: ToolParameterSchema,
  }),
});

export type ToolDefinition = z.infer<typeof ToolDefinitionSchema>;

export const LlmResponseSchema = z.object({
  content: z.string().nullable().optional(),
  toolCalls: z.array(z.object({
    id: z.string(),
    type: z.literal('function'),
    function: z.object({
      name: z.string(),
      arguments: z.string(),
    }),
  })).optional(),
  finishReason: z.string().optional(),
  usage: z.object({
    promptTokens: z.number(),
    completionTokens: z.number(),
    totalTokens: z.number(),
  }).optional(),
});

export type LlmResponse = z.infer<typeof LlmResponseSchema>;

// ============================================================================
// Tool Execution Types
// ============================================================================

export const ApprovalTypeSchema = z.enum([
  'file-write',
  'file-edit',
  'file-delete',
  'bash',
  'delegate',
]);

export type ApprovalType = z.infer<typeof ApprovalTypeSchema>;

export const ApprovalStatusSchema = z.enum([
  'pending',
  'approved',
  'denied',
  'modified',
]);

export type ApprovalStatus = z.infer<typeof ApprovalStatusSchema>;

export const ApprovalRequestSchema = z.object({
  id: z.string(),
  type: ApprovalTypeSchema,
  target: z.string(),
  description: z.string(),
  diff: z.string().optional(),
  command: z.string().optional(),
  status: ApprovalStatusSchema.default('pending'),
  modifiedContent: z.string().optional(),
  timestamp: z.date(),
});

export type ApprovalRequest = z.infer<typeof ApprovalRequestSchema>;

export const ToolResultSchema = z.object({
  success: z.boolean(),
  output: z.string(),
  error: z.string().optional(),
  requiresApproval: z.boolean().default(false).optional(),
  approvalId: z.string().optional(),
});

export type ToolResult = z.infer<typeof ToolResultSchema>;

// ============================================================================
// Task & Planning Types
// ============================================================================

export const TaskStepSchema = z.object({
  id: z.string(),
  description: z.string(),
  toolName: z.string().optional(),
  toolArgs: z.record(z.unknown()).optional(),
  dependsOn: z.array(z.string()).optional(),
  status: z.enum(['pending', 'in_progress', 'completed', 'failed', 'skipped']).default('pending'),
  result: ToolResultSchema.optional(),
});

export type TaskStep = z.infer<typeof TaskStepSchema>;

export const TaskPlanSchema = z.object({
  id: z.string(),
  goal: z.string(),
  agentName: z.string(),
  steps: z.array(TaskStepSchema),
  createdAt: z.date(),
  completedAt: z.date().optional(),
});

export type TaskPlan = z.infer<typeof TaskPlanSchema>;

// ============================================================================
// Orchestrator Event Types
// ============================================================================

export const EventTypeSchema = z.enum([
  'state_changed',
  'plan_created',
  'step_started',
  'step_completed',
  'step_failed',
  'approval_requested',
  'approval_resolved',
  'delegation_started',
  'delegation_completed',
  'error',
  'token_usage',
]);

export type EventType = z.infer<typeof EventTypeSchema>;

export const OrchestratorEventSchema = z.object({
  type: EventTypeSchema,
  timestamp: z.date(),
  data: z.record(z.unknown()),
  agentName: z.string().optional(),
  planId: z.string().optional(),
  stepId: z.string().optional(),
});

export type OrchestratorEvent = z.infer<typeof OrchestratorEventSchema>;

// ============================================================================
// Configuration Types
// ============================================================================

export const FrameworkConfigSchema = z.object({
  projectRoot: z.string(),
  agentsDir: z.string().default('.agents'),
  contextDir: z.string().default('.context'),
  llm: z.object({
    apiKey: z.string().optional(),
    baseUrl: z.string().optional(),
    maxTokens: z.number().default(4096),
    temperature: z.number().default(0.7),
  }),
  approval: z.object({
    mode: z.enum(['strict', 'auto']).default('strict'),
    timeout: z.number().default(30000),
  }),
  orchestrator: z.object({
    maxDelegationDepth: z.number().default(3),
    maxRetries: z.number().default(3),
    validationEnabled: z.boolean().default(true),
  }),
});

export type FrameworkConfig = z.infer<typeof FrameworkConfigSchema>;

// ============================================================================
// Context Types
// ============================================================================

export const ProjectContextSchema = z.object({
  name: z.string(),
  type: z.string(),
  buildTool: z.enum(['gradle', 'maven']),
  language: z.string().default('java'),
  framework: z.string().default('spring-boot'),
  conventions: z.record(z.string()).optional(),
  relevantFiles: z.array(z.string()).optional(),
});

export type ProjectContext = z.infer<typeof ProjectContextSchema>;
