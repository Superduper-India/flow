import { config } from 'dotenv';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
config({ path: resolve(__dirname, '../../.env') });

import cors from 'cors';
import express from 'express';
import { handleMcpMessage, handleMcpSse, listMcpToolsHandler } from './mcp/server.js';
import { chatRouter } from './routes/chat.js';
import { executeMcpToolRaw } from './mcp/handlers.js';
import type { McpToolName } from './mcp/tools.js';

const app = express();
const port = Number(process.env.PORT ?? 3001);

app.use(
  cors({
    origin: process.env.WEB_ORIGIN ?? 'http://localhost:3000',
  }),
);
app.use(express.json());

app.get('/', (_req, res) => {
  res.json({
    name: 'Flow PR Review Bot MCP Server',
    version: '1.0.0',
    endpoints: {
      health: '/api/health',
      chat: 'POST /api/chat',
      prReview: 'POST /api/pr-review',
      mcpTools: 'GET /mcp/tools',
      mcpSse: 'GET /mcp/sse',
      mcpMessage: 'POST /mcp/message',
      invokeTool: 'POST /api/tools/:name',
    },
  });
});

app.use('/api', chatRouter);

app.get('/mcp/tools', listMcpToolsHandler);

app.get('/mcp/sse', handleMcpSse);
app.post('/mcp/message', handleMcpMessage);

app.post('/api/tools/:name', async (req, res) => {
  try {
    const name = req.params.name as McpToolName;
    const result = await executeMcpToolRaw(name, req.body ?? {});
    res.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    res.status(500).json({ error: message });
  }
});

app.listen(port, () => {
  console.log(`Flow MCP Server running at http://localhost:${port}`);
  console.log(`  MCP SSE:  http://localhost:${port}/mcp/sse`);
  console.log(`  API:      http://localhost:${port}/api`);
});
