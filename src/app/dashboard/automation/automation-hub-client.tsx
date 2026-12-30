"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  Activity,
  AlertTriangle,
  Inbox,
  Link2,
  Workflow,
  Zap,
} from "lucide-react";
import { Breadcrumb } from "@/components/ui/breadcrumb";
import { Card } from "@/components/ui/card";
import {
  AlertModal,
  AlertModalAction,
  AlertModalContent,
  AlertModalDescription,
  AlertModalFooter,
  AlertModalHeader,
  AlertModalTitle,
} from "@/components/ui/alert-modal";
import { ChannelsPanel } from "./channels-panel";
import { InboxPanel } from "./inbox-panel";
import { QueueLogsPanel } from "./queue-logs-panel";
import { RulesPanel } from "./rules-panel";
import type { AutomationHubInitialData } from "./types";

type HubTab = "channels" | "rules" | "inbox" | "logs";

export function AutomationHubClient({
  data,
}: {
  data: AutomationHubInitialData;
}) {
  const searchParams = useSearchParams();
  const [activeTab, setActiveTab] = useState<HubTab>("channels");
  const [notice, setNotice] = useState<{
    title: string;
    description: string;
    isError?: boolean;
  } | null>(() => {
    const oauthConnected = searchParams.get("oauth_connected");
    const oauthError = searchParams.get("oauth_error");
    if (oauthConnected !== null) {
      return {
        title: "Meta OAuth Berhasil",
        description: `Berhasil menghubungkan ${oauthConnected} aset Meta (Facebook Page / Instagram / WABA) secara terenkripsi.`,
      };
    }
    if (oauthError) {
      return {
        title: "Meta OAuth Belum Selesai",
        description: `Kode status OAuth: ${oauthError}. Anda tetap dapat menggunakan mode System User Token kapan saja.`,
        isError: true,
      };
    }
    return null;
  });

  const showNotice = (title: string, description: string, isError?: boolean) => {
    setNotice({ title, description, isError });
  };

  const activeRulesCount = data.rules.filter((r) => r.is_active).length;
  const successExecCount = data.executions.filter(
    (e) => e.status === "success"
  ).length;
  const inboxCount =
    data.chatwootIntegration?.inbox_mappings?.inboxes?.length ?? 0;

  const tabs: Array<{
    id: HubTab;
    label: string;
    badge?: string | number;
    icon: typeof Link2;
  }> = [
    {
      id: "channels",
      label: "Channels & Chatwoot",
      badge: data.socialAccounts.length + (data.chatwootIntegration ? 1 : 0),
      icon: Link2,
    },
    {
      id: "rules",
      label: "Automation Rules",
      badge: activeRulesCount,
      icon: Zap,
    },
    {
      id: "inbox",
      label: "Omnichannel Inbox",
      badge: data.initialConversations.length || undefined,
      icon: Inbox,
    },
    {
      id: "logs",
      label: "Auto-Post Queue & Logs",
      badge: data.scheduledQueue.length || undefined,
      icon: Activity,
    },
  ];

  return (
    <div className="space-y-6 pb-10">
      <Breadcrumb />

      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/10 text-primary text-xs font-bold mb-2">
            <Workflow className="w-3.5 h-3.5" />
            Meta Group &amp; Chatwoot Omnichannel
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold text-on-surface">
            Social &amp; Omnichannel Automation Hub
          </h1>
          <p className="text-sm text-on-surface-variant mt-1 max-w-3xl">
            Pusat kendali otomatisasi WhatsApp Business, Instagram, dan Facebook untuk{" "}
            <strong className="text-on-surface">{data.organizationName}</strong>: mulai dari Auto-Post konten terjadwal hingga balasan pelanggan berbasis Chatwoot &amp; Brand AI.
          </p>
        </div>
      </div>

      {!data.migrationReady && (
        <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          <div className="text-xs sm:text-sm text-on-surface space-y-1">
            <p className="font-bold">
              Migrasi Database Automation Hub Belum Diterapkan di Supabase Online
            </p>
            <p className="text-on-surface-variant">
              Jalankan file migrasi{" "}
              <code>supabase/migrations/20261230000001_social_automation_hub.sql</code>{" "}
              melalui <code>npx supabase db push</code> atau SQL Editor Supabase untuk mengaktifkan penyimpanan Chatwoot Bridge, Automation Rules, dan Execution Logs.
            </p>
          </div>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="p-4">
          <p className="text-xs font-semibold text-on-surface-variant">
            Meta &amp; Social Channels
          </p>
          <p className="text-2xl font-bold text-on-surface mt-1">
            {data.socialAccounts.length}
          </p>
          <p className="text-xs text-on-surface-variant mt-1">
            Token terenkripsi AES-256-GCM
          </p>
        </Card>

        <Card className="p-4">
          <p className="text-xs font-semibold text-on-surface-variant">
            Chatwoot Omnichannel Bridge
          </p>
          <p className="text-2xl font-bold text-on-surface mt-1">
            {data.chatwootIntegration ? "Connected" : "Ready"}
          </p>
          <p className="text-xs text-on-surface-variant mt-1">
            {data.chatwootIntegration
              ? `${inboxCount} inbox terpetakan`
              : "Siap dihubungkan kapan saja"}
          </p>
        </Card>

        <Card className="p-4">
          <p className="text-xs font-semibold text-on-surface-variant">
            Active Automation Rules
          </p>
          <p className="text-2xl font-bold text-on-surface mt-1">
            {activeRulesCount}
          </p>
          <p className="text-xs text-on-surface-variant mt-1">
            WA, Comment-to-DM &amp; Brand AI
          </p>
        </Card>

        <Card className="p-4">
          <p className="text-xs font-semibold text-on-surface-variant">
            Successful Automations
          </p>
          <p className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 mt-1">
            {successExecCount}
          </p>
          <p className="text-xs text-on-surface-variant mt-1">
            {data.scheduledQueue.length} konten dalam antrean jadwal
          </p>
        </Card>
      </div>

      <div
        role="tablist"
        aria-label="Menu Automation Hub"
        className="flex flex-wrap gap-2 p-1.5 rounded-2xl bg-surface-container-low border border-outline-variant/30"
      >
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold transition-all ${
                isActive
                  ? "bg-primary-container text-on-primary-container shadow-sm"
                  : "text-on-surface-variant hover:text-on-surface hover:bg-surface-container"
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{tab.label}</span>
              {tab.badge !== undefined && (
                <span
                  className={`px-2 py-0.5 rounded-full text-xs font-bold ${
                    isActive
                      ? "bg-primary text-on-primary"
                      : "bg-surface-container-high text-on-surface-variant"
                  }`}
                >
                  {tab.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {activeTab === "channels" && (
        <ChannelsPanel
          canManageChannels={data.canManageChannels}
          metaOAuthConfigured={data.metaOAuthConfigured}
          metaWebhookUrl={data.metaWebhookUrl}
          socialAccounts={data.socialAccounts}
          chatwootIntegration={data.chatwootIntegration}
          brands={data.brands}
          whatsappTemplates={data.whatsappTemplates}
          onNotice={showNotice}
        />
      )}

      {activeTab === "rules" && (
        <RulesPanel
          canManageRules={data.canManageRules}
          rules={data.rules}
          brands={data.brands}
          whatsappTemplates={data.whatsappTemplates}
          onNotice={showNotice}
        />
      )}

      {activeTab === "inbox" && (
        <InboxPanel
          chatwootIntegration={data.chatwootIntegration}
          initialConversations={data.initialConversations}
          brands={data.brands}
          canReply={data.canManageRules}
          onSwitchToChannels={() => setActiveTab("channels")}
          onNotice={showNotice}
        />
      )}

      {activeTab === "logs" && (
        <QueueLogsPanel
          canManageRules={data.canManageRules}
          scheduledQueue={data.scheduledQueue}
          executions={data.executions}
          onNotice={showNotice}
        />
      )}

      <AlertModal
        open={Boolean(notice)}
        onOpenChange={(open) => !open && setNotice(null)}
      >
        <AlertModalContent>
          <AlertModalHeader>
            <AlertModalTitle>{notice?.title}</AlertModalTitle>
            <AlertModalDescription>{notice?.description}</AlertModalDescription>
          </AlertModalHeader>
          <AlertModalFooter>
            <AlertModalAction
              onClick={() => setNotice(null)}
              className={
                notice?.isError ? "bg-red-600 hover:bg-red-700" : undefined
              }
            >
              Mengerti
            </AlertModalAction>
          </AlertModalFooter>
        </AlertModalContent>
      </AlertModal>
    </div>
  );
}
