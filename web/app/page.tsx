'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import styles from './page.module.css';

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';

interface Message {
  role: 'user' | 'assistant';
  content: string;
}

interface ToolCall {
  name: string;
  args: unknown;
  result: unknown;
}

interface ChatResponse {
  message: string;
  toolCalls: ToolCall[];
}

type Tab = 'pr-review' | 'chat';

const SAMPLE_PR_REVIEW = `[Bug] UserService.ts:42 - user가 null일 때 TypeError 발생
→ optional chaining 또는 null guard 추가 필요

[Refactor] auth/middleware.ts - JWT 검증 로직이 3곳에 중복됨
→ verifyToken() 유틸로 추출 권장

[Bug] PaymentController.ts:128 - 결제 실패 시 트랜잭션 rollback 누락
→ try/catch-finally에서 rollback 처리 필요 (Critical)

[Improvement] API 응답에 requestId 추가하면 디버깅에 도움됨`;

const WORKFLOW_STEPS = [
  { step: 1, title: 'PR 리뷰 입력', desc: '코드 리뷰 코멘트를 붙여넣기' },
  { step: 2, title: 'AI 분석', desc: 'Gemini가 버그/리팩토링 항목 추출' },
  { step: 3, title: 'MCP Tool 호출', desc: 'Flow API로 업무 자동 등록' },
  { step: 4, title: 'Flow 확인', desc: '협업툴에서 등록된 업무 확인' },
];

