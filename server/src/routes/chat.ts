import { Router, type IRouter } from 'express';
import { createGeminiAgent } from '../gemini/agent.js';
import type { ChatMessage } from '../gemini/agent.js';

export const chatRouter: IRouter = Router();

chatRouter.post('/chat', async (req, res) => {
  try {
    const { messages } = req.body as { messages?: ChatMessage[] };

    if (!messages?.length) {
      res.status(400).json({ error: 'messages 배열이 필요합니다.' });
      return;
    }

    const agent = createGeminiAgent();
    const result = await agent.chat(messages);
    res.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    res.status(500).json({ error: message });
  }
});

chatRouter.post('/pr-review', async (req, res) => {
  try {
    const { prReviewText, projectId, prUrl, prTitle } = req.body as {
      prReviewText?: string;
      projectId?: string;
      prUrl?: string;
      prTitle?: string;
    };

    if (!prReviewText?.trim()) {
      res.status(400).json({ error: 'prReviewText가 필요합니다.' });
      return;
    }

    const agent = createGeminiAgent();
    const result = await agent.analyzeAndRegisterPrReview({
      prReviewText,
      projectId,
      prUrl,
      prTitle,
    });

    res.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    res.status(500).json({ error: message });
  }
});

chatRouter.get('/health', (_req, res) => {
  res.json({
    status: 'ok',
    gemini: Boolean(process.env.GEMINI_API_KEY),
    flow: Boolean(process.env.FLOW_API_KEY),
  });
});
