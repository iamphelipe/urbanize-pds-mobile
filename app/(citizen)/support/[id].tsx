import { MaterialIcons } from '@expo/vector-icons';
import { useInfiniteQuery, useMutation, useQuery } from '@tanstack/react-query';
import { Href, router, useLocalSearchParams } from 'expo-router';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  ActivityIndicator,
  FlatList,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ConfirmModal } from '@/src/components/ConfirmModal';
import { EmptyState } from '@/src/components/EmptyState';
import { Loading } from '@/src/components/Loading';
import { Screen } from '@/src/components/Screen';
import { SupportStatusBadge } from '@/src/components/SupportStatusBadge';
import { isApiRequestError } from '@/src/lib/api';
import { queryClient } from '@/src/lib/queryClient';
import {
  createSupportClientMessageId,
  formatSupportDate,
  getSupportCategoryLabel,
  getSupportScopeLabel,
  isSupportTicketTerminal,
} from '@/src/lib/support';
import {
  joinSupportTicket,
  leaveSupportTicket,
  markSupportTicketReadRealtime,
  sendSupportMessageRealtime,
} from '@/src/lib/supportRealtime';
import { useSupportRealtime } from '@/src/providers/SupportRealtimeProvider';
import { supportService } from '@/src/services/supportService';
import { useAuthStore } from '@/src/store/authStore';
import { colors, radii, spacing } from '@/src/theme/theme';
import type {
  SupportMessage,
  SupportReadEvent,
  SupportTypingEvent,
} from '@/src/types/support';
import { supportReplySchema } from '@/src/validators/supportValidator';

