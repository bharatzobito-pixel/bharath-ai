import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { AlertCircle, ArrowUp, Plus, RotateCcw, X } from "lucide-react";

type MessageRole = "user" | "model";

interface ChatMessage {
  id: string;
  role: MessageRole;
  text: string;
}

interface ChatPayload {
  messages: Array<{
    role: MessageRole;
    text: string;
  }>;
}

interface ChatResponse {
  reply?: string;
  error?: string;
}

const STARTER_PROMPTS = [
  "Hello",
  "Explain how HTTP POST requests work in simple terms",
  "Help me plan a productive study schedule for the week",
];

function createMessageId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export default function App() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastFailedMessages, setLastFailedMessages] = useState<ChatMessage[] | null>(null);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const isSubmittingRef = useRef(false);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isLoading]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }, [input]);

  async function requestAssistantReply(conversation: ChatMessage[]): Promise<void> {
    if (isSubmittingRef.current) return;
    isSubmittingRef.current = true;
    setIsLoading(true);
    setError(null);
    setLastFailedMessages(null);

    const payload: ChatPayload = {
      messages: conversation.map(({ role, text }) => ({ role, text })),
    };

    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = (await response.json().catch(() => ({}))) as ChatResponse;

      if (!response.ok) {
        setError(data.error || "Something went wrong while contacting Bharath AI.");
        setLastFailedMessages(conversation);
        return;
      }

      const replyText = typeof data.reply === "string" ? data.reply.trim() : "";
      if (!replyText) {
        setError("Bharath AI returned an empty response. Please try again.");
        setLastFailedMessages(conversation);
        return;
      }

      const assistantMessage: ChatMessage = {
        id: createMessageId(),
        role: "model",
        text: replyText,
      };

      setMessages((prev) => [...prev, assistantMessage]);
    } catch {
      setError("Network error. Please check your connection and try again.");
      setLastFailedMessages(conversation);
    } finally {
      setIsLoading(false);
      isSubmittingRef.current = false;
    }
  }

  async function sendMessage(rawText: string): Promise<void> {
    const trimmed = rawText.trim();
    if (!trimmed) {
      setError("Please send a valid message to start chatting");
      return;
    }
    if (isLoading || isSubmittingRef.current) {
      return;
    }

    const userMessage: ChatMessage = {
      id: createMessageId(),
      role: "user",
      text: trimmed,
    };

    // Build the conversation synchronously so the POST body always includes the new message.
    const nextConversation = [...messages, userMessage];
    setMessages(nextConversation);
    setInput("");
    await requestAssistantReply(nextConversation);
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    void sendMessage(input);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>): void {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      void sendMessage(input);
    }
  }

  function handleNewChat(): void {
    if (isLoading) return;
    setMessages([]);
    setInput("");
    setError(null);
    setLastFailedMessages(null);
    textareaRef.current?.focus();
  }

  function handleRetry(): void {
    if (!lastFailedMessages || isLoading) return;
    void requestAssistantReply(lastFailedMessages);
  }

  const canSend = input.trim().length > 0 && !isLoading;

  return (
    <div className="flex h-dvh flex-col bg-zinc-950 text-zinc-100">
      <header className="shrink-0 border-b border-zinc-800/80 bg-zinc-950/90 backdrop-blur-sm">
        <div className="mx-auto flex h-14 w-full max-w-3xl items-center justify-between gap-4 px-4 sm:px-6">
          <span className="whitespace-nowrap text-base font-semibold tracking-tight text-zinc-100">
            Bharath AI
          </span>
          <button
            type="button"
            onClick={handleNewChat}
            disabled={isLoading || (messages.length === 0 && !error && !input)}
            className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-sm font-medium text-zinc-200 transition-colors hover:border-zinc-700 hover:bg-zinc-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            New Chat
          </button>
        </div>
      </header>

      <main className="flex-1 overflow-y-auto">
        <div className="mx-auto flex min-h-full w-full max-w-3xl flex-col px-4 py-6 sm:px-6">
          {messages.length === 0 ? (
            <div className="my-auto flex flex-col items-center py-12 text-center">
              <h1 className="text-balance text-2xl font-semibold tracking-tight text-zinc-100 sm:text-3xl">
                Bharath AI
              </h1>
              <p className="mt-2 max-w-md text-sm leading-relaxed text-zinc-400">
                Ask a question, draft an idea, or start a conversation.
              </p>
              <div className="mt-8 grid w-full max-w-lg gap-2.5 sm:grid-cols-1">
                {STARTER_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => void sendMessage(prompt)}
                    disabled={isLoading}
                    className="min-h-[44px] w-full rounded-xl border border-zinc-800 bg-zinc-900/70 px-4 py-3 text-left text-sm text-zinc-200 transition-colors hover:border-zinc-700 hover:bg-zinc-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-6 pb-4" aria-live="polite">
              {messages.map((message) =>
                message.role === "user" ? (
                  <div key={message.id} className="flex justify-end">
                    <div className="max-w-[85%] rounded-2xl border border-zinc-800 bg-zinc-900 px-4 py-2.5 text-[15px] leading-relaxed text-zinc-100 sm:max-w-[75%]">
                      <p className="whitespace-pre-wrap break-words">{message.text}</p>
                    </div>
                  </div>
                ) : (
                  <div key={message.id} className="flex flex-col items-start gap-1.5">
                    <span className="text-xs font-medium text-zinc-400">
                      Bharath AI
                    </span>
                    <div className="max-w-full text-[15px] leading-relaxed text-zinc-100">
                      <p className="whitespace-pre-wrap break-words">{message.text}</p>
                    </div>
                  </div>
                )
              )}

              {isLoading && (
                <div className="flex flex-col items-start gap-1.5" role="status">
                  <span className="text-xs font-medium text-zinc-400">
                    Bharath AI
                  </span>
                  <p className="text-sm text-zinc-400">Thinking...</p>
                </div>
              )}
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="mt-4 flex items-start justify-between gap-3 rounded-xl border border-red-900/70 bg-red-950/40 px-4 py-3 text-sm text-red-200"
            >
              <div className="flex items-start gap-2.5">
                <AlertCircle
                  className="mt-0.5 h-4 w-4 shrink-0 text-red-400"
                  aria-hidden="true"
                />
                <div className="space-y-1.5">
                  <p>{error}</p>
                  {lastFailedMessages && (
                    <button
                      type="button"
                      onClick={handleRetry}
                      disabled={isLoading}
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-red-200 underline underline-offset-4 transition-colors hover:text-red-100 disabled:opacity-50"
                    >
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      Retry
                    </button>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setLastFailedMessages(null);
                }}
                aria-label="Dismiss error"
                className="shrink-0 rounded-md p-1 text-red-300 transition-colors hover:bg-red-900/40 hover:text-red-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-400"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>
      </main>

      <footer className="shrink-0 border-t border-zinc-800/80 bg-zinc-950">
        <form
          onSubmit={handleSubmit}
          className="mx-auto w-full max-w-3xl px-4 py-3 sm:px-6 sm:py-4"
        >
          <div className="flex items-end gap-2 rounded-2xl border border-zinc-800 bg-zinc-900 p-2 focus-within:border-zinc-600">
            <label htmlFor="chat-input" className="sr-only">
              Message Bharath AI
            </label>
            <textarea
              id="chat-input"
              ref={textareaRef}
              rows={1}
              value={input}
              onChange={(event) => setInput(event.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Message Bharath AI..."
              disabled={isLoading}
              className="max-h-40 min-h-[40px] flex-1 resize-none bg-transparent px-2.5 py-2 text-[15px] leading-relaxed text-zinc-100 placeholder:text-zinc-500 focus:outline-none disabled:opacity-60"
            />
            <button
              type="submit"
              disabled={!canSend}
              aria-label="Send message"
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-zinc-100 text-zinc-950 transition-colors hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500 disabled:cursor-not-allowed disabled:bg-zinc-800 disabled:text-zinc-500"
            >
              <ArrowUp className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </form>
      </footer>
    </div>
  );
}
