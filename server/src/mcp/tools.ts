import { z } from 'zod';
import { zodToJsonSchema } from 'zod-to-json-schema';
import type { FunctionDeclaration } from '@google/genai';

const taskStatusSchema = z.enum(['request', 'progress', 'feedback', 'complete', 'hold']);
const taskPrioritySchema = z.enum(['low', 'normal', 'high', 'urgent']);

export const listProjectsSchema = z.object({
  cursor: z.string().optional().describe('페이지네이션 커서 (기본값: 0)'),
});

export const listBotsSchema = z.object({});

export const getProjectParticipantsSchema = z.object({
  projectId: z.string().describe('프로젝트 ID'),
});

export const listProjectPostsSchema = z.object({
  projectId: z.string().describe('프로젝트 ID'),
  cursor: z.string().optional().describe('페이지네이션 커서'),
});

export const createTaskSchema = z.object({
  projectId: z.string().describe('업무를 등록할 프로젝트 ID'),
  title: z.string().describe('업무 제목'),
  contents: z.string().describe('업무 상세 내용 (PR 리뷰 코멘트, 수정 가이드 등)'),
  status: taskStatusSchema.optional().describe('업무 상태 (기본: request)'),
  priority: taskPrioritySchema.optional().describe('우선순위 (버그는 high/urgent, 리팩토링은 normal)'),
  workers: z.array(z.string()).optional().describe('담당자 ID 목록 (이메일)'),
  startDate: z.string().optional().describe('시작일 YYYYMMDD'),
  endDate: z.string().optional().describe('마감일 YYYYMMDD'),
});

export const createTasksBatchSchema = z.object({
  projectId: z.string().describe('업무를 등록할 프로젝트 ID'),
  tasks: z
    .array(
      z.object({
        title: z.string(),
        contents: z.string(),
        status: taskStatusSchema.optional(),
        priority: taskPrioritySchema.optional(),
        workers: z.array(z.string()).optional(),
        category: z.enum(['bug', 'refactor', 'improvement', 'other']).optional(),
      }),
    )
    .min(1)
    .describe('등록할 업무 목록'),
});

export const updateTaskStatusSchema = z.object({
  projectId: z.string(),
  taskId: z.string(),
  status: taskStatusSchema,
});

export const updateTaskPrioritySchema = z.object({
  projectId: z.string(),
  taskId: z.string(),
  priority: taskPrioritySchema,
});

export const createCommentSchema = z.object({
  postId: z.string().describe('댓글을 달 게시글/업무 ID'),
  contents: z.string().describe('댓글 내용'),
});

export type McpToolName =
  | 'list_projects'
  | 'list_bots'
  | 'get_project_participants'
  | 'list_project_posts'
  | 'create_task'
  | 'create_tasks_batch'
  | 'update_task_status'
  | 'update_task_priority'
  | 'create_comment';

export interface McpToolDefinition {
  name: McpToolName;
  description: string;
  inputSchema: z.ZodTypeAny;
}

export const MCP_TOOLS: McpToolDefinition[] = [
  {
    name: 'list_projects',
    description: 'Flow 프로젝트 목록을 조회합니다. PR 리뷰 업무를 등록할 프로젝트를 찾을 때 사용합니다.',
    inputSchema: listProjectsSchema,
  },
  {
    name: 'list_bots',
    description: 'Flow 알림봇 목록을 조회합니다. 업무 등록에 사용할 봇 ID를 확인할 때 사용합니다.',
    inputSchema: listBotsSchema,
  },
  {
    name: 'get_project_participants',
    description: '특정 프로젝트의 참여자 목록을 조회합니다.',
    inputSchema: getProjectParticipantsSchema,
  },
  {
    name: 'list_project_posts',
    description: '프로젝트 내 게시글/업무 목록을 조회합니다.',
    inputSchema: listProjectPostsSchema,
  },
  {
    name: 'create_task',
    description:
      'Flow 프로젝트에 단일 업무를 등록합니다. PR 리뷰에서 발견된 버그 수정, 리팩토링 항목을 업무로 등록할 때 사용합니다.',
    inputSchema: createTaskSchema,
  },
  {
    name: 'create_tasks_batch',
    description:
      'PR 리뷰 결과에서 추출한 여러 업무를 한 번에 Flow에 등록합니다. 버그/리팩토링 항목을 일괄 등록할 때 사용합니다.',
    inputSchema: createTasksBatchSchema,
  },
  {
    name: 'update_task_status',
    description: '기존 업무의 상태를 변경합니다 (request, progress, feedback, complete, hold).',
    inputSchema: updateTaskStatusSchema,
  },
  {
    name: 'update_task_priority',
    description: '기존 업무의 우선순위를 변경합니다 (low, normal, high, urgent).',
    inputSchema: updateTaskPrioritySchema,
  },
  {
    name: 'create_comment',
    description: '게시글 또는 업무에 댓글을 작성합니다. PR 리뷰 맥락을 업무에 추가할 때 사용합니다.',
    inputSchema: createCommentSchema,
  },
];

function toJsonSchema(schema: z.ZodTypeAny) {
  const jsonSchema = zodToJsonSchema(schema, { target: 'openApi3' }) as Record<string, unknown>;
  delete jsonSchema.$schema;
  return jsonSchema;
}

export function toMcpToolList() {
  return MCP_TOOLS.map((tool) => ({
    name: tool.name,
    description: tool.description,
    inputSchema: toJsonSchema(tool.inputSchema),
  }));
}

export function toGeminiFunctionDeclarations(): FunctionDeclaration[] {
  return MCP_TOOLS.map((tool) => ({
    name: tool.name,
    description: tool.description,
    parametersJsonSchema: toJsonSchema(tool.inputSchema),
  }));
}

export function getToolByName(name: string): McpToolDefinition | undefined {
  return MCP_TOOLS.find((tool) => tool.name === name);
}
