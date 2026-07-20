'use client';

import type { AiMessage } from '@repo/types';
import { useEffect, useRef, useState } from 'react';
import { MessageSquarePlus, Send, Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { ApiError } from '@/lib/api-client';
import { cn } from '@/lib/utils';
import {
  useConversationMessages,
  useConversations,
  useCreateConversation,
  useSendMessage,
} from '@/features/assistant/hooks/use-assistant';

const SUGGESTED_QUESTIONS = [
  'Which are our top selling products?',
  'How are branch sales performing?',
  'What is our revenue this month?',
  'Which items are low on stock?',
  'How many orders are pending approval?',
];

function ProvenanceFooter({ message }: { message: AiMessage }) {
  const provenance = message.provenance;
  if (!provenance) return null;

  return (
    <div className="mt-2 flex flex-wrap items-center gap-1.5 border-t border-border/50 pt-2">
      <Badge variant="secondary" className="gap-1 text-[10px]">
        <Sparkles className="h-2.5 w-2.5" />
        {provenance.mode === 'deterministic'
          ? 'Deterministic analytics'
          : 'LLM generated'}
      </Badge>
      <span className="text-[11px] text-muted-foreground">
        Source: {provenance.source}
      </span>
      {provenance.period ? (
        <span className="text-[11px] text-muted-foreground">
          · {new Date(provenance.period.from).toLocaleDateString()} –{' '}
          {new Date(provenance.period.to).toLocaleDateString()}
        </span>
      ) : null}
      {provenance.tools?.length ? (
        <span className="text-[11px] text-muted-foreground">
          · via {provenance.tools.join(', ')}
        </span>
      ) : null}
    </div>
  );
}

function MessageBubble({ message }: { message: AiMessage }) {
  const isUser = message.role === 'USER';
  return (
    <div className={cn('flex', isUser ? 'justify-end' : 'justify-start')}>
      <div
        className={cn(
          'max-w-[85%] rounded-2xl px-4 py-3 text-sm shadow-sm',
          isUser
            ? 'rounded-br-md bg-primary text-primary-foreground'
            : 'rounded-bl-md border bg-card',
        )}
      >
        <p className="whitespace-pre-wrap leading-relaxed">{message.content}</p>
        {!isUser ? <ProvenanceFooter message={message} /> : null}
      </div>
    </div>
  );
}

export function AssistantPageClient() {
  const [activeId, setActiveId] = useState<string | null>(null);
  const [input, setInput] = useState('');
  const scrollRef = useRef<HTMLDivElement>(null);

  const conversationsQuery = useConversations();
  const messagesQuery = useConversationMessages(activeId ?? '');

  const createConversation = useCreateConversation({
    onError: (error) => {
      toast.error(
        error instanceof ApiError
          ? error.message
          : 'Failed to create conversation',
      );
    },
  });

  const sendMessage = useSendMessage({
    onError: (error) => {
      toast.error(
        error instanceof ApiError ? error.message : 'Failed to send message',
      );
    },
  });

  // Select the most recent conversation by default.
  useEffect(() => {
    const first = conversationsQuery.data?.[0];
    if (!activeId && first) {
      setActiveId(first.id);
    }
  }, [activeId, conversationsQuery.data]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight });
  }, [messagesQuery.data, sendMessage.isPending]);

  const busy = sendMessage.isPending || createConversation.isPending;

  const ask = async (content: string) => {
    const trimmed = content.trim();
    if (!trimmed || busy) return;
    setInput('');

    let conversationId = activeId;
    if (!conversationId) {
      const conversation = await createConversation.mutateAsync(
        trimmed.slice(0, 80),
      );
      conversationId = conversation.id;
      setActiveId(conversationId);
    }
    sendMessage.mutate({ conversationId, content: trimmed });
  };

  const messages = messagesQuery.data ?? [];

  return (
    <div className="flex h-[calc(100vh-8.5rem)] gap-4">
      {/* Conversation list */}
      <aside className="hidden w-64 shrink-0 flex-col rounded-xl border bg-card shadow-sm lg:flex">
        <div className="border-b p-3">
          <Button
            variant="outline"
            size="sm"
            className="w-full justify-start gap-2"
            disabled={createConversation.isPending}
            onClick={() => setActiveId(null)}
          >
            <MessageSquarePlus className="h-4 w-4" />
            New conversation
          </Button>
        </div>
        <div className="flex-1 overflow-y-auto p-2">
          {conversationsQuery.isLoading ? (
            <div className="space-y-2 p-1">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-9 rounded-md" />
              ))}
            </div>
          ) : conversationsQuery.isError ? (
            <p className="p-2 text-xs text-destructive">
              Failed to load conversations
            </p>
          ) : (conversationsQuery.data?.length ?? 0) === 0 ? (
            <p className="p-2 text-xs text-muted-foreground">
              No conversations yet.
            </p>
          ) : (
            conversationsQuery.data?.map((conversation) => (
              <button
                key={conversation.id}
                type="button"
                className={cn(
                  'block w-full truncate rounded-md px-3 py-2 text-left text-sm transition-colors',
                  conversation.id === activeId
                    ? 'bg-primary/10 font-medium text-primary'
                    : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                )}
                onClick={() => setActiveId(conversation.id)}
              >
                {conversation.title ?? 'Untitled conversation'}
              </button>
            ))
          )}
        </div>
      </aside>

      {/* Chat pane */}
      <div className="flex min-w-0 flex-1 flex-col rounded-xl border bg-card shadow-sm">
        <div className="flex items-center gap-2 border-b px-5 py-3">
          <Sparkles className="h-4 w-4 text-primary" />
          <div>
            <p className="text-sm font-semibold">Business Assistant</p>
            <p className="text-xs text-muted-foreground">
              Answers computed directly from your live data — no guesswork
            </p>
          </div>
          <Badge variant="secondary" className="ml-auto gap-1 text-[10px]">
            <Sparkles className="h-2.5 w-2.5" />
            Deterministic analytics
          </Badge>
        </div>

        <div ref={scrollRef} className="flex-1 space-y-4 overflow-y-auto p-5">
          {activeId && messagesQuery.isLoading ? (
            <div className="space-y-3">
              <Skeleton className="ml-auto h-12 w-2/3 rounded-2xl" />
              <Skeleton className="h-20 w-3/4 rounded-2xl" />
            </div>
          ) : messages.length === 0 && !sendMessage.isPending ? (
            <div className="flex h-full flex-col items-center justify-center text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-primary/10">
                <Sparkles className="h-6 w-6 text-primary" />
              </div>
              <h2 className="mt-4 text-lg font-semibold">
                Ask about your business
              </h2>
              <p className="mt-1 max-w-sm text-sm text-muted-foreground">
                Answers are computed deterministically from your orders,
                revenue, and inventory data.
              </p>
              <div className="mt-6 flex max-w-lg flex-wrap justify-center gap-2">
                {SUGGESTED_QUESTIONS.map((question) => (
                  <button
                    key={question}
                    type="button"
                    className="rounded-full border bg-background px-3.5 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground"
                    onClick={() => void ask(question)}
                  >
                    {question}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <>
              {messages.map((message) => (
                <MessageBubble key={message.id} message={message} />
              ))}
              {sendMessage.isPending ? (
                <div className="flex justify-start">
                  <div className="rounded-2xl rounded-bl-md border bg-card px-4 py-3 text-sm text-muted-foreground shadow-sm">
                    Analyzing your data…
                  </div>
                </div>
              ) : null}
            </>
          )}
        </div>

        <div className="border-t p-4">
          {messages.length > 0 ? (
            <div className="mb-3 flex flex-wrap gap-1.5">
              {SUGGESTED_QUESTIONS.slice(0, 3).map((question) => (
                <button
                  key={question}
                  type="button"
                  disabled={busy}
                  className="rounded-full border bg-background px-3 py-1 text-[11px] text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground disabled:opacity-50"
                  onClick={() => void ask(question)}
                >
                  {question}
                </button>
              ))}
            </div>
          ) : null}
          <form
            className="flex items-end gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              void ask(input);
            }}
          >
            <Textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void ask(input);
                }
              }}
              placeholder="Ask about revenue, products, branches, stock…"
              rows={1}
              className="min-h-10 flex-1 resize-none"
            />
            <Button type="submit" size="icon" disabled={busy || !input.trim()}>
              <Send className="h-4 w-4" />
            </Button>
          </form>
        </div>
      </div>
    </div>
  );
}
