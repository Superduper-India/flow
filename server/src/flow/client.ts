import type { FlowApiResult, FlowRequestOptions } from './types.js';

function getConfig() {
  const apiKey = process.env.FLOW_API_KEY;
  if (!apiKey) {
    throw new Error('FLOW_API_KEY 환경변수가 필요합니다.');
  }

  return {
    apiKey,
    baseUrl: process.env.FLOW_API_BASE_URL ?? 'https://api.flow.team',
    registerId: process.env.FLOW_REGISTER_ID,
    botId: process.env.FLOW_BOT_ID,
    defaultProjectId: process.env.FLOW_DEFAULT_PROJECT_ID,
  };
}

function applyPathParams(path: string, params: Record<string, string | number> = {}) {
  return path.replace(/\{([^}]+)\}/g, (_match, name: string) => {
    const value = params[name];
    if (value === undefined || value === null) {
      throw new Error(`Missing path parameter: ${name}`);
    }
    return encodeURIComponent(String(value));
  });
}

function appendQuery(url: URL, query: FlowRequestOptions['query'] = {}) {
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value === undefined || value === null) continue;
    url.searchParams.set(key, String(value));
  }
}

async function parseResponse(response: Response) {
  const text = await response.text();
  if (!text) return null;

  try {
    return JSON.parse(text) as unknown;
  } catch {
    return text;
  }
}

export async function callFlow<T = unknown>(
  options: FlowRequestOptions,
): Promise<FlowApiResult<T>> {
  const { apiKey, baseUrl } = getConfig();
  const url = new URL(applyPathParams(options.path, options.pathParams), baseUrl);
  appendQuery(url, options.query);

  const headers: Record<string, string> = {
    Accept: 'application/json',
    'x-flow-api-key': apiKey,
  };

  const init: RequestInit = {
    method: options.method,
    headers,
  };

  if (options.body !== undefined && options.method !== 'GET') {
    headers['Content-Type'] = 'application/json';
    init.body = JSON.stringify(options.body);
  }

  const response = await fetch(url, init);
  const data = (await parseResponse(response)) as T;

  return {
    ok: response.ok,
    status: response.status,
    data,
  };
}

export function getFlowDefaults() {
  return getConfig();
}

export async function listProjects(cursor = '0') {
  return callFlow({
    method: 'GET',
    path: '/v1/projects',
    query: { cursor },
  });
}

export async function getProjectParticipants(projectId: string) {
  return callFlow({
    method: 'GET',
    path: '/v1/projects/{projectId}/participants',
    pathParams: { projectId },
  });
}

export async function getProjectStatusColumns(projectId: string) {
  return callFlow({
    method: 'GET',
    path: '/v1/projects/{projectId}/columns/status',
    pathParams: { projectId },
  });
}

export async function listBots() {
  return callFlow({
    method: 'GET',
    path: '/v1/bots',
  });
}

export async function listProjectPosts(projectId: string, cursor = '0') {
  return callFlow({
    method: 'GET',
    path: '/v1/posts/projects/{projectId}',
    pathParams: { projectId },
    query: { cursor },
  });
}

export async function createTaskViaBot(input: {
  botId: string;
  projectId: string;
  title: string;
  contents: string;
  status?: string;
  priority?: string;
  registerId?: string;
  workers?: string[];
  startDate?: string;
  endDate?: string;
}) {
  const { registerId } = getConfig();

  return callFlow({
    method: 'POST',
    path: '/v1/bots/{botId}/tasks',
    pathParams: { botId: input.botId },
    body: {
      registerId: input.registerId ?? registerId,
      projectId: input.projectId,
      title: input.title,
      contents: input.contents,
      status: input.status ?? 'request',
      priority: input.priority ?? 'normal',
      ...(input.workers?.length ? { workers: input.workers } : {}),
      ...(input.startDate ? { startDate: input.startDate } : {}),
      ...(input.endDate ? { endDate: input.endDate } : {}),
    },
  });
}

export async function createTaskViaProject(input: {
  projectId: string;
  title: string;
  contents: string;
  status?: string;
  priority?: string;
  registerId?: string;
  workers?: string[];
  startDate?: string;
  endDate?: string;
}) {
  const { registerId } = getConfig();

  return callFlow({
    method: 'POST',
    path: '/v1/posts/projects/{projectId}/tasks',
    pathParams: { projectId: input.projectId },
    body: {
      registerId: input.registerId ?? registerId,
      title: input.title,
      contents: input.contents,
      status: input.status ?? 'request',
      priority: input.priority ?? 'normal',
      ...(input.workers?.length ? { workers: input.workers } : {}),
      ...(input.startDate ? { startDate: input.startDate } : {}),
      ...(input.endDate ? { endDate: input.endDate } : {}),
    },
  });
}

export async function updateTaskStatus(input: {
  projectId: string;
  taskId: string;
  status: string;
}) {
  return callFlow({
    method: 'PATCH',
    path: '/v1/posts/projects/{projectId}/tasks/{taskId}/status',
    pathParams: { projectId: input.projectId, taskId: input.taskId },
    body: { status: input.status },
  });
}

export async function updateTaskPriority(input: {
  projectId: string;
  taskId: string;
  priority: string;
}) {
  return callFlow({
    method: 'PATCH',
    path: '/v1/posts/projects/{projectId}/tasks/{taskId}/priority',
    pathParams: { projectId: input.projectId, taskId: input.taskId },
    body: { priority: input.priority },
  });
}

export async function createComment(input: {
  postId: string;
  contents: string;
  registerId?: string;
}) {
  const { registerId } = getConfig();

  return callFlow({
    method: 'POST',
    path: '/v2/posts/{postId}/comments',
    pathParams: { postId: input.postId },
    body: {
      registerId: input.registerId ?? registerId,
      contents: input.contents,
    },
  });
}

export async function createBotNotification(input: {
  botId: string;
  receiverId: string;
  title: string;
  contents: string;
  url?: string;
}) {
  return callFlow({
    method: 'POST',
    path: '/v1/bots/{botId}/notifications',
    pathParams: { botId: input.botId },
    body: {
      receiverId: input.receiverId,
      title: input.title,
      contents: input.contents,
      ...(input.url ? { url: input.url } : {}),
    },
  });
}
