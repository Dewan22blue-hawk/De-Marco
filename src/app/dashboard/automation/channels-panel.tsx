"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  Copy,
  ExternalLink,
  KeyRound,
  Link2,
  MessageSquare,
  Plus,
  RefreshCw,
  Send,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { CustomSelect } from "@/components/ui/custom-select";
import { Input } from "@/components/ui/input";
import {
  AlertModal,
  AlertModalAction,
  AlertModalCancel,
  AlertModalContent,
  AlertModalDescription,
  AlertModalFooter,
  AlertModalHeader,
  AlertModalTitle,
} from "@/components/ui/alert-modal";
import type { SocialAccount } from "@/lib/social";
import {
  connectMetaChannelAction,
  disconnectChatwootAction,
  disconnectSocialAccountAction,
  saveChatwootIntegrationAction,
  sendTestWhatsAppTemplateAction,
  syncWhatsAppTemplatesAction,
  testChatwootConnectionAction,
  verifySocialAccountAction,
} from "./actions";
import type {
  BrandOptionItem,
  ChatwootIntegrationView,
  WhatsAppTemplateView,
} from "./types";

interface ChannelsPanelProps {
  canManageChannels: boolean;
  metaOAuthConfigured: boolean;
  metaWebhookUrl: string;
  socialAccounts: SocialAccount[];
  chatwootIntegration: ChatwootIntegrationView | null;
  brands: BrandOptionItem[];
  whatsappTemplates: WhatsAppTemplateView[];
  onNotice: (title: string, description: string, isError?: boolean) => void;
}

