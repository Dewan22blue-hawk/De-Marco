"use client";

import { useEffect, useState } from "react";
import {
  CheckCircle2,
  ExternalLink,
  Inbox,
  Lock,
  RefreshCw,
  Send,
  Sparkles,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { CustomSelect } from "@/components/ui/custom-select";
import { Textarea } from "@/components/ui/textarea";
import type {
  ChatwootConversationSummary,
  ChatwootMessageItem,
} from "@/lib/social/chatwoot-client";
import {
  fetchChatwootConversationsAction,
  fetchChatwootMessagesAction,
  generateInboxAiDraftAction,
  sendInboxReplyAction,
  updateInboxStatusAction,
} from "./actions";
import type { BrandOptionItem, ChatwootIntegrationView } from "./types";

interface InboxPanelProps {
  chatwootIntegration: ChatwootIntegrationView | null;
  initialConversations: ChatwootConversationSummary[];
  brands: BrandOptionItem[];
  canReply: boolean;
  onSwitchToChannels: () => void;
  onNotice: (title: string, description: string, isError?: boolean) => void;
}

export function InboxPanel({
  chatwootIntegration,
  initialConversations,
  brands,
  canReply,
  onSwitchToChannels,
  onNotice,
}: InboxPanelProps) {
  const [conversations, setConversations] =
    useState<ChatwootConversationSummary[]>(initialConversations);
  const [channelFilter, setChannelFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<"open" | "pending" | "resolved">(
    "open"
  );
  const [selectedId, setSelectedId] = useState<number | null>(
    initialConversations[0]?.id ?? null
  );
  const [messages, setMessages] = useState<ChatwootMessageItem[]>([]);
  const [isLoadingList, setIsLoadingList] = useState(false);
  const [isLoadingThread, setIsLoadingThread] = useState(
    Boolean(chatwootIntegration && initialConversations[0]?.id)
  );

  const [replyText, setReplyText] = useState("");
  const [isPrivateNote, setIsPrivateNote] = useState(false);
  const [selectedBrandId, setSelectedBrandId] = useState(
    chatwootIntegration?.default_brand_id ||
      brands.find((b) => b.is_default)?.id ||
      ""
  );
  const [isDraftingAi, setIsDraftingAi] = useState(false);
  const [isSendingReply, setIsSendingReply] = useState(false);

  const selectedConversation =
    conversations.find((c) => c.id === selectedId) ?? null;

  useEffect(() => {
    if (!chatwootIntegration || !selectedId) {
      return;
    }
    let cancelled = false;
    fetchChatwootMessagesAction(selectedId)
      .then((res) => {
        if (!cancelled) {
          setMessages(res.ok ? res.messages : []);
        }
      })
      .finally(() => {
        if (!cancelled) setIsLoadingThread(false);
      });
    return () => {
      cancelled = true;
    };
  }, [chatwootIntegration, selectedId]);

  const selectConversation = (id: number) => {
    if (id === selectedId) return;
    setSelectedId(id);
    setMessages([]);
    setIsLoadingThread(true);
  };

  const refreshConversations = async (
    nextStatus: "open" | "pending" | "resolved" = statusFilter
  ) => {
    if (!chatwootIntegration) return;
    setIsLoadingList(true);
    try {
      const res = await fetchChatwootConversationsAction({ status: nextStatus });
      if (!res.ok) {
        onNotice("Gagal Memuat Inbox", res.error || "Periksa koneksi Chatwoot.", true);
        return;
      }
      setConversations(res.conversations);
      if (
        res.conversations.length > 0 &&
        !res.conversations.some((c) => c.id === selectedId)
      ) {
        setSelectedId(res.conversations[0].id);
        setMessages([]);
        setIsLoadingThread(true);
      }
    } finally {
      setIsLoadingList(false);
    }
  };

  const handleGenerateAiDraft = async () => {
    if (!selectedConversation) return;
    const latestCustomerMsg =
      [...messages].reverse().find((m) => m.message_type === 0 && !m.private)
        ?.content ||
      selectedConversation.last_message?.content ||
      "";

    if (!latestCustomerMsg.trim()) {
      onNotice(
        "Pesan Pelanggan Kosong",
        "Belum ada teks pesan pelanggan untuk dibuatkan draf balasan.",
        true
      );
      return;
    }

    setIsDraftingAi(true);
    try {
      const res = await generateInboxAiDraftAction({
        channel: selectedConversation.mapped_platform,
        customerName: selectedConversation.contact.name,
        customerMessage: latestCustomerMsg,
        brandId: selectedBrandId || null,
      });
      if (!res.success || !res.draft) {
        onNotice("Gagal Membuat Draf AI", res.error || "Periksa AI Settings.", true);
        return;
      }
      setReplyText(res.draft);
    } finally {
      setIsDraftingAi(false);
    }
  };

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedConversation || !replyText.trim()) return;
    setIsSendingReply(true);
    try {
      const res = await sendInboxReplyAction({
        conversation_id: selectedConversation.id,
        content: replyText,
        private_note: isPrivateNote,
      });
      if (!res.success) {
        onNotice("Gagal Mengirim Pesan", res.error || "Terjadi kesalahan.", true);
        return;
      }
      setReplyText("");
      const updated = await fetchChatwootMessagesAction(selectedConversation.id);
      if (updated.ok) setMessages(updated.messages);
    } finally {
      setIsSendingReply(false);
    }
  };

  const handleToggleResolve = async () => {
    if (!selectedConversation) return;
    const targetStatus =
      selectedConversation.status === "resolved" ? "open" : "resolved";
    const res = await updateInboxStatusAction(
      selectedConversation.id,
      targetStatus
    );
    if (!res.success) {
      onNotice("Gagal Mengubah Status", res.error || "Terjadi kesalahan.", true);
      return;
    }
    await refreshConversations(statusFilter);
  };

  if (!chatwootIntegration) {
    return (
      <Card className="p-10 text-center space-y-4">
        <Inbox className="w-12 h-12 mx-auto text-primary" />
        <div className="max-w-lg mx-auto space-y-1.5">
          <h3 className="text-xl font-bold text-on-surface">
            Hubungkan Chatwoot Bridge untuk Membuka Omnichannel Inbox
          </h3>
          <p className="text-sm text-on-surface-variant">
            Setelah URL dan API Access Token Chatwoot dihubungkan, seluruh chat WhatsApp Business, Instagram DM, dan Facebook Messenger dapat dipantau serta dibalas dengan bantuan Brand AI langsung dari sini.
          </p>
        </div>
        <Button type="button" onClick={onSwitchToChannels}>
          Konfigurasi Chatwoot Bridge Sekarang
        </Button>
      </Card>
    );
  }

  const filteredConversations = conversations.filter((c) =>
    channelFilter === "all" ? true : c.mapped_platform === channelFilter
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {[
            { id: "all", label: "Semua Kanal" },
            { id: "whatsapp", label: "WhatsApp" },
            { id: "instagram", label: "Instagram DM" },
            { id: "facebook", label: "FB Messenger" },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setChannelFilter(tab.id)}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-all ${
                channelFilter === tab.id
                  ? "bg-primary text-on-primary shadow-sm"
                  : "bg-surface-container-low text-on-surface-variant hover:text-on-surface"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <div className="w-36">
            <CustomSelect
              value={statusFilter}
              onChange={(val) => {
                const next = val as "open" | "pending" | "resolved";
                setStatusFilter(next);
                void refreshConversations(next);
              }}
              options={[
                { value: "open", label: "Status: Open" },
                { value: "pending", label: "Status: Pending" },
                { value: "resolved", label: "Status: Resolved" },
              ]}
            />
          </div>
          <Button
            type="button"
            size="sm"
            variant="outline"
            isLoading={isLoadingList}
            onClick={() => refreshConversations()}
          >
            <RefreshCw className="w-4 h-4 mr-1.5" />
            Refresh
          </Button>
          <a
            href={`${chatwootIntegration.base_url}/app/accounts/${chatwootIntegration.chatwoot_account_id}/dashboard`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline px-2"
          >
            Full Chatwoot
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-12">
        <Card className="lg:col-span-4 p-4 space-y-2 max-h-[620px] overflow-y-auto">
          {filteredConversations.length === 0 ? (
            <div className="py-12 text-center text-sm text-on-surface-variant">
              Tidak ada percakapan dengan status <strong>{statusFilter}</strong> pada filter ini.
            </div>
          ) : (
            filteredConversations.map((conv) => {
              const active = conv.id === selectedId;
              return (
                <button
                  key={conv.id}
                  type="button"
                  onClick={() => selectConversation(conv.id)}
                  className={`w-full text-left rounded-2xl p-3.5 border transition-all ${
                    active
                      ? "bg-primary/10 border-primary"
                      : "bg-surface-container-low border-outline-variant/30 hover:border-outline-variant"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-primary">
                      {conv.mapped_platform} &middot; #{conv.id}
                    </span>
                    {conv.unread_count > 0 && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-primary text-on-primary">
                        {conv.unread_count} baru
                      </span>
                    )}
                  </div>
                  <p className="font-bold text-sm text-on-surface mt-0.5 truncate">
                    {conv.contact.name}
                  </p>
                  {conv.last_message?.content && (
                    <p className="text-xs text-on-surface-variant mt-1 line-clamp-2">
                      {conv.last_message.private ? "[Catatan Privat] " : ""}
                      {conv.last_message.content}
                    </p>
                  )}
                </button>
              );
            })
          )}
        </Card>

        <Card className="lg:col-span-8 p-5 flex flex-col justify-between min-h-[540px]">
          {!selectedConversation ? (
            <div className="my-auto text-center text-sm text-on-surface-variant">
              Pilih salah satu percakapan di sebelah kiri untuk membaca dan membalas pesan.
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-outline-variant/30">
                <div>
                  <h4 className="font-bold text-base text-on-surface">
                    {selectedConversation.contact.name}
                  </h4>
                  <p className="text-xs text-on-surface-variant">
                    {selectedConversation.mapped_platform.toUpperCase()}
                    {selectedConversation.contact.phone_number
                      ? ` · ${selectedConversation.contact.phone_number}`
                      : ""}
                  </p>
                </div>
                {canReply && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={handleToggleResolve}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5 mr-1.5" />
                    {selectedConversation.status === "resolved"
                      ? "Buka Kembali"
                      : "Tandai Selesai"}
                  </Button>
                )}
              </div>

              <div className="flex-1 overflow-y-auto py-4 space-y-3 max-h-[340px]">
                {isLoadingThread ? (
                  <p className="text-xs text-center text-on-surface-variant py-8">
                    Memuat riwayat percakapan...
                  </p>
                ) : messages.length === 0 ? (
                  <p className="text-xs text-center text-on-surface-variant py-8">
                    Belum ada pesan di percakapan ini.
                  </p>
                ) : (
                  messages.map((m) => {
                    const isCustomer = m.message_type === 0 && !m.private;
                    return (
                      <div
                        key={m.id}
                        className={`flex flex-col max-w-[82%] rounded-2xl px-4 py-2.5 text-sm ${
                          m.private
                            ? "ml-auto bg-amber-500/15 border border-amber-500/30 text-on-surface"
                            : isCustomer
                              ? "mr-auto bg-surface-container text-on-surface"
                              : "ml-auto bg-primary text-on-primary"
                        }`}
                      >
                        <div className="flex items-center gap-2 text-[10px] opacity-80 mb-0.5 font-semibold">
                          <span>{m.sender_name}</span>
                          {m.private && (
                            <span className="inline-flex items-center gap-0.5">
                              <Lock className="w-2.5 h-2.5" /> Private Note
                            </span>
                          )}
                        </div>
                        <p className="whitespace-pre-wrap leading-relaxed">
                          {m.content}
                        </p>
                      </div>
                    );
                  })
                )}
              </div>

              {canReply && (
                <form
                  onSubmit={handleSendReply}
                  className="pt-3 border-t border-outline-variant/30 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        isLoading={isDraftingAi}
                        onClick={handleGenerateAiDraft}
                      >
                        <Sparkles className="w-3.5 h-3.5 mr-1.5 text-primary" />
                        Susun Draf dengan Brand AI
                      </Button>
                      {brands.length > 1 && (
                        <div className="w-44">
                          <CustomSelect
                            value={selectedBrandId}
                            onChange={setSelectedBrandId}
                            options={brands.map((b) => ({
                              value: b.id,
                              label: b.name,
                            }))}
                          />
                        </div>
                      )}
                    </div>

                    <label className="inline-flex items-center gap-2 text-xs font-semibold text-on-surface cursor-pointer">
                      <input
                        type="checkbox"
                        checked={isPrivateNote}
                        onChange={(e) => setIsPrivateNote(e.target.checked)}
                        className="rounded border-outline-variant text-amber-600"
                      />
                      Kirim sebagai Private Note Internal
                    </label>
                  </div>

                  <div className="flex gap-2">
                    <Textarea
                      value={replyText}
                      onChange={(e) => setReplyText(e.target.value)}
                      placeholder={
                        isPrivateNote
                          ? "Tulis catatan internal tim (tidak terlihat pelanggan)..."
                          : "Tulis balasan ke pelanggan atau klik Susun Draf dengan Brand AI..."
                      }
                      className="min-h-[72px]"
                    />
                    <Button
                      type="submit"
                      isLoading={isSendingReply}
                      disabled={!replyText.trim()}
                      className="self-end"
                    >
                      <Send className="w-4 h-4 mr-1.5" />
                      Kirim
                    </Button>
                  </div>
                </form>
              )}
            </>
          )}
        </Card>
      </div>
    </div>
  );
}
