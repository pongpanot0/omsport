'use client';

import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationOptions,
} from '@tanstack/react-query';
import type { AiConversation, AiInsightResponse } from '@repo/types';
import { aiApi } from '@/lib/business-api';

export const assistantKeys = {
  all: ['assistant'] as const,
  conversations: () => [...assistantKeys.all, 'conversations'] as const,
  messages: (conversationId: string) =>
    [...assistantKeys.all, 'messages', conversationId] as const,
};

export function useConversations() {
  return useQuery({
    queryKey: assistantKeys.conversations(),
    queryFn: aiApi.listConversations,
  });
}

export function useConversationMessages(conversationId: string) {
  return useQuery({
    queryKey: assistantKeys.messages(conversationId),
    queryFn: () => aiApi.listMessages(conversationId),
    enabled: !!conversationId,
  });
}

export function useCreateConversation(
  options?: Omit<
    UseMutationOptions<AiConversation, Error, string | undefined>,
    'mutationFn'
  >,
) {
  const queryClient = useQueryClient();
  return useMutation({
    ...options,
    mutationFn: (title?: string) =>
      aiApi.createConversation(title ? { title } : {}),
    onSuccess: (...args) => {
      void queryClient.invalidateQueries({
        queryKey: assistantKeys.conversations(),
      });
      options?.onSuccess?.(...args);
    },
  });
}

type SendMessageVars = { conversationId: string; content: string };

export function useSendMessage(
  options?: Omit<
    UseMutationOptions<AiInsightResponse, Error, SendMessageVars>,
    'mutationFn'
  >,
) {
  const queryClient = useQueryClient();
  return useMutation({
    ...options,
    mutationFn: ({ conversationId, content }: SendMessageVars) =>
      aiApi.sendMessage(conversationId, content),
    onSuccess: (data, vars, ...rest) => {
      void queryClient.invalidateQueries({
        queryKey: assistantKeys.messages(vars.conversationId),
      });
      void queryClient.invalidateQueries({
        queryKey: assistantKeys.conversations(),
      });
      options?.onSuccess?.(data, vars, ...rest);
    },
  });
}