export function ChannelsPanel({
  canManageChannels,
  metaOAuthConfigured,
  metaWebhookUrl,
  socialAccounts,
  chatwootIntegration,
  brands,
  whatsappTemplates,
  onNotice,
}: ChannelsPanelProps) {
  const router = useRouter();

  const [platform, setPlatform] = useState("whatsapp");
  const [accountName, setAccountName] = useState("");
  const [accountId, setAccountId] = useState("");
  const [accessToken, setAccessToken] = useState("");
  const [wabaId, setWabaId] = useState("");
  const [phoneNumberId, setPhoneNumberId] = useState("");
  const [pageId, setPageId] = useState("");
  const [igAccountId, setIgAccountId] = useState("");
  const [isConnectingMeta, setIsConnectingMeta] = useState(false);
  const [busyAccountId, setBusyAccountId] = useState<string | null>(null);
  const [confirmDisconnectAccount, setConfirmDisconnectAccount] =
    useState<SocialAccount | null>(null);

  const [cwBaseUrl, setCwBaseUrl] = useState(
    chatwootIntegration?.base_url || "https://app.chatwoot.com"
  );
  const [cwAccountId, setCwAccountId] = useState(
    String(chatwootIntegration?.chatwoot_account_id || 1)
  );
  const [cwApiToken, setCwApiToken] = useState("");
  const [cwWebhookSecret, setCwWebhookSecret] = useState("");
  const [cwAiEnabled, setCwAiEnabled] = useState(
    chatwootIntegration?.ai_auto_reply_enabled ?? true
  );
  const [cwAiMode, setCwAiMode] = useState<"auto_send" | "draft_note">(
    chatwootIntegration?.ai_reply_mode || "draft_note"
  );
  const [cwBrandId, setCwBrandId] = useState(
    chatwootIntegration?.default_brand_id ||
      brands.find((b) => b.is_default)?.id ||
      brands[0]?.id ||
      ""
  );
  const [isSavingCw, setIsSavingCw] = useState(false);
  const [isTestingCw, setIsTestingCw] = useState(false);
  const [confirmDisconnectCw, setConfirmDisconnectCw] = useState(false);
  const [copiedField, setCopiedField] = useState<string | null>(null);

  const [testWaModal, setTestWaModal] = useState<WhatsAppTemplateView | null>(null);
  const [testWaPhone, setTestWaPhone] = useState("");
  const [isSendingTestWa, setIsSendingTestWa] = useState(false);

  const copyToClipboard = async (label: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(label);
      setTimeout(() => setCopiedField(null), 2000);
    } catch {
      onNotice("Gagal Menyalin", "Browser menolak akses clipboard.", true);
    }
  };

  const generateRandomSecret = () => {
    const bytes = new Uint8Array(20);
    window.crypto.getRandomValues(bytes);
    const hex = Array.from(bytes)
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
    setCwWebhookSecret(`cwsec_${hex}`);
  };

  const handleConnectMeta = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsConnectingMeta(true);
    try {
      const effectiveAccountId =
        platform === "whatsapp"
          ? phoneNumberId || accountId
          : platform === "instagram"
            ? igAccountId || accountId
            : pageId || accountId;

      const res = await connectMetaChannelAction({
        platform,
        account_name: accountName,
        account_id: effectiveAccountId,
        access_token: accessToken,
        provider_type: "meta_direct",
        waba_id: platform === "whatsapp" ? wabaId : "",
        phone_number_id: platform === "whatsapp" ? phoneNumberId || effectiveAccountId : "",
        page_id: platform === "facebook" || platform === "instagram" ? pageId : "",
        ig_business_account_id:
          platform === "instagram" ? igAccountId || effectiveAccountId : "",
      });

      if (!res.success) {
        onNotice("Gagal Menghubungkan Channel", res.error || "Terjadi kesalahan.", true);
        return;
      }

      setAccountName("");
      setAccountId("");
      setAccessToken("");
      setWabaId("");
      setPhoneNumberId("");
      setPageId("");
      setIgAccountId("");
      onNotice(
        res.verified ? "Channel Meta Terhubung" : "Channel Tersimpan dengan Catatan",
        res.message || "Token dienkripsi AES-256-GCM di dalam vault.",
        !res.verified
      );
      router.refresh();
    } finally {
      setIsConnectingMeta(false);
    }
  };

  const handleVerifyAccount = async (acc: SocialAccount) => {
    setBusyAccountId(acc.id);
    try {
      const res = await verifySocialAccountAction(acc.id);
      if (!res.success) {
        onNotice("Verifikasi Token Gagal", res.error || "Token tidak valid.", true);
      } else {
        onNotice("Token Meta Valid", res.message || "Koneksi channel aktif.");
      }
      router.refresh();
    } finally {
      setBusyAccountId(null);
    }
  };

  const handleSyncWaTemplates = async (acc: SocialAccount) => {
    setBusyAccountId(acc.id);
    try {
      const res = await syncWhatsAppTemplatesAction(acc.id);
      if (!res.success) {
        onNotice("Sinkronisasi Template Gagal", res.error || "Gagal menarik template.", true);
      } else {
        onNotice(
          "Template WhatsApp Tersinkronisasi",
          `Berhasil menyinkronkan ${res.syncedCount ?? 0} template dari Meta WABA.`
        );
        router.refresh();
      }
    } finally {
      setBusyAccountId(null);
    }
  };

  const handleConfirmDisconnectAccount = async () => {
    if (!confirmDisconnectAccount) return;
    const target = confirmDisconnectAccount;
    setConfirmDisconnectAccount(null);
    setBusyAccountId(target.id);
    try {
      const res = await disconnectSocialAccountAction(target.id);
      if (!res.success) {
        onNotice("Gagal Memutus Koneksi", res.error || "Terjadi kesalahan.", true);
      } else {
        onNotice("Channel Diputuskan", `${target.account_name} telah dihapus dari organisasi.`);
        router.refresh();
      }
    } finally {
      setBusyAccountId(null);
    }
  };

  const handleSaveChatwoot = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingCw(true);
    try {
      const res = await saveChatwootIntegrationAction({
        base_url: cwBaseUrl,
        chatwoot_account_id: Number(cwAccountId),
        api_token: cwApiToken,
        webhook_secret: cwWebhookSecret,
        ai_auto_reply_enabled: cwAiEnabled,
        ai_reply_mode: cwAiMode,
        default_brand_id: cwBrandId || null,
      });

      if (!res.success) {
        onNotice("Gagal Menyimpan Chatwoot Bridge", res.error || "Periksa input.", true);
        return;
      }

      setCwApiToken("");
      setCwWebhookSecret("");
      onNotice(
        res.verified ? "Chatwoot Bridge Aktif" : "Chatwoot Bridge Tersimpan",
        res.message || "Konfigurasi disimpan terenkripsi.",
        !res.verified
      );
      router.refresh();
    } finally {
      setIsSavingCw(false);
    }
  };

  const handleTestChatwoot = async () => {
    setIsTestingCw(true);
    try {
      const res = await testChatwootConnectionAction();
      if (!res.success) {
        onNotice("Koneksi Chatwoot Bermasalah", res.error || "Server tidak merespons.", true);
      } else {
        onNotice("Chatwoot Terverifikasi", res.message || "Koneksi sehat.");
      }
      router.refresh();
    } finally {
      setIsTestingCw(false);
    }
  };

  const handleDisconnectChatwoot = async () => {
    setConfirmDisconnectCw(false);
    setIsTestingCw(true);
    try {
      const res = await disconnectChatwootAction();
      if (!res.success) {
        onNotice("Gagal Menghapus Bridge", res.error || "Terjadi kesalahan.", true);
      } else {
        onNotice("Chatwoot Bridge Diputuskan", "Kredensial Chatwoot telah dihapus dari vault.");
        router.refresh();
      }
    } finally {
      setIsTestingCw(false);
    }
  };

  const handleSendTestWa = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!testWaModal) return;
    setIsSendingTestWa(true);
    try {
      const res = await sendTestWhatsAppTemplateAction({
        social_account_id: testWaModal.social_account_id,
        recipient_phone: testWaPhone,
        template_name: testWaModal.name,
        language_code: testWaModal.language,
      });
      if (!res.success) {
        onNotice("Pengiriman Uji Gagal", res.error || "WhatsApp Cloud API menolak permintaan.", true);
      } else {
        setTestWaModal(null);
        setTestWaPhone("");
        onNotice(
          "Template WhatsApp Terkirim",
          `Pesan template "${testWaModal.name}" terkirim (Message ID: ${res.externalId}).`
        );
        router.refresh();
      }
    } finally {
      setIsSendingTestWa(false);
    }
  };

  const discoveredInboxes = chatwootIntegration?.inbox_mappings?.inboxes ?? [];

  return (
    <div className="space-y-8">
      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-7 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
            <div>
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 text-xs font-semibold mb-2">
                <MessageSquare className="w-3.5 h-3.5" />
                Omnichannel Inbox &amp; Bot Engine
              </div>
              <h2 className="text-xl font-bold text-on-surface">
                Chatwoot Bridge Connector
              </h2>
              <p className="text-sm text-on-surface-variant mt-1">
                Satukan WhatsApp Business, Instagram DM, dan Facebook Messenger melalui Chatwoot dengan balasan AI selaras Brand Kit Deraly.
              </p>
            </div>
            {chatwootIntegration && (
              <span
                className={`px-3 py-1 rounded-full text-xs font-bold shrink-0 ${
                  chatwootIntegration.status === "active"
                    ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400"
                    : "bg-amber-500/15 text-amber-700 dark:text-amber-400"
                }`}
              >
                {chatwootIntegration.status === "active" ? "Connected" : "Needs Check"}
              </span>
            )}
          </div>

          {chatwootIntegration && (
            <div className="rounded-2xl bg-surface-container-low border border-outline-variant/40 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-on-surface-variant">
                  Webhook Callback URL (Tempel di Chatwoot &rarr; Settings &rarr; Webhooks)
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    copyToClipboard(
                      "cw_webhook",
                      `${chatwootIntegration.webhook_callback_url}&token=<WEBHOOK_SECRET_ANDA>`
                    )
                  }
                >
                  <Copy className="w-3.5 h-3.5 mr-1.5" />
                  {copiedField === "cw_webhook" ? "Tersalin" : "Salin Endpoint"}
                </Button>
              </div>
              <code className="block text-xs bg-surface p-2.5 rounded-xl border border-outline-variant/30 break-all text-on-surface">
                {chatwootIntegration.webhook_callback_url}&amp;token=&lt;WEBHOOK_SECRET_ANDA&gt;
              </code>

              {discoveredInboxes.length > 0 && (
                <div className="pt-2">
                  <p className="text-xs font-semibold text-on-surface-variant mb-2">
                    Inbox Chatwoot Terdeteksi ({discoveredInboxes.length}):
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {discoveredInboxes.map((inb) => (
                      <span
                        key={inb.id}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-xs font-medium bg-primary/10 text-primary"
                      >
                        <span className="uppercase font-bold text-[10px]">
                          {inb.mapped_platform}
                        </span>
                        <span>&middot;</span>
                        <span>{inb.name}</span>
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {chatwootIntegration.last_error && (
                <p className="text-xs text-red-600 dark:text-red-400 font-medium">
                  Catatan verifikasi terakhir: {chatwootIntegration.last_error}
                </p>
              )}
            </div>
          )}

          <form onSubmit={handleSaveChatwoot} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="sm:col-span-2 space-y-1.5">
                <label className="text-xs font-semibold text-on-surface">
                  Chatwoot Base URL
                </label>
                <Input
                  value={cwBaseUrl}
                  onChange={(e) => setCwBaseUrl(e.target.value)}
                  placeholder="https://app.chatwoot.com"
                  disabled={!canManageChannels}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-on-surface">
                  Account ID
                </label>
                <Input
                  type="number"
                  min={1}
                  value={cwAccountId}
                  onChange={(e) => setCwAccountId(e.target.value)}
                  placeholder="1"
                  disabled={!canManageChannels}
                  required
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-on-surface">
                  API Access Token {chatwootIntegration ? "(Kosongkan jika tetap)" : ""}
                </label>
                <Input
                  type="password"
                  value={cwApiToken}
                  onChange={(e) => setCwApiToken(e.target.value)}
                  placeholder={
                    chatwootIntegration
                      ? "Tersimpan terenkripsi di vault"
                      : "Profile Settings -> Access Token"
                  }
                  disabled={!canManageChannels}
                  required={!chatwootIntegration}
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-on-surface">
                    Webhook Secret {chatwootIntegration ? "(Opsional)" : ""}
                  </label>
                  {canManageChannels && (
                    <button
                      type="button"
                      onClick={generateRandomSecret}
                      className="text-xs font-semibold text-primary hover:underline"
                    >
                      Generate Secret
                    </button>
                  )}
                </div>
                <Input
                  type="text"
                  value={cwWebhookSecret}
                  onChange={(e) => setCwWebhookSecret(e.target.value)}
                  placeholder={
                    chatwootIntegration
                      ? "Biarkan kosong untuk memakai secret saat ini"
                      : "cwsec_..."
                  }
                  disabled={!canManageChannels}
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 pt-1">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-on-surface">
                  Brand Kit Default untuk AI Reply
                </label>
                <CustomSelect
                  value={cwBrandId}
                  onChange={setCwBrandId}
                  disabled={!canManageChannels}
                  options={[
                    { value: "", label: "Gunakan Default Brand Organisasi" },
                    ...brands.map((b) => ({
                      value: b.id,
                      label: b.is_default ? `${b.name} (Default)` : b.name,
                    })),
                  ]}
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-on-surface">
                  Mode AI Brand Assistant
                </label>
                <CustomSelect
                  value={cwAiMode}
                  onChange={(val) => setCwAiMode(val as "auto_send" | "draft_note")}
                  disabled={!canManageChannels}
                  options={[
                    {
                      value: "draft_note",
                      label: "Human-in-the-Loop (Kirim sebagai Private Note)",
                    },
                    {
                      value: "auto_send",
                      label: "Autonomous (Balas Langsung ke Pelanggan)",
                    },
                  ]}
                />
              </div>
            </div>

            <label className="flex items-center gap-2.5 pt-1 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={cwAiEnabled}
                onChange={(e) => setCwAiEnabled(e.target.checked)}
                disabled={!canManageChannels}
                className="w-4 h-4 rounded border-outline-variant text-primary focus:ring-primary"
              />
              <span className="text-sm text-on-surface font-medium">
                Aktifkan AI Brand Fallback ketika pesan masuk tidak cocok dengan keyword rule mana pun
              </span>
            </label>

            {canManageChannels && (
              <div className="flex flex-wrap items-center gap-3 pt-2">
                <Button type="submit" isLoading={isSavingCw}>
                  <ShieldCheck className="w-4 h-4 mr-2" />
                  {chatwootIntegration
                    ? "Perbarui Chatwoot Bridge"
                    : "Simpan & Hubungkan Chatwoot"}
                </Button>

                {chatwootIntegration && (
                  <>
                    <Button
                      type="button"
                      variant="outline"
                      isLoading={isTestingCw}
                      onClick={handleTestChatwoot}
                    >
                      <RefreshCw className="w-4 h-4 mr-2" />
                      Uji Koneksi &amp; Sync Inbox
                    </Button>
                    <a
                      href={`${chatwootIntegration.base_url}/app/accounts/${chatwootIntegration.chatwoot_account_id}/dashboard`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline px-2 py-2"
                    >
                      Buka Chatwoot
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setConfirmDisconnectCw(true)}
                      className="text-red-600 hover:text-red-700 ml-auto"
                    >
                      <Trash2 className="w-4 h-4 mr-1" />
                      Putuskan
                    </Button>
                  </>
                )}
              </div>
            )}
          </form>
        </Card>

        <Card className="lg:col-span-5 space-y-5">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-500/10 text-blue-700 dark:text-blue-400 text-xs font-semibold mb-2">
              <Link2 className="w-3.5 h-3.5" />
              Meta Group Hybrid Connector
            </div>
            <h2 className="text-xl font-bold text-on-surface">
              WhatsApp, Instagram &amp; Facebook
            </h2>
            <p className="text-sm text-on-surface-variant mt-1">
              Gunakan One-Click Meta OAuth atau System User Token langsung untuk Auto-Post Feed/Reels, Comment-to-DM, dan WhatsApp Template Broadcast.
            </p>
          </div>

          <div className="rounded-2xl bg-surface-container-low border border-outline-variant/40 p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-on-surface">
                One-Click Meta Business OAuth
              </span>
              <span
                className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                  metaOAuthConfigured
                    ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400"
                    : "bg-neutral-500/15 text-on-surface-variant"
                }`}
              >
                {metaOAuthConfigured ? "OAuth Ready" : "Manual Token Mode"}
              </span>
            </div>
            {metaOAuthConfigured ? (
              <a
                href="/api/oauth/meta/start"
                className="clay-button-primary w-full py-2.5 px-4 rounded-xl text-white text-sm font-semibold flex items-center justify-center gap-2"
              >
                <ExternalLink className="w-4 h-4" />
                Connect with Meta (FB Page, IG &amp; WABA)
              </a>
            ) : (
              <p className="text-xs text-on-surface-variant leading-relaxed">
                Isi <code>META_APP_ID</code> &amp; <code>META_APP_SECRET</code> di server jika ingin menyalakan popup OAuth. Tanpa itu, langsung gunakan form System User Token di bawah.
              </p>
            )}
            <div className="flex items-center justify-between gap-2 pt-1 border-t border-outline-variant/30">
              <span className="text-[11px] text-on-surface-variant truncate">
                Meta Webhook: <code>{metaWebhookUrl}</code>
              </span>
              <button
                type="button"
                onClick={() => copyToClipboard("meta_wh", metaWebhookUrl)}
                className="text-xs font-semibold text-primary hover:underline shrink-0"
              >
                {copiedField === "meta_wh" ? "Tersalin" : "Salin"}
              </button>
            </div>
          </div>

          <form onSubmit={handleConnectMeta} className="space-y-3.5">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-on-surface">
                Platform Kanal
              </label>
              <CustomSelect
                value={platform}
                onChange={setPlatform}
                disabled={!canManageChannels}
                options={[
                  { value: "whatsapp", label: "WhatsApp Business Cloud API (WABA)" },
                  { value: "instagram", label: "Instagram Business / Creator" },
                  { value: "facebook", label: "Facebook Page" },
                  { value: "linkedin", label: "LinkedIn Organization" },
                ]}
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-on-surface">
                Nama Label Akun
              </label>
              <Input
                value={accountName}
                onChange={(e) => setAccountName(e.target.value)}
                placeholder={
                  platform === "whatsapp"
                    ? "Deraly Official WhatsApp"
                    : platform === "instagram"
                      ? "@deraly.official"
                      : "Deraly Official Page"
                }
                disabled={!canManageChannels}
                required
              />
            </div>

            {platform === "whatsapp" && (
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-on-surface">
                    Phone Number ID
                  </label>
                  <Input
                    value={phoneNumberId}
                    onChange={(e) => setPhoneNumberId(e.target.value)}
                    placeholder="1092837465..."
                    disabled={!canManageChannels}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-on-surface">
                    WABA ID (Untuk Sync Template)
                  </label>
                  <Input
                    value={wabaId}
                    onChange={(e) => setWabaId(e.target.value)}
                    placeholder="2049583726..."
                    disabled={!canManageChannels}
                  />
                </div>
              </div>
            )}

            {platform === "instagram" && (
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-on-surface">
                    IG Business Account ID
                  </label>
                  <Input
                    value={igAccountId}
                    onChange={(e) => setIgAccountId(e.target.value)}
                    placeholder="17841400..."
                    disabled={!canManageChannels}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-on-surface">
                    Linked FB Page ID (Opsional)
                  </label>
                  <Input
                    value={pageId}
                    onChange={(e) => setPageId(e.target.value)}
                    placeholder="1029384756..."
                    disabled={!canManageChannels}
                  />
                </div>
              </div>
            )}

            {platform === "facebook" && (
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-on-surface">
                  Facebook Page ID
                </label>
                <Input
                  value={pageId}
                  onChange={(e) => setPageId(e.target.value)}
                  placeholder="1029384756..."
                  disabled={!canManageChannels}
                  required
                />
              </div>
            )}

            {platform !== "whatsapp" &&
              platform !== "instagram" &&
              platform !== "facebook" && (
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-on-surface">
                    Account / Organization ID
                  </label>
                  <Input
                    value={accountId}
                    onChange={(e) => setAccountId(e.target.value)}
                    placeholder="urn:li:organization:..."
                    disabled={!canManageChannels}
                    required
                  />
                </div>
              )}

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-on-surface">
                System User / Page Access Token
              </label>
              <Input
                type="password"
                value={accessToken}
                onChange={(e) => setAccessToken(e.target.value)}
                placeholder="EAAG..."
                disabled={!canManageChannels}
                required
              />
            </div>

            {canManageChannels && (
              <Button
                type="submit"
                isLoading={isConnectingMeta}
                className="w-full"
              >
                <Plus className="w-4 h-4 mr-2" />
                Simpan Token Terenkripsi
              </Button>
            )}
          </form>
        </Card>
      </div>

      <Card className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-lg font-bold text-on-surface">
              Daftar Kanal Sosial Terhubung ({socialAccounts.length})
            </h3>
            <p className="text-xs text-on-surface-variant">
              Seluruh access token dienkripsi AES-256-GCM dan diisolasi dengan Row-Level Security.
            </p>
          </div>
        </div>

        {socialAccounts.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-outline-variant/50 p-8 text-center">
            <KeyRound className="w-8 h-8 mx-auto text-on-surface-variant mb-2" />
            <p className="text-sm font-semibold text-on-surface">
              Belum ada channel Meta atau sosial yang terhubung
            </p>
            <p className="text-xs text-on-surface-variant mt-1">
              Tambahkan WhatsApp Cloud API, Instagram Business, atau Facebook Page melalui panel di atas.
            </p>
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {socialAccounts.map((acc) => {
              const isBusy = busyAccountId === acc.id;
              const isExpired =
                acc.expires_at && new Date(acc.expires_at) < new Date();
              return (
                <div
                  key={acc.id}
                  className="rounded-2xl bg-surface-container-low border border-outline-variant/40 p-4 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="text-[11px] font-bold uppercase tracking-wider text-primary">
                          {acc.platform}
                        </span>
                        <h4 className="font-bold text-on-surface text-base leading-snug">
                          {acc.account_name || acc.account_id}
                        </h4>
                      </div>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                          isExpired || acc.status === "error"
                            ? "bg-red-500/15 text-red-700 dark:text-red-400"
                            : "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400"
                        }`}
                      >
                        {isExpired ? "Expired" : acc.status}
                      </span>
                    </div>

                    <div className="text-xs text-on-surface-variant space-y-0.5 font-mono">
                      <p className="truncate">ID: {acc.account_id}</p>
                      {acc.waba_id && <p className="truncate">WABA: {acc.waba_id}</p>}
                      {acc.page_id && <p className="truncate">Page: {acc.page_id}</p>}
                    </div>

                    {acc.last_error && (
                      <p className="text-xs text-red-600 dark:text-red-400 line-clamp-2">
                        {acc.last_error}
                      </p>
                    )}
                  </div>

                  {canManageChannels && (
                    <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-outline-variant/30">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        isLoading={isBusy}
                        onClick={() => handleVerifyAccount(acc)}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5 mr-1.5" />
                        Cek Token
                      </Button>

                      {acc.platform === "whatsapp" && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          isLoading={isBusy}
                          onClick={() => handleSyncWaTemplates(acc)}
                        >
                          <RefreshCw className="w-3.5 h-3.5 mr-1.5" />
                          Sync WA Templates
                        </Button>
                      )}

                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        disabled={isBusy}
                        onClick={() => setConfirmDisconnectAccount(acc)}
                        className="text-red-600 hover:text-red-700 ml-auto"
                      >
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </Card>

      {whatsappTemplates.length > 0 && (
        <Card className="space-y-4">
          <div>
            <h3 className="text-lg font-bold text-on-surface">
              WhatsApp Business Templates ({whatsappTemplates.length})
            </h3>
            <p className="text-xs text-on-surface-variant">
              Template resmi Meta WABA yang dapat digunakan untuk notifikasi &amp; broadcast di luar jendela 24 jam.
            </p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {whatsappTemplates.map((tpl) => (
              <div
                key={tpl.id}
                className="rounded-2xl bg-surface-container-low border border-outline-variant/40 p-3.5 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="font-bold text-sm text-on-surface truncate">
                    {tpl.name}
                  </p>
                  <p className="text-xs text-on-surface-variant">
                    {tpl.category} &middot; {tpl.language} &middot;{" "}
                    <span
                      className={
                        tpl.status === "APPROVED"
                          ? "text-emerald-600 font-semibold"
                          : "text-amber-600 font-semibold"
                      }
                    >
                      {tpl.status}
                    </span>
                  </p>
                </div>
                {tpl.status === "APPROVED" && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setTestWaModal(tpl)}
                  >
                    <Send className="w-3.5 h-3.5 mr-1" />
                    Uji
                  </Button>
                )}
              </div>
            ))}
          </div>
        </Card>
      )}

      <AlertModal
        open={Boolean(confirmDisconnectAccount)}
        onOpenChange={(open) => !open && setConfirmDisconnectAccount(null)}
      >
        <AlertModalContent>
          <AlertModalHeader>
            <AlertModalTitle>Putuskan Koneksi Channel?</AlertModalTitle>
            <AlertModalDescription>
              Token terenkripsi untuk{" "}
              <strong>{confirmDisconnectAccount?.account_name}</strong> akan dihapus permanen. Jadwal auto-post ke channel ini tidak akan berjalan sampai dihubungkan kembali.
            </AlertModalDescription>
          </AlertModalHeader>
          <AlertModalFooter>
            <AlertModalCancel>Batal</AlertModalCancel>
            <AlertModalAction
              onClick={handleConfirmDisconnectAccount}
              className="bg-red-600 hover:bg-red-700"
            >
              Putuskan Channel
            </AlertModalAction>
          </AlertModalFooter>
        </AlertModalContent>
      </AlertModal>

      <AlertModal
        open={confirmDisconnectCw}
        onOpenChange={setConfirmDisconnectCw}
      >
        <AlertModalContent>
          <AlertModalHeader>
            <AlertModalTitle>Hapus Integrasi Chatwoot Bridge?</AlertModalTitle>
            <AlertModalDescription>
              Koneksi API dan Webhook Secret Chatwoot organisasi Anda akan dihapus dari vault.
            </AlertModalDescription>
          </AlertModalHeader>
          <AlertModalFooter>
            <AlertModalCancel>Batal</AlertModalCancel>
            <AlertModalAction
              onClick={handleDisconnectChatwoot}
              className="bg-red-600 hover:bg-red-700"
            >
              Hapus Integrasi
            </AlertModalAction>
          </AlertModalFooter>
        </AlertModalContent>
      </AlertModal>

      <AlertModal
        open={Boolean(testWaModal)}
        onOpenChange={(open) => !open && setTestWaModal(null)}
      >
        <AlertModalContent>
          <AlertModalHeader>
            <AlertModalTitle>
              Kirim Uji Template: {testWaModal?.name}
            </AlertModalTitle>
            <AlertModalDescription>
              Masukkan nomor WhatsApp tujuan dengan kode negara tanpa tanda spasi (contoh: 6281234567890).
            </AlertModalDescription>
          </AlertModalHeader>
          <form onSubmit={handleSendTestWa} className="space-y-4 pt-2">
            <Input
              value={testWaPhone}
              onChange={(e) => setTestWaPhone(e.target.value)}
              placeholder="6281234567890"
              required
            />
            <AlertModalFooter>
              <AlertModalCancel type="button">Batal</AlertModalCancel>
              <Button type="submit" isLoading={isSendingTestWa}>
                Kirim Pesan Uji
              </Button>
            </AlertModalFooter>
          </form>
        </AlertModalContent>
      </AlertModal>
    </div>
  );
}
