import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { SSEServerTransport } from '@modelcontextprotocol/sdk/server/sse.js';
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from '@modelcontextprotocol/sdk/types.js';
import type { Request, Response } from 'express';
import { executeMcpToolRaw } from './handlers.js';
import { toMcpToolList, type McpToolName } from './tools.js';

const transports = new Map<string, SSEServerTransport>();

function createMcpServer() {
  const server = new Server(
    {
      name: 'flow-pr-review-bot',
      version: '1.0.0',
    },
    {
      capabilities: {
        tools: {},
      },
    },
  );

  server.setRequestHandler(ListToolsRequestSchema, async () => ({
    tools: toMcpToolList(),
  }));

  server.setRequestHandler(CallToolRequestSchema, async (request) => {
    const { name, arguments: args } = request.params;

    try {
      return await executeMcpToolRaw(name as McpToolName, args ?? {});
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      return {
        content: [{ type: 'text', text: `Tool execution failed: ${message}` }],
        isError: true,
      };
    }
  });

  return server;
}

export async function handleMcpSse(req: Request, res: Response) {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');

  const transport = new SSEServerTransport('/mcp/message', res);
  const server = createMcpServer();

  transports.set(transport.sessionId, transport);

  transport.onclose = () => {
    transports.delete(transport.sessionId);
  };

  await server.connect(transport);
}

export async function handleMcpMessage(req: Request, res: Response) {
  const sessionId = req.query.sessionId as string;
  const transport = transports.get(sessionId);

  if (!transport) {
    res.status(404).json({ error: 'MCP session not found' });
    return;
  }

  await transport.handlePostMessage(req, res, req.body);
}

export function listMcpToolsHandler(_req: Request, res: Response) {
  res.json({ tools: toMcpToolList() });
}
