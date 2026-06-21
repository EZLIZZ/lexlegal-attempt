"use client";

import { useChat } from "@ai-sdk/react";
import { useRef, useEffect, useState } from "react";
import {
  Conversation,
  ConversationContent,
  ConversationScrollButton,
} from "@/components/ai-elements/conversation";
import {
  Message,
  MessageContent,
  MessageResponse,
} from "@/components/ai-elements/message";
import {
  PromptInput,
  PromptInputFooter,
  PromptInputTextarea,
  PromptInputSubmit,
} from "@/components/ai-elements/prompt-input";
import {
  Sources,
  SourcesContent,
  SourcesTrigger,
  Source,
} from "@/components/ai-elements/sources";
import type { UIMessage } from "ai";

const SUGGESTIONS = [
  "What are the rules for terminating an employment contract in Sweden?",
  "How does child custody work under Swedish law?",
  "What are the requirements to get a driver's license in Sweden?",
  "What are a tenant's rights when renting a home in Sweden?",
  "How much paid annual leave are employees entitled to in Sweden?",
];

function ToolPartBadge({ part }: { part: Record<string, unknown> }) {
  const type = String(part.type ?? "");
  const isSearch = type.includes("searchLegalDocuments");
  const isRetrieve = type.includes("retrieveLegalDocument");
  if (!isSearch && !isRetrieve) return null;

  const state = String(part.state ?? "");
  const input = (part.input as Record<string, unknown>) ?? {};
  const output = (part.output as Record<string, unknown>) ?? {};
  const pending =
    state === "input-streaming" ||
    (state === "input-available" && !output.results && !output.text);

  if (isSearch) {
    const query = typeof input.query === "string" ? input.query : "...";
    return (
      <span
        className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11.5px] font-medium whitespace-nowrap ${
          pending
            ? "bg-muted text-muted-foreground border border-border"
            : "bg-[var(--accent-bg)] text-[var(--accent)] border border-[var(--accent)]/25"
        }`}
      >
        <svg width="12" height="12" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <circle cx="6.5" cy="6.5" r="4.5" stroke="currentColor" strokeWidth="1.5" />
          <path d="M10 10L14 14" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
        {pending ? (
          "Searching\u2026"
        ) : (
          <>
            {"Searched: "}<em className="not-italic font-semibold font-mono text-[10.5px]">{query}</em>
          </>
        )}
      </span>
    );
  }

  const beteckning = typeof output.beteckning === "string" ? output.beteckning : undefined;
  const titel =
    typeof output.titel === "string"
      ? output.titel
      : typeof input.titel === "string"
        ? input.titel
        : undefined;
  const label = beteckning ? `SFS ${beteckning}` : (titel ?? "statute");

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11.5px] font-medium whitespace-nowrap ${
        pending
          ? "bg-muted text-muted-foreground border border-border"
          : "bg-[var(--gold-bg)] text-[var(--gold)] border border-[var(--gold)]/25"
      }`}
    >
      <svg width="12" height="12" viewBox="0 0 16 16" fill="none" aria-hidden="true">
        <rect x="2" y="1" width="10" height="14" rx="1.5" stroke="currentColor" strokeWidth="1.5" />
        <path d="M5 5h6M5 8h6M5 11h4" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
      </svg>
      {pending ? (
        "Retrieving\u2026"
      ) : (
        <>
          {"Retrieved: "}<em className="not-italic font-semibold font-mono text-[10.5px]">{label}</em>
        </>
      )}
    </span>
  );
}

function getLastAssistantSources(messages: UIMessage[]) {
  const sources: { id: string; beteckning: string; titel: string }[] = [];
  let lastIdx = -1;
  for (let i = messages.length - 1; i >= 0; i--) {
    if (messages[i].role === "assistant") { lastIdx = i; break; }
  }
  if (lastIdx === -1) return [];

  for (let i = lastIdx; i >= 0; i--) {
    for (const part of messages[i].parts) {
      if (
        typeof part.type === "string" &&
        part.type.includes("retrieveLegalDocument") &&
        part.type.endsWith("output-available")
      ) {
        const output = (part as Record<string, unknown>).output as Record<string, unknown> | undefined;
        if (output?.id && output?.beteckning) {
          if (!sources.find((s) => s.id === output.id)) {
            sources.push({
              id: output.id as string,
              beteckning: output.beteckning as string,
              titel: (output.titel as string) || (output.beteckning as string),
            });
          }
        }
      }
    }
  }
  return sources;
}

