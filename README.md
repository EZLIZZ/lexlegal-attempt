# LexLegal — Swedish Law Research Assistant

An AI-powered legal research assistant that answers questions about Swedish law by searching and retrieving live statute data from the Riksdagen (SFS) database. Every answer is grounded in retrieved source text with citations.

## How to run it

1. **Set the API key** in `.env.local`:
   ```
   AI_GATEWAY_API_KEY=your_key_here
   ```

2. **Install dependencies and start the dev server**:
   ```bash
   npm install
   npm run dev
   ```

3. Open [http://localhost:3000](http://localhost:3000) and ask a legal question.

## Key decisions & tradeoffs

- **AI Gateway throughout**: All model calls route through the Vercel AI Gateway (`@ai-sdk/gateway`) as required. The model is `anthropic/claude-haiku-4-5`.
- **Two-tool design**: Matches the real LexLegal architecture — `searchLegalDocuments` (searches the SFS list endpoint) and `retrieveLegalDocument` (fetches the full statute text). Multi-step tool calling via `stopWhen: stepCountIs(5)` lets the model search → read → pick → retrieve → answer in one turn.
- **Swedish keyword translation**: The search tool's description instructs the model to translate English queries into Swedish before searching (the Riksdagen API only returns relevant results for Swedish keywords). The model answers in the user's language and quotes original Swedish statute text when citing.
- **HTML cleaning and truncation**: Retrieved statutes come back as HTML. `cleanHtml()` strips tags, normalises whitespace, and caps at ~8000 characters to stay within context limits while preserving the most important content (typically the opening sections).
- **AI Elements for the chat UI**: Uses the `ai-elements` component library (Conversation, Message, PromptInput, Sources) built on shadcn/ui, rather than hand-rolling every UI primitives. Tool calls are surfaced inline as badges (search/retrieve), and retrieved statutes appear as collapsible sources.
- **Search parameter**: Uses `sok` (not `sokdata`) for the Riksdagen search API — `sok` returns relevance-ranked results, while `sokdata` returns unrelated documents.
- **Tailwind v4 styling**: All layout uses Tailwind utility classes inline in page.tsx. globals.css contains only CSS custom properties (design tokens) and body base styles — no component CSS classes. A key lesson: Tailwind v4 layers utilities below unlayered CSS, so any `*, *::before, *::after { margin: 0; padding: 0 }` reset must be removed (Tailwind v4's own preflight handles this inside `@layer base`).

## Architecture

```
src/
├── app/
│   ├── api/chat/route.ts      # streamText endpoint with 2 tools
│   ├── lib/riskdagen.ts       # Riksdagen API client (search + retrieve)
│   ├── globals.css             # CSS custom properties + base styles only
│   ├── layout.tsx             # Root layout with TooltipProvider
│   └── page.tsx               # Chat UI using AI Elements + useChat
├── components/
│   ├── ai-elements/           # Conversation, Message, PromptInput, Sources
│   └── ui/                    # shadcn/ui primitives (button, collapsible, etc.)
└── lib/utils.ts               # cn() helper
```

## Time = 4hrs

## What I learned

- **Vercel AI SDK `streamText` + tool calling**: The `streamText` API with typed tool definitions (using Zod schemas for `inputSchema`) and `stopWhen: stepCountIs(5)` enables multi-step agentic loops — the model chains search → retrieve → answer in a single request. The `onStepFinish` callback is useful for logging each tool invocation server-side. Returning `result.toUIMessageStreamResponse()` streams everything (text, tool calls, tool results) as `UIMessage` parts that `useChat` on the client can render incrementally.
- **`useChat` and `UIMessage.parts`**: The client receives messages as `UIMessage` objects where each message has a `parts` array. Parts can be `text`, or tool invocations like `searchLegalDocuments-input-streaming`, `searchLegalDocuments-output-available`, etc. Rendering tool state from these parts (pending badge → completed badge) was trickier than expected — the `type` string includes both the tool name and a lifecycle suffix you have to parse.
- **AI Elements component library**: Installed via `npx ai-elements@latest add <component>`. Provides Conversation, Message, PromptInput, Sources — built on top of shadcn/ui and Base UI. Some type mismatches with Base UI event handlers required `as never` casts. The PromptInput handles file attachments, combobox suggestions, and submit/stop states out of the box.


