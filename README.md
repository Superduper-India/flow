# Flow PR Review Bot

> **AI 코드 리뷰어 & Flow 업무 자동 등록 봇**  
> PR 리뷰 후 발견된 버그 수정·리팩토링 항목을 Flow 협업툴에 자동으로 업무 등록합니다.

## 해결하는 문제

코드 리뷰 후 리팩토링/버그 수정 항목을 Flow에 **일일이 수동 등록**하는 반복 작업을 자동화합니다.

```
PR 리뷰 코멘트 입력 → Gemini AI 분석 → MCP Tool 호출 → Flow 업무 자동 등록
```

## 아키텍처 (3-Layer)

```
┌─────────────────────────────────────┐
│  Front-End (Next.js Dashboard)    │  ← AI 채팅 UI, PR 리뷰 입력, 워크플로우 시각화
└─────────────────┬───────────────────┘
                  │ REST API
┌─────────────────▼───────────────────┐
│  LLM Integration (Gemini API)       │  ← 자연어 해석 + MCP Tool Schema Function Calling
└─────────────────┬───────────────────┘
                  │ Tool Execute
┌─────────────────▼───────────────────┐
│  MCP Server (Express/TypeScript)    │  ← Flow Open API Wrap (프로젝트/업무/댓글)
└─────────────────┬───────────────────┘
                  │ x-flow-api-key
┌─────────────────▼───────────────────┐
│  Flow Open API (api.flow.team)      │
└─────────────────────────────────────┘
```

## MCP Tools (Flow API Wrap)

| Tool                       | 설명                        |
| -------------------------- | --------------------------- |
| `list_projects`            | 프로젝트 목록 조회          |
| `list_bots`                | 알림봇 목록 조회            |
| `get_project_participants` | 프로젝트 참여자 조회        |
| `list_project_posts`       | 프로젝트 게시글/업무 조회   |
| `create_task`              | 단일 업무 등록              |
| `create_tasks_batch`       | PR 리뷰 항목 일괄 업무 등록 |
| `update_task_status`       | 업무 상태 변경              |
| `update_task_priority`     | 업무 우선순위 변경          |
| `create_comment`           | 댓글 작성                   |

## 사전 준비

1. [Google AI Studio](https://aistudio.google.com/)에서 `GEMINI_API_KEY` 발급
2. [Flow Developer Portal](https://api.flow.team/admin/openapi/keys)에서 `FLOW_API_KEY` 발급
3. Flow 알림봇 생성 후 프로젝트에 초대 (`FLOW_BOT_ID`)
4. API Key Rule-Set에서 업무 등록 권한 활성화

## 설치 및 실행

```bash
# 의존성 설치
pnpm install

# 환경변수 설정
cp .env.example .env
# .env 파일에 API Key 등 입력

# server + web 동시 실행
pnpm dev
```

- **Web Dashboard**: http://localhost:3000
- **MCP Server API**: http://localhost:3001
- **MCP SSE**: http://localhost:3001/mcp/sse

## 사용 방법

### 1. PR 리뷰 → Flow 업무 등록 (메인 시나리오)

1. 대시보드 **「PR 리뷰 → Flow 등록」** 탭 선택
2. PR 제목, URL, 리뷰 코멘트 입력 (또는 샘플 데이터 사용)
3. **「AI 분석 → Flow 업무 등록」** 클릭
4. Gemini가 항목을 추출하고 `create_tasks_batch` MCP Tool로 Flow에 등록
5. 사이드바에서 MCP Tool 호출 로그 확인

### 2. 자유 대화 (Gemini + MCP)

**「자유 대화」** 탭에서 자연어로 Flow API를 호출할 수 있습니다.

```
"프로젝트 목록 보여줘"
"123000 프로젝트에 '로그인 버그 수정' 업무 등록해줘"
```

## API 엔드포인트

| Method | Path               | 설명                           |
| ------ | ------------------ | ------------------------------ |
| GET    | `/api/health`      | 서버 상태 확인                 |
| POST   | `/api/chat`        | Gemini + MCP 자유 대화         |
| POST   | `/api/pr-review`   | PR 리뷰 분석 및 Flow 업무 등록 |
| GET    | `/mcp/tools`       | MCP Tool 목록                  |
| GET    | `/mcp/sse`         | MCP SSE 연결                   |
| POST   | `/api/tools/:name` | MCP Tool 직접 호출             |

## 프로젝트 구조

```
flow/
├── server/                 # Express MCP Server + Gemini Integration
│   └── src/
│       ├── flow/           # Flow API Client
│       ├── mcp/            # MCP Tool 정의 및 핸들러
│       ├── gemini/         # Gemini Agent (Function Calling)
│       └── routes/         # REST API 라우트
├── web/                    # Next.js Dashboard
│   └── app/
│       └── page.tsx        # AI 채팅 UI + PR 리뷰 워크플로우
├── .env.example
└── README.md
```

## 환경변수

| 변수                      | 필수 | 설명                          |
| ------------------------- | ---- | ----------------------------- |
| `GEMINI_API_KEY`          | ✅   | Google Gemini API Key         |
| `FLOW_API_KEY`            | ✅   | Flow Open API Key             |
| `FLOW_API_BASE_URL`       |      | 기본: `https://api.flow.team` |
| `FLOW_BOT_ID`             | 권장 | 알림봇 ID (업무 등록용)       |
| `FLOW_REGISTER_ID`        | 권장 | 등록자 이메일                 |
| `FLOW_DEFAULT_PROJECT_ID` | 권장 | 기본 프로젝트 ID              |
| `PORT`                    |      | Server 포트 (기본: 3001)      |

## MCP 클라이언트 연동 (Cursor 등)

```json
{
  "mcpServers": {
    "flow-pr-review-bot": {
      "url": "http://localhost:3001/mcp/sse"
    }
  }
}
```

## 기술 스택

- **MCP Server**: Express, TypeScript, @modelcontextprotocol/sdk
- **LLM**: Google Gemini (@google/genai), Function Calling
- **Front-End**: Next.js 15, React 19
- **Flow API**: Open API v1/v2 (x-flow-api-key 인증)
