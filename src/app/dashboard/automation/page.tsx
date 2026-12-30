import { Suspense } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUserContext, hasPermission } from "@/lib/auth/authorization";
import { SocialService } from "@/lib/social";
import {
  type ChatwootConversationSummary,
  getOrgChatwootConfig,
  listChatwootConversations,
} from "@/lib/social/chatwoot-client";
import { isMetaOAuthConfigured } from "@/lib/social/meta-graph";
import { Loading } from "@/components/ui/loading";
import { AutomationHubClient } from "./automation-hub-client";
import type {
  AutomationExecutionView,
  AutomationHubInitialData,
  AutomationRuleView,
  BrandOptionItem,
  ChatwootIntegrationView,
  QueuedCalendarPostView,
  WhatsAppTemplateView,
} from "./types";

export const metadata = {
  title: "Automation Hub | De-Marco Studio",
};

async function resolveBaseAppOrigin(): Promise<string> {
  if (process.env.NEXT_PUBLIC_APP_URL) {
    return process.env.NEXT_PUBLIC_APP_URL.replace(/\/+$/, "");
  }
  const hdrs = await headers();
  const host = hdrs.get("x-forwarded-host") || hdrs.get("host") || "localhost:3000";
  const proto = hdrs.get("x-forwarded-proto") || (host.includes("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

export default async function AutomationHubPage() {
  const context = await getCurrentUserContext();
  if (!context) {
    redirect("/login");
  }

  const orgId = context.organization.id;
  const [
    supabase,
    origin,
    canUpdateOrg,
    canUpdateAutomation,
    canCreateAutomation,
    canUpdateCampaigns,
    socialAccounts,
  ] = await Promise.all([
    createClient(),
    resolveBaseAppOrigin(),
    hasPermission("organizations.update"),
    hasPermission("automation.update"),
    hasPermission("automation.create"),
    hasPermission("campaigns.update"),
    SocialService.getAccounts(),
  ]);

  const canManageChannels = canUpdateOrg || canUpdateAutomation;
  const canManageRules =
    canManageChannels || canCreateAutomation || canUpdateCampaigns;

  const [
    cwRes,
    brandsRes,
    rulesRes,
    execRes,
    waTplRes,
    queueRes,
  ] = await Promise.all([
    supabase
      .from("chatwoot_integrations")
      .select(
        "id, organization_id, base_url, chatwoot_account_id, inbox_mappings, ai_auto_reply_enabled, ai_reply_mode, default_brand_id, status, last_verified_at, last_error"
      )
      .eq("organization_id", orgId)
      .maybeSingle(),
    supabase
      .from("brands")
      .select("id, name, is_default")
      .eq("organization_id", orgId)
      .is("deleted_at", null)
      .order("is_default", { ascending: false }),
    supabase
      .from("automation_rules")
      .select("*")
      .eq("organization_id", orgId)
      .order("priority", { ascending: true })
      .order("created_at", { ascending: false }),
    supabase
      .from("automation_executions")
      .select("*")
      .eq("organization_id", orgId)
      .order("created_at", { ascending: false })
      .limit(50),
    supabase
      .from("whatsapp_templates")
      .select("id, social_account_id, name, language, category, status, last_synced_at")
      .eq("organization_id", orgId)
      .order("name", { ascending: true }),
    supabase
      .from("content_calendar")
      .select("id, content_id, platform, scheduled_at, status, is_auto_post, notes, content:contents(title)")
      .eq("organization_id", orgId)
      .eq("is_auto_post", true)
      .order("scheduled_at", { ascending: false })
      .limit(25),
  ]);

  const migrationMissing = Boolean(
    cwRes.error?.code === "42P01" ||
      rulesRes.error?.code === "42P01" ||
      cwRes.error?.message?.includes("does not exist") ||
      rulesRes.error?.message?.includes("does not exist")
  );

  const webhookCallbackUrl = `${origin}/api/webhooks/chatwoot?org=${orgId}`;
  const chatwootIntegration: ChatwootIntegrationView | null =
    !cwRes.error && cwRes.data
      ? {
          ...(cwRes.data as Omit<ChatwootIntegrationView, "webhook_callback_url">),
          inbox_mappings:
            (cwRes.data.inbox_mappings as ChatwootIntegrationView["inbox_mappings"]) ?? {},
          webhook_callback_url: webhookCallbackUrl,
        }
      : null;

  let initialConversations: ChatwootConversationSummary[] = [];
  if (chatwootIntegration) {
    try {
      const cfg = await getOrgChatwootConfig(orgId);
      if (cfg) {
        const convRes = await listChatwootConversations(cfg, { status: "open" });
        if (convRes.ok) {
          initialConversations = convRes.conversations;
        }
      }
    } catch {
      initialConversations = [];
    }
  }

  const scheduledQueue: QueuedCalendarPostView[] = (queueRes.data ?? []).map(
    (row: Record<string, unknown>) => {
      const contentRel = row.content as
        | { title?: string }
        | Array<{ title?: string }>
        | null;
      const title = Array.isArray(contentRel)
        ? contentRel[0]?.title
        : contentRel?.title;
      return {
        id: String(row.id),
        content_id: row.content_id ? String(row.content_id) : null,
        platform: row.platform ? String(row.platform) : null,
        scheduled_at: String(row.scheduled_at),
        status: String(row.status || "scheduled"),
        is_auto_post: Boolean(row.is_auto_post),
        notes: row.notes ? String(row.notes) : null,
        content_title: title || "Konten Terjadwal",
      };
    }
  );

  const initialData: AutomationHubInitialData = {
    organizationId: orgId,
    organizationName: context.organization.name,
    canManageChannels,
    canManageRules,
    metaOAuthConfigured: isMetaOAuthConfigured(),
    metaWebhookUrl: `${origin}/api/webhooks/meta`,
    migrationReady: !migrationMissing,
    socialAccounts,
    chatwootIntegration,
    brands: (brandsRes.data ?? []) as BrandOptionItem[],
    rules: (rulesRes.data ?? []) as AutomationRuleView[],
    executions: (execRes.data ?? []) as AutomationExecutionView[],
    whatsappTemplates: (waTplRes.data ?? []) as WhatsAppTemplateView[],
    scheduledQueue,
    initialConversations,
  };

  return (
    <Suspense fallback={<Loading />}>
      <AutomationHubClient data={initialData} />
    </Suspense>
  );
}