export default function SupportTicketDetailScreen() {
  const params = useLocalSearchParams<{ id: string }>();
  const ticketId = Array.isArray(params.id) ? params.id[0] : params.id;
  const userId = useAuthStore((state) => state.user?.id ?? null);
  const authStatus = useAuthStore((state) => state.status);
  const canLoadPrivateData =
    authStatus === 'authenticated' && Boolean(userId);
  const { socket, isConnected } = useSupportRealtime();
  const insets = useSafeAreaInsets();
  const [reply, setReply] = useState('');
  const [sendError, setSendError] = useState<string | null>(null);
  const [isSending, setIsSending] = useState(false);
  const [typingParticipant, setTypingParticipant] = useState<string | null>(null);
  const [lastStaffReadAt, setLastStaffReadAt] = useState<string | null>(null);
  const [isCancelModalVisible, setIsCancelModalVisible] = useState(false);
  const listRef = useRef<FlatList<SupportMessage>>(null);
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastTypingSentAtRef = useRef(0);
  const lastReadRequestAtRef = useRef(0);
  const shouldScrollToEndRef = useRef(true);

  const ticketQuery = useQuery({
    enabled: Boolean(ticketId) && canLoadPrivateData,
    queryKey: ['support-ticket', userId, ticketId],
    queryFn: () => supportService.detail(ticketId),
  });
  const messagesQuery = useInfiniteQuery({
    enabled: Boolean(ticketId) && canLoadPrivateData,
    queryKey: ['support-messages', userId, ticketId],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) =>
      supportService.messages(ticketId, pageParam, 50),
    getNextPageParam: (lastPage) => lastPage.meta.nextCursor,
  });
  const cancelMutation = useMutation({
    mutationFn: () => supportService.updateStatus(ticketId, 'CANCELED'),
    onSuccess: (ticket) => {
      if (useAuthStore.getState().user?.id !== userId) {
        return;
      }

      setIsCancelModalVisible(false);
      queryClient.setQueryData(['support-ticket', userId, ticketId], ticket);
      void queryClient.invalidateQueries({ queryKey: ['support-tickets', userId] });
      void queryClient.invalidateQueries({ queryKey: ['support-ticket-unread', userId] });
    },
    onError: (error) => {
      setIsCancelModalVisible(false);
      setSendError(
        isApiRequestError(error)
          ? error.message
          : 'Não foi possível cancelar o atendimento.',
      );
    },
  });

  const messages = useMemo(() => {
    const orderedPages = [...(messagesQuery.data?.pages ?? [])].reverse();
    const uniqueMessages = new Map<string, SupportMessage>();

    orderedPages.forEach((page) => {
      page.data.forEach((message) => uniqueMessages.set(message.id, message));
    });

    return [...uniqueMessages.values()];
  }, [messagesQuery.data?.pages]);

  const markAsRead = useCallback(async () => {
    const now = Date.now();

    if (
      !canLoadPrivateData ||
      !ticketId ||
      now - lastReadRequestAtRef.current < 1000
    ) {
      return;
    }

    lastReadRequestAtRef.current = now;

    try {
      if (socket?.connected) {
        await markSupportTicketReadRealtime(socket, ticketId);
      } else {
        await supportService.markRead(ticketId);
      }
    } catch {
      if (socket?.connected) {
        await supportService.markRead(ticketId).catch(() => undefined);
      }
    } finally {
      void queryClient.invalidateQueries({ queryKey: ['support-tickets', userId] });
      void queryClient.invalidateQueries({ queryKey: ['support-ticket-unread', userId] });
    }
  }, [canLoadPrivateData, socket, ticketId, userId]);

  useEffect(() => {
    if (!canLoadPrivateData || !ticketId) {
      return;
    }

    if (!socket) {
      void markAsRead();
      return;
    }

    const joinAndRead = async () => {
      try {
        await joinSupportTicket(socket, ticketId);
        await markAsRead();
      } catch {
        await supportService.markRead(ticketId).catch(() => undefined);
      }
    };

    const handleMessage = (message: SupportMessage) => {
      if (message.ticketId !== ticketId) {
        return;
      }

      shouldScrollToEndRef.current = true;

      if (message.sender.role !== 'CITIZEN') {
        setTypingParticipant(null);
        void markAsRead();
      }
    };

    const handleTyping = (event: SupportTypingEvent) => {
      if (event.ticketId !== ticketId || event.role === 'CITIZEN') {
        return;
      }

      setTypingParticipant(event.displayName);

      if (typingTimeoutRef.current) {
        clearTimeout(typingTimeoutRef.current);
      }

      typingTimeoutRef.current = setTimeout(() => {
        setTypingParticipant(null);
      }, 2500);
    };

    const handleRead = (event: SupportReadEvent) => {
      if (event.ticketId === ticketId && event.readerRole !== 'CITIZEN') {
        setLastStaffReadAt(event.lastReadAt);
      }
    };

    socket.on('connect', joinAndRead);
    socket.on('support:message:created', handleMessage);
    socket.on('support:typing', handleTyping);
    socket.on('support:ticket:read', handleRead);

    if (socket.connected) {
      void joinAndRead();
    }

    return () => {
      socket.off('connect', joinAndRead);
      socket.off('support:message:created', handleMessage);
      socket.off('support:typing', handleTyping);
      socket.off('support:ticket:read', handleRead);
      leaveSupportTicket(socket, ticketId);

      if (typingTimeoutRef.current) {
        clearTimeout(typingTimeoutRef.current);
      }
    };
  }, [canLoadPrivateData, markAsRead, socket, ticketId]);

  useEffect(() => {
    if (messages.length > 0 && shouldScrollToEndRef.current) {
      const timeout = setTimeout(() => {
        listRef.current?.scrollToEnd({ animated: true });
        shouldScrollToEndRef.current = false;
      }, 80);

      return () => clearTimeout(timeout);
    }
  }, [messages.length]);

  function handleReplyChange(value: string) {
    setReply(value);
    setSendError(null);

    if (!value.trim() || !socket?.connected) {
      return;
    }

    const now = Date.now();

    if (now - lastTypingSentAtRef.current >= 1200) {
      lastTypingSentAtRef.current = now;
      socket.emit('support:typing', { ticketId });
    }
  }

  async function handleSend() {
    if (isSending) {
      return;
    }

    if (!canLoadPrivateData || !ticketId) {
      setSendError('Entre novamente para enviar mensagens.');
      return;
    }

    const validation = supportReplySchema.safeParse(reply);

    if (!validation.success) {
      setSendError(
        validation.error.issues[0]?.message ?? 'Escreva uma mensagem válida.',
      );
      return;
    }

    const payload = {
      content: validation.data,
      visibility: 'PUBLIC' as const,
      clientMessageId: createSupportClientMessageId(),
    };

    setIsSending(true);
    setSendError(null);

    try {
      if (socket?.connected) {
        try {
          await sendSupportMessageRealtime(socket, ticketId, payload);
        } catch {
          await supportService.sendMessage(ticketId, payload);
        }
      } else {
        await supportService.sendMessage(ticketId, payload);
      }

      setReply('');
      shouldScrollToEndRef.current = true;
      await Promise.all([
        messagesQuery.refetch(),
        ticketQuery.refetch(),
        queryClient.invalidateQueries({ queryKey: ['support-tickets', userId] }),
        queryClient.invalidateQueries({ queryKey: ['support-ticket-unread', userId] }),
      ]);
      await markAsRead();
    } catch (error) {
      setSendError(
        isApiRequestError(error)
          ? error.message
          : 'Não foi possível enviar a mensagem. Tente novamente.',
      );
    } finally {
      setIsSending(false);
    }
  }

  if (ticketQuery.isLoading || messagesQuery.isLoading) {
    return <Loading message="Abrindo a conversa..." />;
  }

  if (ticketQuery.isError || !ticketQuery.data) {
    return (
      <Screen>
        <EmptyState
          description="Volte para a lista e abra o atendimento novamente."
          title="Atendimento não encontrado"
        />
      </Screen>
    );
  }

  const ticket = ticketQuery.data;
  const isTerminal = isSupportTicketTerminal(ticket.status);
  const canCancel = !isTerminal && ticket.status !== 'RESOLVED';
  const keyboardVerticalOffset =
    Platform.OS === 'android' ? insets.bottom + spacing.sm : 0;

  function handleComposerFocus() {
    shouldScrollToEndRef.current = true;

    setTimeout(() => {
      listRef.current?.scrollToEnd({ animated: true });
      shouldScrollToEndRef.current = false;
    }, 250);
  }

  return (
    <Screen
      keyboardVerticalOffset={keyboardVerticalOffset}
      scroll={false}
      style={styles.screen}>
      <View style={styles.container}>
        <View style={styles.ticketHeader}>
          <View style={styles.ticketHeaderTop}>
            <View style={styles.ticketHeaderText}>
              <Text style={styles.scope}>{getSupportScopeLabel(ticket.scope)}</Text>
              <Text numberOfLines={1} style={styles.title}>
                {getSupportCategoryLabel(ticket.category)}
              </Text>
              <Text style={styles.protocol}>{ticket.protocol}</Text>
            </View>
            <SupportStatusBadge status={ticket.status} />
          </View>

          <View style={styles.responsibleRow}>
            <MaterialIcons color={colors.primary} name="support-agent" size={19} />
            <Text style={styles.responsibleText}>
              Atendimento: {ticket.responsibleLabel}
            </Text>
          </View>

          {ticket.serviceRequest ? (
            <Pressable
              accessibilityRole="button"
              onPress={() =>
                router.push({
                  pathname: '/requests/[id]',
                  params: { id: ticket.serviceRequest?.id },
                } as unknown as Href)
              }
              style={({ pressed }) => [
                styles.relatedRequest,
                pressed && styles.pressed,
              ]}
            >
              <MaterialIcons color={colors.primary} name="assignment" size={18} />
              <Text numberOfLines={1} style={styles.relatedRequestText}>
                Solicitação: {ticket.serviceRequest.categoryName}
              </Text>
              <MaterialIcons color={colors.primary} name="chevron-right" size={21} />
            </Pressable>
          ) : null}

          <View style={styles.headerActions}>
            <View style={styles.connectionRow}>
              <View
                style={[
                  styles.connectionDot,
                  isConnected
                    ? styles.connectionDotOnline
                    : styles.connectionDotOffline,
                ]}
              />
              <Text style={styles.connectionLabel}>
                {isConnected ? 'Conectado em tempo real' : 'Envio seguro pela API'}
              </Text>
            </View>

            {canCancel ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => setIsCancelModalVisible(true)}
                style={({ pressed }) => [
                  styles.cancelButton,
                  pressed && styles.pressed,
                ]}
              >
                <Text style={styles.cancelButtonText}>Cancelar</Text>
              </Pressable>
            ) : null}
          </View>
        </View>

        <FlatList
          ListEmptyComponent={
            messagesQuery.isError ? (
              <View style={styles.messagesFeedback}>
                <EmptyState
                  description="Atualize a conversa para tentar novamente."
                  title="Não foi possível carregar as mensagens"
                />
              </View>
            ) : null
          }
          ListHeaderComponent={
            messagesQuery.hasNextPage ? (
              <Pressable
                disabled={messagesQuery.isFetchingNextPage}
                onPress={() => {
                  shouldScrollToEndRef.current = false;
                  void messagesQuery.fetchNextPage();
                }}
                style={styles.loadOlderButton}
              >
                {messagesQuery.isFetchingNextPage ? (
                  <ActivityIndicator color={colors.primary} size="small" />
                ) : (
                  <Text style={styles.loadOlderText}>Carregar mensagens anteriores</Text>
                )}
              </Pressable>
            ) : null
          }
          contentContainerStyle={styles.messagesContent}
          data={messages}
          keyExtractor={(message) => message.id}
          keyboardDismissMode="interactive"
          keyboardShouldPersistTaps="handled"
          maintainVisibleContentPosition={{ minIndexForVisible: 0 }}
          onContentSizeChange={() => {
            if (shouldScrollToEndRef.current) {
              listRef.current?.scrollToEnd({ animated: false });
              shouldScrollToEndRef.current = false;
            }
          }}
          ref={listRef}
          renderItem={({ item }) => <MessageBubble message={item} />}
          showsVerticalScrollIndicator={false}
        />

        <View style={styles.activityArea}>
          {typingParticipant ? (
            <Text style={styles.typingText}>{typingParticipant} está digitando...</Text>
          ) : lastStaffReadAt ? (
            <Text style={styles.readText}>
              Visualizado pelo atendimento às{' '}
              {new Date(lastStaffReadAt).toLocaleTimeString('pt-BR', {
                hour: '2-digit',
                minute: '2-digit',
              })}
            </Text>
          ) : null}
        </View>

        {isTerminal ? (
          <View style={styles.terminalNotice}>
            <MaterialIcons color={colors.textMuted} name="lock" size={19} />
            <Text style={styles.terminalText}>
              Este atendimento está encerrado e não aceita novas mensagens.
            </Text>
          </View>
        ) : (
          <View style={styles.composerArea}>
            {ticket.status === 'RESOLVED' ? (
              <Text style={styles.reopenHint}>
                Se o problema continuar, sua resposta reabrirá o atendimento.
              </Text>
            ) : null}

            {sendError ? <Text style={styles.sendError}>{sendError}</Text> : null}

            <View style={styles.composerRow}>
              <TextInput
                accessibilityLabel="Mensagem para o atendimento"
                maxLength={4000}
                multiline
                onChangeText={handleReplyChange}
                onFocus={handleComposerFocus}
                placeholder="Digite sua mensagem..."
                placeholderTextColor={colors.textMuted}
                style={styles.composerInput}
                value={reply}
              />

              <Pressable
                accessibilityLabel="Enviar mensagem"
                accessibilityRole="button"
                disabled={isSending || reply.trim().length < 5}
                onPress={handleSend}
                style={({ pressed }) => [
                  styles.sendButton,
                  (isSending || reply.trim().length < 5) && styles.sendButtonDisabled,
                  pressed && styles.pressed,
                ]}
              >
                {isSending ? (
                  <ActivityIndicator color={colors.surface} size="small" />
                ) : (
                  <MaterialIcons color={colors.surface} name="send" size={22} />
                )}
              </Pressable>
            </View>
          </View>
        )}
      </View>

      <ConfirmModal
        cancelLabel="Voltar"
        confirmLabel="Cancelar atendimento"
        description="A conversa será encerrada e não aceitará novas mensagens. Essa ação não cancela uma solicitação urbana relacionada."
        isLoading={cancelMutation.isPending}
        onCancel={() => setIsCancelModalVisible(false)}
        onConfirm={() => cancelMutation.mutate()}
        title="Cancelar atendimento?"
        visible={isCancelModalVisible}
      />
    </Screen>
  );
}

