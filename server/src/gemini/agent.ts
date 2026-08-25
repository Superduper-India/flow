import {
  FunctionCallingConfigMode,
  GoogleGenAI,
  type CallableTool,
  type Content,
  type FunctionDeclaration,
  type GenerateContentResponse,
  type Part,
} from '@google/genai';
import { getFlowDefaults } from '../flow/client.js';
import { executeMcpToolRaw } from '../mcp/handlers.js';
import { getToolByName, toGeminiFunctionDeclarations, type McpToolName } from '../mcp/tools.js';

const SYSTEM_PROMPT = `당신은 PR(Pull Request) 코드 리뷰 후속 작업을 자동화하는 AI 어시스턴트입니다.

## 역할
1. 사용자가 제공한 PR 리뷰 코멘트/피드백을 분석합니다.
2. 버그 수정, 리팩토링, 개선 사항을 구조화된 업무 항목으로 추출합니다.
3. Flow 협업툴에 업무를 등록합니다.

## 업무 추출 규칙
- 각 항목은 독립적으로 실행 가능한 단위로 분리합니다.
- 제목은 간결하고 액션 중심으로 작성합니다 (예: "[Bug] null 체크 추가 - UserService.ts").
- 내용에는 원본 리뷰 코멘트, 관련 파일/함수, 수정 가이드를 포함합니다.
- 버그는 priority: high 또는 urgent, 리팩토링은 normal을 사용합니다.
- category: bug | refactor | improvement | other

## Flow 도구 사용
- 프로젝트 ID가 없으면 list_projects로 조회하거나 기본 프로젝트 ID를 사용합니다.
- 여러 항목은 create_tasks_batch로 일괄 등록합니다.
- 단일 항목은 create_task를 사용합니다.

## 응답 형식
- 업무 등록 전: 추출한 항목 목록을 사용자에게 요약합니다.
- 업무 등록 후: 등록 결과(성공/실패)를 명확히 보고합니다.
- 한국어로 응답합니다.`;

export const DEFAULT_GEMINI_MODEL = 'gemini-3.6-flash';

/** API Key/프로젝트별 지원 모델이 다를 수 있어 404 시 순차 시도 */
export const GEMINI_MODEL_FALLBACKS = [
  'gemini-3.6-flash',
  'gemini-3.5-flash',
  'gemini-2.5-flash-lite',
  'gemini-flash-latest',
] as const;

function isModelNotFoundError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return /no longer available|not found|404|NOT_FOUND/i.test(message);
}

function getModelCandidates(preferred?: string): string[] {
  const fromEnv = process.env.GEMINI_MODEL_FALLBACKS?.split(',')
    .map((m) => m.trim())
    .filter(Boolean);

  const ordered = [
    preferred,
    ...(fromEnv?.length ? fromEnv : GEMINI_MODEL_FALLBACKS),
  ].filter((m): m is string => Boolean(m));

  return [...new Set(ordered)];
}

function formatGeminiError(error: unknown, model: string): Error {
  const message = error instanceof Error ? error.message : String(error);

  if (/429|RESOURCE_EXHAUSTED|quota|Quota exceeded/i.test(message)) {
    const isDailyQuota = /PerDay|free_tier_requests|quotaValue/i.test(message);
    if (isDailyQuota) {
      return new Error(
        [
          `Gemini 무료 tier 일일 요청 한도를 초과했습니다. (모델: ${model})`,
          '「34초 후 재시도」는 분당 제한용 안내이며, 일일 한도(예: 20회/모델)는 시간이 지나도 바로 풀리지 않습니다.',
          '해결 방법:',
          '  1) .env의 GEMINI_MODEL을 gemini-3.5-flash-lite 등 다른 모델로 변경 (모델별 quota 분리)',
          '  2) 내일 quota 리셋까지 대기 (보통 UTC 자정 전후)',
          '  3) https://ai.dev/rate-limit 에서 사용량 확인',
          '  4) Google AI Studio에서 Billing 활성화',
        ].join('\n'),
      );
    }
    return new Error(
      `Gemini 요청 한도 초과(RPM). 1~2분 후 재시도하거나 GEMINI_MODEL을 변경해 보세요. (모델: ${model})`,
    );
  }

  if (/valid API key|API key not valid|401|403/i.test(message)) {
    return new Error(
      'Gemini API Key가 유효하지 않습니다. https://aistudio.google.com/apikey 에서 확인하세요.',
    );
  }

  if (/no longer available|not found|404/i.test(message)) {
    return new Error(
      [
        `Gemini 모델(${model})을 이 API Key로 사용할 수 없습니다.`,
        `시도 가능 모델: ${GEMINI_MODEL_FALLBACKS.join(', ')}`,
        '.env의 GEMINI_MODEL을 gemini-3.6-flash 로 설정해 보세요.',
      ].join('\n'),
    );
  }

  return error instanceof Error ? error : new Error(message);
}

export interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface ToolCallRecord {
  name: string;
  args: unknown;
  result: unknown;
}

export interface ChatResult {
  message: string;
  toolCalls: ToolCallRecord[];
}

