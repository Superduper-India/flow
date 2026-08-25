export type FlowMethod = 'GET' | 'POST' | 'PATCH' | 'DELETE';

export type FlowTaskStatus = 'request' | 'progress' | 'feedback' | 'complete' | 'hold';
export type FlowTaskPriority = 'low' | 'normal' | 'high' | 'urgent';

export interface FlowRequestOptions {
  method: FlowMethod;
  path: string;
  pathParams?: Record<string, string | number>;
  query?: Record<string, string | number | boolean | undefined>;
  body?: unknown;
}

export interface CreateTaskInput {
  projectId: string;
  title: string;
  contents: string;
  status?: FlowTaskStatus;
  priority?: FlowTaskPriority;
  registerId?: string;
  workers?: string[];
  startDate?: string;
  endDate?: string;
}

export interface UpdateTaskStatusInput {
  projectId: string;
  taskId: string;
  status: FlowTaskStatus;
}

export interface UpdateTaskPriorityInput {
  projectId: string;
  taskId: string;
  priority: FlowTaskPriority;
}

export interface CreateCommentInput {
  postId: string;
  contents: string;
  registerId?: string;
}

export interface FlowApiResult<T = unknown> {
  ok: boolean;
  status: number;
  data: T;
}