function MessageBubble({ message }: { message: SupportMessage }) {
  const isSystem = message.type === 'SYSTEM';
  const isMine = message.sender.role === 'CITIZEN';

  if (isSystem) {
    return (
      <View style={styles.systemMessage}>
        <MaterialIcons color={colors.textMuted} name="info-outline" size={16} />
        <Text style={styles.systemMessageText}>{message.content}</Text>
      </View>
    );
  }

  return (
    <View style={[styles.messageRow, isMine && styles.messageRowMine]}>
      <View style={[styles.messageBubble, isMine ? styles.mineBubble : styles.staffBubble]}>
        <Text style={[styles.senderName, isMine && styles.mineText]}>
          {isMine ? 'Você' : message.sender.displayName}
        </Text>
        <Text style={[styles.messageText, isMine && styles.mineText]}>
          {message.content}
        </Text>
        <Text style={[styles.messageDate, isMine && styles.mineDate]}>
          {formatSupportDate(message.createdAt)}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    paddingBottom: spacing.sm,
  },
  container: {
    flex: 1,
    gap: spacing.sm,
  },
  ticketHeader: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: radii.lg,
    borderWidth: 1,
    gap: spacing.sm,
    padding: spacing.md,
  },
  ticketHeaderTop: {
    alignItems: 'flex-start',
    flexDirection: 'row',
    gap: spacing.sm,
    justifyContent: 'space-between',
  },
  ticketHeaderText: {
    flex: 1,
    gap: 2,
    minWidth: 0,
  },
  scope: {
    color: colors.primary,
    fontSize: 11,
    fontWeight: '900',
    textTransform: 'uppercase',
  },
  title: {
    color: colors.text,
    fontSize: 18,
    fontWeight: '900',
  },
  protocol: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: '700',
  },
  responsibleRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: spacing.sm,
  },
  responsibleText: {
    color: colors.text,
    flex: 1,
    fontSize: 13,
    fontWeight: '800',
  },
  relatedRequest: {
    alignItems: 'center',
    backgroundColor: colors.surfaceMuted,
    borderRadius: radii.md,
    flexDirection: 'row',
    gap: spacing.sm,
    padding: spacing.sm,
  },
  relatedRequestText: {
    color: colors.primaryDark,
    flex: 1,
    fontSize: 12,
    fontWeight: '800',
  },
  headerActions: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  connectionRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 6,
  },
  connectionDot: {
    borderRadius: 5,
    height: 9,
    width: 9,
  },
  connectionDotOnline: {
    backgroundColor: colors.success,
  },
  connectionDotOffline: {
    backgroundColor: colors.warning,
  },
  connectionLabel: {
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: '700',
  },
  cancelButton: {
    borderColor: colors.danger,
    borderRadius: radii.sm,
    borderWidth: 1,
    paddingHorizontal: spacing.sm,
    paddingVertical: 6,
  },
  cancelButtonText: {
    color: colors.danger,
    fontSize: 11,
    fontWeight: '900',
  },
  messagesContent: {
    flexGrow: 1,
    gap: spacing.sm,
    paddingVertical: spacing.sm,
  },
  messagesFeedback: {
    flex: 1,
    justifyContent: 'center',
  },
  loadOlderButton: {
    alignItems: 'center',
    padding: spacing.sm,
  },
  loadOlderText: {
    color: colors.primary,
    fontSize: 12,
    fontWeight: '800',
  },
  messageRow: {
    alignItems: 'flex-start',
  },
  messageRowMine: {
    alignItems: 'flex-end',
  },
  messageBubble: {
    borderRadius: 18,
    gap: spacing.xs,
    maxWidth: '86%',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  mineBubble: {
    backgroundColor: colors.primary,
    borderBottomRightRadius: 5,
  },
  staffBubble: {
    backgroundColor: colors.surface,
    borderBottomLeftRadius: 5,
    borderColor: colors.border,
    borderWidth: 1,
  },
  senderName: {
    color: colors.primary,
    fontSize: 11,
    fontWeight: '900',
  },
  messageText: {
    color: colors.text,
    fontSize: 15,
    lineHeight: 21,
  },
  messageDate: {
    color: colors.textMuted,
    fontSize: 10,
  },
  mineText: {
    color: colors.surface,
  },
  mineDate: {
    color: colors.primaryLight,
  },
  systemMessage: {
    alignItems: 'center',
    alignSelf: 'center',
    backgroundColor: colors.surfaceMuted,
    borderRadius: radii.md,
    flexDirection: 'row',
    gap: spacing.xs,
    maxWidth: '92%',
    paddingHorizontal: spacing.sm,
    paddingVertical: 7,
  },
  systemMessageText: {
    color: colors.textMuted,
    flexShrink: 1,
    fontSize: 11,
    fontWeight: '700',
    lineHeight: 16,
  },
  activityArea: {
    minHeight: 17,
  },
  typingText: {
    color: colors.primary,
    fontSize: 11,
    fontStyle: 'italic',
    fontWeight: '700',
  },
  readText: {
    color: colors.textMuted,
    fontSize: 10,
    textAlign: 'right',
  },
  terminalNotice: {
    alignItems: 'center',
    backgroundColor: colors.surfaceMuted,
    borderRadius: radii.md,
    flexDirection: 'row',
    gap: spacing.sm,
    padding: spacing.md,
  },
  terminalText: {
    color: colors.textMuted,
    flex: 1,
    fontSize: 12,
    fontWeight: '700',
    lineHeight: 17,
  },
  composerArea: {
    gap: spacing.xs,
  },
  reopenHint: {
    color: colors.info,
    fontSize: 11,
    fontWeight: '700',
  },
  sendError: {
    color: colors.danger,
    fontSize: 11,
    fontWeight: '700',
  },
  composerRow: {
    alignItems: 'flex-end',
    flexDirection: 'row',
    gap: spacing.sm,
  },
  composerInput: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: 20,
    borderWidth: 1,
    color: colors.text,
    flex: 1,
    fontSize: 14,
    lineHeight: 19,
    maxHeight: 112,
    minHeight: 48,
    paddingHorizontal: spacing.md,
    paddingVertical: 12,
  },
  sendButton: {
    alignItems: 'center',
    backgroundColor: colors.primary,
    borderRadius: 24,
    height: 48,
    justifyContent: 'center',
    width: 48,
  },
  sendButtonDisabled: {
    opacity: 0.5,
  },
  pressed: {
    opacity: 0.82,
  },
});