export default function ChatPage() {
  const { messages, sendMessage, status, stop, error } = useChat();
  const [input, setInput] = useState("");
  const bottomRef = useRef<HTMLDivElement>(null);

  const isLoading = status === "submitted" || status === "streaming";
  const isEmpty = messages.length === 0;

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  function submit(text: string) {
    const trimmed = text.trim();
    if (!trimmed || isLoading) return;
    sendMessage({ text: trimmed });
    setInput("");
  }

  const sources = getLastAssistantSources(messages);
  const lastAssistantHasText = messages.some(
    (m) => m.role === "assistant" && m.parts.some((p) => p.type === "text" && p.text)
  );

  return (
    <div className="fixed inset-0 flex flex-col bg-[var(--bg)]">
      {/* Header */}
      <header className="shrink-0 border-b border-[var(--border)] bg-[var(--surface)]">
        <div className="mx-auto max-w-7xl flex items-center justify-between px-5 py-3.5">
          <div className="flex items-center gap-2">
            <span className="text-[17px] font-bold tracking-tight text-[var(--accent)]">LexLegal</span>
          </div>
          <span className="text-[11px] uppercase tracking-wider font-medium text-[var(--text-3)]">
            Swedish Law Research
          </span>
        </div>
      </header>

      {/* Scrollable message area */}
      <main className="flex-1 overflow-y-auto w-full flex justify-center">
        <div className="container">
          {isEmpty ? (
            <div className="flex flex-col items-center px-6 pt-20 pb-8 text-center">
              <h1 className="text-[26px] font-bold tracking-tight text-[var(--text-1)]">
                Ask about Swedish law
              </h1>
              <p className="mt-2 max-w-[440px] text-sm leading-relaxed text-[var(--text-2)]">
                Questions are answered using live data from the Riksdagen statute database (SFS).
                Every answer cites the actual law it relied on.
              </p>
              <div className="mt-8 w-full max-w-[560px]">
                <p className="mb-2.5 text-[11px] uppercase tracking-widest font-semibold text-left text-[var(--text-3)]">
                  Try asking:
                </p>
                <div className="flex flex-col gap-1.5">
                  {SUGGESTIONS.map((q) => (
                    <button
                      key={q}
                      onClick={() => submit(q)}
                      type="button"
                      className="w-full text-left rounded-[10px] border border-border bg-[var(--surface)] px-3.5 py-2.5 text-[13.5px] leading-snug text-[var(--text-2)] transition-colors hover:border-[var(--accent)] hover:text-[var(--text-1)] hover:bg-[var(--accent-bg)]"
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="px-5 py-6">
              <Conversation>
                <ConversationContent className="gap-6">
                  {messages.map((m) => (
                    <Message from={m.role} key={m.id}>
                      <MessageContent>
                        {m.parts.map((part, i) => {
                          if (part.type === "text" && part.text) {
                            return <MessageResponse key={i}>{part.text}</MessageResponse>;
                          }
                          if (
                            typeof part.type === "string" &&
                            (part.type.includes("searchLegalDocuments") || part.type.includes("retrieveLegalDocument"))
                          ) {
                            return <ToolPartBadge key={i} part={part as unknown as Record<string, unknown>} />;
                          }
                          return null;
                        })}
                      </MessageContent>
                    </Message>
                  ))}

                  {isLoading && !lastAssistantHasText && (
                    <Message from="assistant">
                      <MessageContent>
                        <span className="inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11.5px] font-medium bg-[var(--surface-2)] text-[var(--text-3)] border border-border">
                          <span className="flex gap-[3px] items-center">
                            <span className="w-1 h-1 rounded-full bg-current animate-bounce [animation-delay:0ms]" />
                            <span className="w-1 h-1 rounded-full bg-current animate-bounce [animation-delay:150ms]" />
                            <span className="w-1 h-1 rounded-full bg-current animate-bounce [animation-delay:300ms]" />
                          </span>
                          {"Searching Swedish statutes\u2026"}
                        </span>
                      </MessageContent>
                    </Message>
                  )}

                  {error && (
                    <Message from="assistant">
                      <MessageContent>
                        <div className="rounded-[10px] border border-destructive/25 bg-destructive/10 px-3.5 py-2.5 text-[13px] text-destructive">
                          Something went wrong. Please try again.
                        </div>
                      </MessageContent>
                    </Message>
                  )}

                  {sources.length > 0 && (
                    <div className="-mt-2">
                      <Sources>
                        <SourcesTrigger count={sources.length} />
                        <SourcesContent>
                          {sources.map((s) => (
                            <Source
                              key={s.id}
                              href={`https://data.riksdagen.se/dokument/${s.id}`}
                              title={`${s.titel} (SFS ${s.beteckning})`}
                            />
                          ))}
                        </SourcesContent>
                      </Sources>
                    </div>
                  )}

                  <div ref={bottomRef} />
                </ConversationContent>
                <ConversationScrollButton />
              </Conversation>
            </div>
          )}
        </div>
      </main>

      {/* Input pinned to bottom */}
      <footer className="shrink-0 border-border bg-[var(--surface)] w-full flex justify-center">
        <div className="container px-4 pt-3 pb-4">
          <PromptInput onSubmit={({ text }) => submit(text)}>
            <PromptInputTextarea
              placeholder="Ask a question about Swedish law..."
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  submit(input);
                }
              }}
            />
            <PromptInputFooter>
              <PromptInputSubmit
                status={isLoading ? status : undefined}
                onStop={stop}
              />
            </PromptInputFooter>
          </PromptInput>
          <p className="mt-2 text-center text-[11px] leading-snug text-[var(--text-3)]">
            Answers are grounded in live Riksdagen data {"\u2014"} not AI training memory. Not legal advice.
          </p>
        </div>
      </footer>
    </div>
  );
}