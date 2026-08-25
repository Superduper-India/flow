import {
  createComment,
  createTaskViaBot,
  createTaskViaProject,
  getFlowDefaults,
  getProjectParticipants,
  listBots,
  listProjectPosts,
  listProjects,
  updateTaskPriority,
  updateTaskStatus,
} from '../flow/client.js';
import {
  createCommentSchema,
  createTaskSchema,
  createTasksBatchSchema,
  getProjectParticipantsSchema,
  listBotsSchema,
  listProjectPostsSchema,
  listProjectsSchema,
  updateTaskPrioritySchema,
  updateTaskStatusSchema,
  type McpToolName,
} from './tools.js';

function formatResult(data: unknown) {
  return {
    content: [
      {
        type: 'text' as const,
        text: JSON.stringify(data, null, 2),
      },
    ],
  };
}

function inferPriority(category?: string, priority?: string) {
  if (priority) return priority;
  if (category === 'bug') return 'high';
  if (category === 'refactor') return 'normal';
  return 'normal';
}

async function createTaskWithFallback(input: {
  projectId: string;
  title: string;
  contents: string;
  status?: string;
  priority?: string;
  workers?: string[];
}) {
  const { botId } = getFlowDefaults();

  if (botId) {
    const result = await createTaskViaBot({ botId, ...input });
    if (result.ok) return result;
  }

  return createTaskViaProject(input);
}

export async function executeMcpTool(name: McpToolName, args: unknown) {
  switch (name) {
    case 'list_projects': {
      const input = listProjectsSchema.parse(args);
      const result = await listProjects(input.cursor);
      return formatResult(result);
    }

    case 'list_bots': {
      listBotsSchema.parse(args);
      const result = await listBots();
      return formatResult(result);
    }

    case 'get_project_participants': {
      const input = getProjectParticipantsSchema.parse(args);
      const result = await getProjectParticipants(input.projectId);
      return formatResult(result);
    }

    case 'list_project_posts': {
      const input = listProjectPostsSchema.parse(args);
      const result = await listProjectPosts(input.projectId, input.cursor);
      return formatResult(result);
    }

    case 'create_task': {
      const input = createTaskSchema.parse(args);
      const result = await createTaskWithFallback(input);
      return formatResult(result);
    }

    case 'create_tasks_batch': {
      const input = createTasksBatchSchema.parse(args);
      const results = [];

      for (const task of input.tasks) {
        const result = await createTaskWithFallback({
          projectId: input.projectId,
          title: task.title,
          contents: task.contents,
          status: task.status ?? 'request',
          priority: inferPriority(task.category, task.priority),
          workers: task.workers,
        });
        results.push({
          title: task.title,
          ok: result.ok,
          status: result.status,
          data: result.data,
        });
      }

      return formatResult({
        total: results.length,
        succeeded: results.filter((r) => r.ok).length,
        results,
      });
    }

    case 'update_task_status': {
      const input = updateTaskStatusSchema.parse(args);
      const result = await updateTaskStatus(input);
      return formatResult(result);
    }

    case 'update_task_priority': {
      const input = updateTaskPrioritySchema.parse(args);
      const result = await updateTaskPriority(input);
      return formatResult(result);
    }

    case 'create_comment': {
      const input = createCommentSchema.parse(args);
      const result = await createComment(input);
      return formatResult(result);
    }

    default:
      throw new Error(`Unknown tool: ${name}`);
  }
}

export async function executeMcpToolRaw(name: string, args: unknown) {
  return executeMcpTool(name as McpToolName, args);
}
