"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import { ArrowLeft, AudioLines, Bot, Check, Copy, History, ImagePlus, MessageSquareText, PanelLeft, PanelRight, Plus, Send, Sparkles, SquarePen, Trash2, User, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  deleteConversationAction,
  loadConversationDetailAction,
  loadConversationsAction,
  sendAssistantMessageAction,
} from "@/app/[locale]/farmer-actions";
import { Markdown } from "./markdown";
import { PRE_SUGGESTED_PROMPTS, type AiAction, type AiWindow, type ChatMessageItem, type ConversationSummary } from "@/server/farmer/ai-types";
import { AddCashDialog, AddTaskDialog } from "@/components/farmer/task-and-cashflow-cards";
import { AddCropDialog } from "@/components/farmer/land-and-crop-cards";
import { ComposeDialog } from "@/components/farmer/community-compose";
import { MicButton, SpeakButton, textIconButton } from "@/components/voice/voice";
import { VoiceChat, plainText } from "@/components/farmer/voice-chat";

const subBarButton = "grid size-11 shrink-0 place-items-center rounded-full text-primary outline-none transition-colors hover:bg-primary/10 focus-visible:bg-primary/10";

function formatDateTime(iso: string, locale: string) {
  try {
    return new Date(iso).toLocaleDateString(locale === "bn" ? "bn-BD" : "en-GB", {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return iso.slice(0, 10);
  }
}

export function KrishiAiAssistant({
  contextPostId = null,
  onContextUsed,
  autoPrompt = null,
  onOpenWindow,
  onAutoPromptUsed,
  layout = "card",
}: {
  contextPostId?: string | null;
  onContextUsed?: () => void;
  /** A prompt to fill into the input and send once, e.g. from an alert's "AI Help" button. */
  autoPrompt?: string | null;
  onAutoPromptUsed?: () => void;
  /** "window" fills the mobile Krishi AI window: a sub top bar and a chat-list drawer instead of the card header. */
  layout?: "card" | "window";
  /** Opens an app window Krishi AI was asked to open. */
  onOpenWindow?: (window: AiWindow) => void;
} = {}) {
  const inWindow = layout === "window";
  const [chatsOpen, setChatsOpen] = useState(false);
  const t = useTranslations("assistant");
  const locale = useLocale();

  const [view, setView] = useState<"chat" | "history">("chat");
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [currentConvId, setCurrentConvId] = useState<string | null>(null);
  const [currentConvTitle, setCurrentConvTitle] = useState<string>("");
  const [messages, setMessages] = useState<ChatMessageItem[]>([]);
  const [inputPrompt, setInputPrompt] = useState("");
  // A photo to send with the next message, already shrunk; photos shown in this session's sent messages.
  const [photo, setPhoto] = useState<string | null>(null);
  const [sentPhotos, setSentPhotos] = useState<Record<string, string>>({});
  const photoInput = useRef<HTMLInputElement>(null);
  const [isSending, startSendTransition] = useTransition();
  const [historyLoading, setHistoryLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  // A form Krishi AI filled in, open for the farmer to check; replies whose form was saved.
  const [form, setForm] = useState<{ messageId: string; action: AiAction } | null>(null);
  const [savedForms, setSavedForms] = useState<ReadonlySet<string>>(new Set());
  const [voiceMode, setVoiceMode] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const formSaved = () => { if (form) setSavedForms((done) => new Set(done).add(form.messageId)); setForm(null); };

  const scrollRef = useRef<HTMLDivElement>(null);
  const counterRef = useRef(0);

  // Auto-scroll to bottom of chat
  useEffect(() => {
    if (view === "chat" && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, isSending, view]);

  const loadHistory = () => {
    setHistoryLoading(true);
    loadConversationsAction()
      .then((res) => {
        if (res.ok) {
          setConversations(res.data);
        }
      })
      .finally(() => setHistoryLoading(false));
  };

  const handleOpenHistory = () => {
    setView("history");
    loadHistory();
  };
  const toggleChats = () => {
    if (!chatsOpen) loadHistory();
    setChatsOpen(!chatsOpen);
  };

  const handleStartNewChat = () => {
    setChatsOpen(false);
    setCurrentConvId(null);
    setCurrentConvTitle("");
    setMessages([]);
    setErrorMessage("");
    setView("chat");
  };

  const handleSelectConversation = (convId: string) => {
    setView("chat");
    setChatsOpen(false);
    setErrorMessage("");
    loadConversationDetailAction(convId).then((res) => {
      if (res.ok) {
        setCurrentConvId(res.data.id);
        setCurrentConvTitle(res.data.title);
        setMessages(res.data.messages);
      }
    });
  };

  const handleDeleteConversation = (e: React.MouseEvent, convId: string) => {
    e.stopPropagation();
    deleteConversationAction(convId, locale).then((res) => {
      if (res.ok) {
        setConversations((prev) => prev.filter((c) => c.id !== convId));
        if (currentConvId === convId) {
          handleStartNewChat();
        }
      }
    });
  };

  const choosePhoto = async (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) return setErrorMessage(t("photoInvalid"));
    try {
      setPhoto(await shrinkPhoto(file));
      setErrorMessage("");
    } catch {
      setErrorMessage(t("photoInvalid"));
    }
  };

  const handleSendMessage = (promptText: string, withPhoto: string | null = null) => {
    const trimmed = promptText.trim();
    if ((!trimmed && !withPhoto) || isSending) return;

    setErrorMessage("");
    setInputPrompt("");
    setPhoto(null);

    // Optimistically add user message
    counterRef.current += 1;
    const tempId = `temp-${counterRef.current}`;
    const optimisticUserMsg: ChatMessageItem = {
      id: tempId,
      role: "user",
      content: trimmed || "📷",
      createdAt: "",
    };
    setMessages((prev) => [...prev, optimisticUserMsg]);
    if (withPhoto) setSentPhotos((prev) => ({ ...prev, [tempId]: withPhoto }));

    startSendTransition(async () => {
      const res = await sendAssistantMessageAction(
        {
          conversationId: currentConvId ?? undefined,
          prompt: trimmed,
          locale,
          image: withPhoto ?? undefined,
          contextPostId: currentConvId ? undefined : contextPostId ?? undefined,
        },
        locale
      );

      if (res.ok) {
        // The community post context applies only to the chat it started.
        if (!currentConvId && contextPostId) onContextUsed?.();
        setCurrentConvId(res.data.conversationId);
        setCurrentConvTitle(res.data.conversationTitle);
        setMessages((prev) => {
          // Replace optimistic user message and append assistant message
          const withoutTemp = prev.filter((m) => m.id !== tempId);
          return [...withoutTemp, res.data.userMessage, res.data.assistantMessage];
        });
        if (withPhoto) setSentPhotos((prev) => ({ ...prev, [res.data.userMessage.id]: withPhoto }));
        const action = res.data.assistantMessage.action;
        if (action?.type === "open") onOpenWindow?.(action.window);
        else if (action) setForm({ messageId: res.data.assistantMessage.id, action });
      } else {
        setErrorMessage(res.message);
        // Keep the farmer's photo and words so they can try again.
        setMessages((prev) => prev.filter((m) => m.id !== tempId));
        setInputPrompt(trimmed);
        setPhoto(withPhoto);
      }
    });
  };

  // Send an auto prompt once. The ref keeps React Strict Mode's second effect run from sending it twice.
  const autoSentRef = useRef<string | null>(null);
  useEffect(() => {
    if (!autoPrompt || autoSentRef.current === autoPrompt) return;
    autoSentRef.current = autoPrompt;
    setInputPrompt(autoPrompt);
    handleSendMessage(autoPrompt);
    onAutoPromptUsed?.();
    // handleSendMessage reads the latest state on each render; this effect only reacts to a new prompt.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoPrompt]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    handleSendMessage(inputPrompt, photo);
  };

  return (
    <div
      className={inWindow
        // Fills the space between the app's top and bottom bars, on the app background.
        ? "fixed inset-x-0 bottom-[calc(4.25rem+env(safe-area-inset-bottom))] top-[calc(4rem+1px+env(safe-area-inset-top))] lg:bottom-0 lg:left-72 lg:max-w-3xl mx-auto flex max-w-lg flex-col overflow-hidden bg-background"
        : "flex h-[min(82vh,46rem)] flex-col rounded-3xl border border-border bg-card shadow-sm overflow-hidden"}
      data-testid="krishi-ai-assistant"
    >
      {inWindow && (
        <div className="relative flex h-12 shrink-0 items-center border-b border-border px-1">
          <button type="button" aria-label={t(chatsOpen ? "closeChatList" : "openChatList")} aria-expanded={chatsOpen} onClick={toggleChats} className={subBarButton}>
            {chatsOpen ? <PanelLeft aria-hidden="true" className="size-5" /> : <PanelRight aria-hidden="true" className="size-5" />}
          </button>
          <h2 className="min-w-0 flex-1 truncate px-2 text-center text-sm font-semibold">{currentConvTitle || t("newChatShort")}</h2>
          <button type="button" aria-label={t(voiceMode ? "textChat" : "voiceChat")} aria-pressed={voiceMode} onClick={() => setVoiceMode((on) => !on)} className={subBarButton}>
            {voiceMode ? <MessageSquareText aria-hidden="true" className="size-5" /> : <AudioLines aria-hidden="true" className="size-5" />}
          </button>
          <button type="button" aria-label={t("newChatShort")} onClick={handleStartNewChat} className={subBarButton}>
            <SquarePen aria-hidden="true" className="size-5" />
          </button>
        </div>
      )}
      {inWindow && chatsOpen && (
        <div className="absolute inset-x-0 bottom-0 top-12 z-10 flex">
          <nav aria-label={t("previousChats")} className="flex w-[82%] max-w-xs flex-col overflow-y-auto border-r border-border bg-background shadow-xl">
            <button type="button" onClick={handleStartNewChat} className="flex h-12 w-full shrink-0 items-center gap-3 px-4 text-sm font-semibold text-primary outline-none hover:bg-primary/10 focus-visible:bg-primary/10">
              <SquarePen aria-hidden="true" className="size-5" />{t("newChatShort")}
            </button>
            <h3 className="px-4 pb-1 pt-4 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t("previousChats")}</h3>
            {historyLoading && <div className="space-y-2 px-4 py-2">{[0, 1, 2].map((i) => <div key={i} className="h-9 animate-pulse rounded-lg bg-muted" />)}</div>}
            {!historyLoading && conversations.length === 0 && <p className="px-4 py-3 text-sm text-muted-foreground">{t("noHistory")}</p>}
            {!historyLoading && conversations.length > 0 && (
              <ul>
                {conversations.map((conv) => (
                  <li key={conv.id} className={`flex items-center ${currentConvId === conv.id ? "bg-primary/10" : ""}`}>
                    <button type="button" onClick={() => handleSelectConversation(conv.id)} className="min-w-0 flex-1 truncate px-4 py-3 text-left text-sm outline-none hover:bg-muted focus-visible:bg-muted">
                      {conv.title}
                    </button>
                    <button type="button" aria-label={t("deleteChatNamed", { title: conv.title })} onClick={(e) => handleDeleteConversation(e, conv.id)} className="grid size-11 shrink-0 place-items-center text-primary outline-none hover:bg-muted focus-visible:bg-muted">
                      <Trash2 aria-hidden="true" className="size-4.5" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </nav>
          <button type="button" aria-label={t("closeChatList")} tabIndex={-1} onClick={() => setChatsOpen(false)} className="flex-1 bg-black/30" />
        </div>
      )}

      {/* Top Header */}
      {!inWindow && (
      <div className="flex items-center justify-between border-b border-border bg-card/80 px-4 py-3 sm:px-6">
        <div className="flex items-center gap-3 min-w-0">
          {view === "history" ? (
            <button
              type="button"
              onClick={() => setView("chat")}
              className="grid size-9 place-items-center rounded-xl text-muted-foreground hover:bg-muted hover:text-foreground"
              aria-label={t("backToChat")}
            >
              <ArrowLeft className="size-5" aria-hidden="true" />
            </button>
          ) : (
            <div className="grid size-9 shrink-0 place-items-center rounded-xl bg-primary text-primary-foreground">
              <Bot className="size-5" aria-hidden="true" />
            </div>
          )}

          <div className="min-w-0">
            <h2 className="truncate font-semibold text-sm sm:text-base">
              {view === "history" ? t("historyTitle") : currentConvTitle || t("title")}
            </h2>
            <p className="truncate text-xs text-muted-foreground">
              {view === "history" ? t("historySubtitle") : t("subtitle")}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {view === "chat" ? (
            <>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleStartNewChat}
                className="text-xs"
              >
                <Plus className="size-4" aria-hidden="true" />
                <span className="hidden sm:inline">{t("newChat")}</span>
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={handleOpenHistory}
                className="text-xs"
              >
                <History className="size-4" aria-hidden="true" />
                <span className="hidden sm:inline">{t("chatHistory")}</span>
              </Button>
            </>
          ) : (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleStartNewChat}
              className="text-xs"
            >
              <Plus className="size-4" aria-hidden="true" />
              {t("newChat")}
            </Button>
          )}
        </div>
      </div>

      )}

      {/* Main Container */}
      {view === "history" && !inWindow ? (
        /* History View */
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-3">
          {historyLoading && (
            <div className="space-y-3 animate-pulse">
              <div className="h-16 rounded-2xl bg-muted" />
              <div className="h-16 rounded-2xl bg-muted" />
              <div className="h-16 rounded-2xl bg-muted" />
            </div>
          )}

          {!historyLoading && conversations.length === 0 && (
            <div className="rounded-3xl border border-dashed border-border p-8 text-center my-8">
              <History className="mx-auto size-10 text-primary" aria-hidden="true" />
              <p className="mt-3 text-sm text-muted-foreground">{t("noHistory")}</p>
              <Button type="button" variant="outline" size="sm" onClick={handleStartNewChat} className="mt-4">
                {t("newChat")}
              </Button>
            </div>
          )}

          {!historyLoading &&
            conversations.map((conv) => (
              <div
                key={conv.id}
                onClick={() => handleSelectConversation(conv.id)}
                className={`group flex items-center justify-between gap-3 rounded-2xl border p-4 cursor-pointer transition ${
                  currentConvId === conv.id
                    ? "border-primary bg-primary-soft"
                    : "border-border bg-card hover:border-primary/40 hover:bg-muted/40"
                }`}
              >
                <div className="min-w-0 flex-1">
                  <h3 className="truncate font-medium text-sm text-foreground">{conv.title}</h3>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {formatDateTime(conv.updatedAt, locale)}
                  </p>
                </div>
                <button
                  type="button"
                  title={t("deleteChat")}
                  aria-label={t("deleteChat")}
                  onClick={(e) => handleDeleteConversation(e, conv.id)}
                  className="rounded-lg p-2 text-muted-foreground hover:bg-destructive-soft hover:text-destructive opacity-70 group-hover:opacity-100 transition"
                >
                  <Trash2 className="size-4" aria-hidden="true" />
                </button>
              </div>
            ))}
        </div>
      ) : voiceMode ? (
        <VoiceChat messages={messages} sending={isSending} error={errorMessage} onAsk={(text) => handleSendMessage(text)} />
      ) : (
        /* Chat View */
        <div className="flex flex-1 flex-col min-h-0">
          <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
            {/* Empty State / Pre-suggested Prompts */}
            {messages.length === 0 && (
              <div className="my-auto max-w-2xl mx-auto space-y-6 text-center py-6">
                {!inWindow && (
                  <div className="mx-auto grid size-14 place-items-center rounded-2xl bg-primary-soft text-primary">
                    <Sparkles className="size-7" aria-hidden="true" />
                  </div>
                )}
                <div>
                  <h3 className="text-lg font-semibold text-foreground sm:text-xl">
                    {t("emptyTitle")}
                  </h3>
                  {!inWindow && (
                    <p className="mt-1 text-xs sm:text-sm text-muted-foreground">
                      {t("emptySubtitle")}
                    </p>
                  )}
                </div>

                <div className="text-left space-y-3 pt-2">
                  <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    {t("suggestedPrompts")}
                  </p>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {PRE_SUGGESTED_PROMPTS.map((prompt) => {
                      const text = locale === "bn" ? prompt.bn : prompt.en;
                      return (
                        <button
                          key={prompt.topicId}
                          type="button"
                          onClick={() => handleSendMessage(text)}
                          className="flex items-start gap-2.5 rounded-2xl border border-border bg-card p-3.5 text-left text-xs font-medium leading-relaxed transition hover:border-primary/50 hover:bg-primary-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                        >
                          <Sparkles className="size-4 text-primary shrink-0 mt-0.5" aria-hidden="true" />
                          <span>{text}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {/* Message Stream */}
            {messages.map((message) => {
              const isUser = message.role === "user";
              return (
                <div
                  key={message.id}
                  className={`flex gap-3 ${isUser ? "justify-end" : "justify-start"}`}
                >
                  {!isUser && (
                    <div className="grid size-8 shrink-0 place-items-center rounded-full bg-primary-soft text-primary mt-1">
                      <Bot className="size-4" aria-hidden="true" />
                    </div>
                  )}

                  <div className={`space-y-2 max-w-[85%] sm:max-w-[75%]`}>
                    <div
                      data-message-role={message.role}
                      className={`rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                        isUser
                          ? "bg-primary text-primary-foreground font-medium rounded-br-none"
                          : "border border-border bg-card text-foreground rounded-bl-none shadow-sm"
                      }`}
                    >
                      {isUser && sentPhotos[message.id] && (
                        // eslint-disable-next-line @next/next/no-img-element -- a local data URL, not a served image
                        <img src={sentPhotos[message.id]} alt={t("photoAlt")} className="mb-2 max-h-56 w-full rounded-xl object-cover" />
                      )}
                      {isUser ? <p className="whitespace-pre-line">{message.content}</p> : <Markdown text={message.content} />}
                    </div>

                    {!isUser && !message.id.startsWith("temp-") && (
                      <div className="-ml-2 -mt-1 flex items-center gap-0.5">
                        <button
                          type="button"
                          aria-label={t(copiedId === message.id ? "copied" : "copy")}
                          onClick={() => { void navigator.clipboard?.writeText(plainText(message.content)).then(() => { setCopiedId(message.id); window.setTimeout(() => setCopiedId(null), 1500); }); }}
                          className={`${textIconButton} size-9`}
                        >
                          {copiedId === message.id ? <Check aria-hidden="true" className="size-4" /> : <Copy aria-hidden="true" className="size-4" />}
                        </button>
                        <SpeakButton text={plainText(message.content)} id={`ai-${message.id}`} className={`${textIconButton} size-9`} />
                        {message.action && message.action.type !== "open" && (
                          savedForms.has(message.id) ? (
                            <span className="ml-1 inline-flex items-center gap-1 text-xs font-semibold text-primary"><Check aria-hidden="true" className="size-4" />{t("actionSaved")}</span>
                          ) : (
                            <button type="button" onClick={() => setForm({ messageId: message.id, action: message.action! })} className="ml-1 rounded-full bg-primary-soft px-3 py-1.5 text-xs font-semibold text-primary outline-none hover:bg-primary/15 focus-visible:ring-2 focus-visible:ring-ring">
                              {t("actionOpenForm")}
                            </button>
                          )
                        )}
                      </div>
                    )}

                    {/* Clarifying Interactive Option Chips */}
                    {!isUser && message.options && message.options.length > 0 && (
                      <div className="pt-1.5 space-y-1.5">
                        <p className="text-[0.7rem] font-medium text-muted-foreground">
                          {t("selectOption")}
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {message.options.map((opt, i) => (
                            <button
                              key={i}
                              type="button"
                              onClick={() => handleSendMessage(opt)}
                              disabled={isSending}
                              className="rounded-full border border-primary/30 bg-primary-soft px-3 py-1 text-xs font-medium text-primary hover:bg-primary hover:text-primary-foreground transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                            >
                              {opt}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  {isUser && (
                    <div className="grid size-8 shrink-0 place-items-center rounded-full bg-muted text-muted-foreground mt-1">
                      <User className="size-4" aria-hidden="true" />
                    </div>
                  )}
                </div>
              );
            })}

            {/* Thinking indicator */}
            {isSending && (
              <div className="flex gap-3 justify-start">
                <div className="grid size-8 shrink-0 place-items-center rounded-full bg-primary-soft text-primary mt-1">
                  <Bot className="size-4" aria-hidden="true" />
                </div>
                <div className="rounded-2xl border border-border bg-card px-4 py-3 text-sm text-muted-foreground shadow-sm animate-pulse">
                  <div className="flex items-center gap-2">
                    <span className="size-2 rounded-full bg-primary animate-bounce" />
                    <span className="size-2 rounded-full bg-primary animate-bounce [animation-delay:0.2s]" />
                    <span className="size-2 rounded-full bg-primary animate-bounce [animation-delay:0.4s]" />
                    <span className="text-xs">{t("thinking")}</span>
                  </div>
                </div>
              </div>
            )}

            {errorMessage && (
              <p role="alert" className="rounded-xl bg-destructive-soft p-3 text-xs text-destructive text-center">
                {errorMessage}
              </p>
            )}
          </div>

          {/* Bottom Chat Input Form */}
          <form
            onSubmit={handleSubmit}
            className={inWindow ? "p-3" : "border-t border-border bg-card/90 p-3 sm:p-4 backdrop-blur-sm"}
          >
            {photo && (
              <div className="mb-2 flex items-center gap-3 rounded-2xl border border-border bg-card p-2">
                {/* eslint-disable-next-line @next/next/no-img-element -- a local data URL, not a served image */}
                <img src={photo} alt={t("photoAlt")} className="size-14 rounded-xl object-cover" />
                <p className="flex-1 text-sm text-muted-foreground">{t("photoReady")}</p>
                <button type="button" aria-label={t("photoRemove")} onClick={() => setPhoto(null)} className="grid size-9 place-items-center rounded-full text-muted-foreground hover:bg-muted">
                  <X className="size-4.5" aria-hidden="true" />
                </button>
              </div>
            )}
            <div className="relative flex items-center gap-1">
              <input ref={photoInput} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" tabIndex={-1} aria-hidden="true"
                onChange={(e) => { void choosePhoto(e.target.files?.[0]); e.target.value = ""; }} />
              <button
                type="button"
                aria-label={t("photoAdd")}
                disabled={isSending}
                onClick={() => photoInput.current?.click()}
                className={textIconButton}
              >
                <ImagePlus className="size-5" aria-hidden="true" />
              </button>
              <MicButton onText={(spoken) => setInputPrompt((before) => (before.trim() ? `${before.trimEnd()} ${spoken}` : spoken))} />
              <input
                type="text"
                value={inputPrompt}
                onChange={(e) => setInputPrompt(e.target.value)}
                placeholder={t("inputPlaceholder")}
                disabled={isSending}
                className={`h-12 flex-1 rounded-2xl pl-4 pr-12 text-sm outline-none transition focus:ring-4 focus:ring-primary/10 disabled:opacity-60 ${inWindow
                  // The secondary colour, a step darker and more saturated in light mode so the field shows.
                  ? "bg-[oklch(0.87_0.07_150)] placeholder:text-[oklch(0.4_0.05_150)] dark:bg-secondary dark:placeholder:text-muted-foreground"
                  : "border border-input bg-field focus:border-primary"}`}
              />
              <button
                type="submit"
                disabled={isSending || (!inputPrompt.trim() && !photo)}
                aria-label={t("send")}
                className="absolute right-1.5 top-1.5 grid size-9 place-items-center rounded-xl bg-primary text-primary-foreground transition hover:opacity-90 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <Send className="size-4.5" aria-hidden="true" />
              </button>
            </div>
          </form>
        </div>
      )}
      {form && <ActionForm action={form.action} locale={locale} onClose={() => setForm(null)} onSaved={formSaved} />}
    </div>
  );
}

/** The app's own form, filled in by Krishi AI; nothing is saved until the farmer confirms it. */
function ActionForm({ action, locale, onClose, onSaved }: { action: AiAction; locale: string; onClose: () => void; onSaved: () => void }) {
  switch (action.type) {
    case "addTask":
      return <AddTaskDialog draft={{ title: action.title, dueDate: action.dueDate ?? "" }} onClose={onClose} onSaved={onSaved} />;
    case "addCost":
    case "addIncome":
      return (
        <AddCashDialog
          kind={action.type === "addCost" ? "cost" : "income"}
          draft={{ title: action.title, amountTaka: action.amount, category: action.type === "addCost" ? action.category ?? null : null, recordDate: action.date, note: action.note ?? null }}
          onClose={onClose}
          onSaved={onSaved}
        />
      );
    case "addCrop":
      return <AddCropDialog draft={{ cropName: action.cropName, variety: action.variety ?? null, startDate: action.startDate, totalDays: action.totalDays }} onClose={onClose} onSaved={onSaved} />;
    case "newPost":
      return <ComposeDialog locale={locale} initialBody={action.body} onClose={onClose} onPosted={onSaved} />;
    default:
      return null;
  }
}

/** Shrinks a photo to at most 1280 px on its longer side, as a JPEG data URL, so it uploads fast on mobile data. */
async function shrinkPhoto(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1280 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL("image/jpeg", 0.85);
}