export default function HomePage() {
  const [tab, setTab] = useState<Tab>('pr-review');
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [prReviewText, setPrReviewText] = useState('');
  const [prTitle, setPrTitle] = useState('feat: 결제 모듈 리팩토링');
  const [prUrl, setPrUrl] = useState('https://github.com/org/repo/pull/123');
  const [projectId, setProjectId] = useState('');
  const [loading, setLoading] = useState(false);
  const [toolCalls, setToolCalls] = useState<ToolCall[]>([]);
  const [activeStep, setActiveStep] = useState(1);
  const [health, setHealth] = useState<{ gemini: boolean; flow: boolean } | null>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fetch(`${API_URL}/api/health`)
      .then((r) => r.json())
      .then(setHealth)
      .catch(() => setHealth(null));
  }, []);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  const handlePrReview = useCallback(async () => {
    if (!prReviewText.trim() || loading) return;

    setLoading(true);
    setActiveStep(2);
    setToolCalls([]);

    try {
      setActiveStep(3);
      const res = await fetch(`${API_URL}/api/pr-review`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prReviewText,
          projectId: projectId || undefined,
          prTitle,
          prUrl,
        }),
      });

      const data = (await res.json()) as ChatResponse & { error?: string };

      if (!res.ok) {
        throw new Error(data.error ?? '요청 실패');
      }

      setMessages([
        { role: 'user', content: `[PR 리뷰 등록 요청]\n${prReviewText.slice(0, 200)}...` },
        { role: 'assistant', content: data.message },
      ]);
      setToolCalls(data.toolCalls ?? []);
      setActiveStep(data.toolCalls?.length ? 4 : 2);
    } catch (error) {
      const msg = error instanceof Error ? error.message : '알 수 없는 오류';
      setMessages([{ role: 'assistant', content: `오류: ${msg}` }]);
      setActiveStep(1);
    } finally {
      setLoading(false);
    }
  }, [prReviewText, projectId, prTitle, prUrl, loading]);

  const handleChatSend = useCallback(async () => {
    if (!input.trim() || loading) return;

    const userMessage: Message = { role: 'user', content: input };
    const nextMessages = [...messages, userMessage];
    setMessages(nextMessages);
    setInput('');
    setLoading(true);

    try {
      const res = await fetch(`${API_URL}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: nextMessages }),
      });

      const data = (await res.json()) as ChatResponse & { error?: string };

      if (!res.ok) {
        throw new Error(data.error ?? '요청 실패');
      }

      setMessages([...nextMessages, { role: 'assistant', content: data.message }]);
      setToolCalls(data.toolCalls ?? []);
    } catch (error) {
      const msg = error instanceof Error ? error.message : '알 수 없는 오류';
      setMessages([...nextMessages, { role: 'assistant', content: `오류: ${msg}` }]);
    } finally {
      setLoading(false);
    }
  }, [input, messages, loading]);

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <div>
          <p className={styles.badge}>
            마드라스체크 과제 · AI 코드 리뷰어 & Flow 업무 자동 등록 봇
          </p>
          <h1>Flow PR Review Bot</h1>
          <p className={styles.subtitle}>
            PR 리뷰 후 발견된 버그·리팩토링 항목을 Gemini + MCP + Flow API로 자동 업무 등록
          </p>
        </div>
        <div className={styles.health}>
          <span className={health?.gemini ? styles.ok : styles.warn}>Gemini</span>
          <span className={health?.flow ? styles.ok : styles.warn}>Flow API</span>
        </div>
      </header>

      <section className={styles.workflow}>
        {WORKFLOW_STEPS.map((item) => (
          <div
            key={item.step}
            className={`${styles.workflowStep} ${activeStep >= item.step ? styles.active : ''}`}>
            <div className={styles.stepNum}>{item.step}</div>
            <div>
              <strong>{item.title}</strong>
              <p>{item.desc}</p>
            </div>
          </div>
        ))}
      </section>

      <div className={styles.main}>
        <aside className={styles.sidebar}>
          <h2>아키텍처</h2>
          <div className={styles.archBox}>
            <div className={styles.archLayer}>
              <span>Front-End</span>
              <p>Next.js 대시보드 (현재 화면)</p>
            </div>
            <div className={styles.archArrow}>↓</div>
            <div className={styles.archLayer}>
              <span>LLM Integration</span>
              <p>Gemini API + MCP Tool Schema</p>
            </div>
            <div className={styles.archArrow}>↓</div>
            <div className={styles.archLayer}>
              <span>MCP Server</span>
              <p>Express/TypeScript · Flow API Wrap</p>
            </div>
            <div className={styles.archArrow}>↓</div>
            <div className={styles.archLayer}>
              <span>Flow Open API</span>
              <p>프로젝트 조회 · 업무 생성 · 댓글</p>
            </div>
          </div>

          {toolCalls.length > 0 && (
            <div className={styles.toolLog}>
              <h3>MCP Tool 호출 로그</h3>
              {toolCalls.map((call, i) => (
                <details key={i} className={styles.toolItem}>
                  <summary>{call.name}</summary>
                  <pre>{JSON.stringify({ args: call.args, result: call.result }, null, 2)}</pre>
                </details>
              ))}
            </div>
          )}
        </aside>

        <main className={styles.content}>
          <div className={styles.tabs}>
            <button
              className={tab === 'pr-review' ? styles.tabActive : ''}
              onClick={() => setTab('pr-review')}>
              PR 리뷰 → Flow 등록
            </button>
            <button
              className={tab === 'chat' ? styles.tabActive : ''}
              onClick={() => setTab('chat')}>
              자유 대화 (Gemini + MCP)
            </button>
          </div>

          {tab === 'pr-review' ? (
            <div className={styles.prPanel}>
              <div className={styles.formRow}>
                <label>
                  PR 제목
                  <input value={prTitle} onChange={(e) => setPrTitle(e.target.value)} />
                </label>
                <label>
                  PR URL
                  <input value={prUrl} onChange={(e) => setPrUrl(e.target.value)} />
                </label>
                <label>
                  프로젝트 ID (선택)
                  <input
                    placeholder="미입력 시 .env FLOW_DEFAULT_PROJECT_ID 사용"
                    value={projectId}
                    onChange={(e) => setProjectId(e.target.value)}
                  />
                </label>
              </div>

              <label className={styles.textareaLabel}>
                PR 리뷰 코멘트
                <textarea
                  rows={12}
                  value={prReviewText}
                  onChange={(e) => setPrReviewText(e.target.value)}
                  placeholder="리뷰어 코멘트를 붙여넣으세요..."
                />
              </label>

              <div className={styles.actions}>
                <button
                  type="button"
                  className={styles.secondary}
                  onClick={() => setPrReviewText(SAMPLE_PR_REVIEW)}>
                  샘플 데이터 불러오기
                </button>
                <button
                  type="button"
                  className={styles.primary}
                  onClick={handlePrReview}
                  disabled={loading || !prReviewText.trim()}>
                  {loading ? '분석 및 Flow 등록 중...' : 'AI 분석 → Flow 업무 등록'}
                </button>
              </div>

              {messages.length > 0 && (
                <div className={styles.result}>
                  <h3>AI 응답</h3>
                  {messages.map((msg, i) => (
                    <div key={i} className={msg.role === 'user' ? styles.userMsg : styles.aiMsg}>
                      <strong>{msg.role === 'user' ? '요청' : 'AI'}</strong>
                      <p>{msg.content}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className={styles.chatPanel}>
              <div className={styles.chatMessages}>
                {messages.length === 0 && (
                  <p className={styles.chatHint}>
                    예: &quot;프로젝트 목록 보여줘&quot;, &quot;버그 수정 업무 하나 등록해줘&quot;
                  </p>
                )}
                {messages.map((msg, i) => (
                  <div key={i} className={msg.role === 'user' ? styles.userMsg : styles.aiMsg}>
                    <strong>{msg.role === 'user' ? '나' : 'AI'}</strong>
                    <p>{msg.content}</p>
                  </div>
                ))}
                {loading && <p className={styles.loading}>응답 생성 중...</p>}
                <div ref={chatEndRef} />
              </div>

              <div className={styles.chatInput}>
                <input
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && !e.shiftKey && handleChatSend()}
                  placeholder="Flow 관련 요청을 자연어로 입력..."
                  disabled={loading}
                />
                <button type="button" onClick={handleChatSend} disabled={loading || !input.trim()}>
                  전송
                </button>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