function buildInitialContext(): string {
  const { defaultProjectId, botId, registerId } = getFlowDefaults();
  const hints: string[] = [];

  if (defaultProjectId) hints.push(`기본 프로젝트 ID: ${defaultProjectId}`);
  if (botId) hints.push(`알림봇 ID: ${botId}`);
  if (registerId) hints.push(`등록자 ID: ${registerId}`);

  if (hints.length === 0) return '';
  return `\n\n## 환경 설정\n${hints.join('\n')}`;
}

function toGeminiContents(messages: ChatMessage[]): Content[] {
  return messages.map((msg) => ({
    role: msg.role === 'assistant' ? 'model' : 'user',
    parts: [{ text: msg.content }],
  }));
}

async function runToolCall(
  name: string,
  args: unknown,
): Promise<{ result: unknown; error?: string }> {
  const tool = getToolByName(name);
  if (!tool) {
    return { result: null, error: `Unknown tool: ${name}` };
  }

  try {
    const response = await executeMcpToolRaw(name as McpToolName, args);
    const text =
      response.content?.[0]?.type === 'text' ? response.content[0].text : JSON.stringify(response);
    return { result: JSON.parse(text) };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { result: { error: message }, error: message };
  }
}

export class GeminiFlowAgent {
  private ai: GoogleGenAI;
  private model: string;
  private declarations: FunctionDeclaration[];

  constructor(apiKey: string, model = DEFAULT_GEMINI_MODEL) {
    this.ai = new GoogleGenAI({ apiKey });
    this.model = model;
    this.declarations = toGeminiFunctionDeclarations();
  }

  private createMcpCallableTool(toolCalls: ToolCallRecord[]): CallableTool {
    const declarations = this.declarations;

    return {
      tool: async () => ({
        functionDeclarations: declarations,
      }),
      callTool: async (functionCalls) => {
        const parts: Part[] = [];

        for (const call of functionCalls) {
          if (!call.name) continue;

          const { result, error } = await runToolCall(call.name, call.args ?? {});
          toolCalls.push({ name: call.name, args: call.args, result });

          parts.push({
            functionResponse: {
              name: call.name,
              response: error ? { error, result } : { result },
            },
          });
        }

        return parts;
      },
    };
  }

  private async generateContentWithFallback(
    contents: Content[],
    systemInstruction: string,
    callableTool: CallableTool,
    maxToolRounds: number,
  ): Promise<GenerateContentResponse> {
    const candidates = getModelCandidates(this.model);
    let lastError: unknown;

    for (const model of candidates) {
      try {
        const response = await this.ai.models.generateContent({
          model,
          contents,
          config: {
            systemInstruction,
            tools: [callableTool],
            toolConfig: {
              functionCallingConfig: {
                mode: FunctionCallingConfigMode.AUTO,
              },
            },
            // Gemini 3.x: thought_signature가 포함된 model parts를 SDK가 보존하며 tool loop 실행
            automaticFunctionCalling: {
              maximumRemoteCalls: maxToolRounds,
            },
          },
        });
        this.model = model;
        return response;
      } catch (error) {
        lastError = error;
        if (isModelNotFoundError(error)) continue;
        throw formatGeminiError(error, model);
      }
    }

    throw formatGeminiError(
      lastError,
      candidates.join(' → '),
    );
  }

  async chat(messages: ChatMessage[], maxToolRounds = 8): Promise<ChatResult> {
    const toolCalls: ToolCallRecord[] = [];
    const contents: Content[] = toGeminiContents(messages);
    const systemInstruction = SYSTEM_PROMPT + buildInitialContext();
    const mcpTool = this.createMcpCallableTool(toolCalls);

    try {
      const response = await this.generateContentWithFallback(
        contents,
        systemInstruction,
        mcpTool,
        maxToolRounds,
      );

      return {
        message: response.text ?? '',
        toolCalls,
      };
    } catch (error) {
      throw error instanceof Error ? error : formatGeminiError(error, this.model);
    }
  }

  async analyzeAndRegisterPrReview(input: {
    prReviewText: string;
    projectId?: string;
    prUrl?: string;
    prTitle?: string;
  }): Promise<ChatResult> {
    const projectHint = input.projectId
      ? `프로젝트 ID: ${input.projectId}`
      : '프로젝트 ID는 환경변수 기본값 또는 list_projects 결과를 사용하세요.';

    const prompt = [
      '아래 PR 리뷰 피드백을 분석하고, Flow에 등록할 업무 항목을 추출한 뒤 create_tasks_batch로 일괄 등록해주세요.',
      projectHint,
      input.prTitle ? `PR 제목: ${input.prTitle}` : '',
      input.prUrl ? `PR URL: ${input.prUrl}` : '',
      '',
      '--- PR 리뷰 내용 ---',
      input.prReviewText,
    ]
      .filter(Boolean)
      .join('\n');

    return this.chat([{ role: 'user', content: prompt }]);
  }
}

export function createGeminiAgent(): GeminiFlowAgent {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY 환경변수가 필요합니다.');
  }

  const model = process.env.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL;
  return new GeminiFlowAgent(apiKey, model);
}
