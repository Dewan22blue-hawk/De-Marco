import type { SocialAccount } from "@/lib/social";
import type {
  ChatwootConversationSummary,
  ChatwootInboxSummary,
} from "@/lib/social/chatwoot-client";

export interface BrandOptionItem {
  id: string;
  name: string;
  is_default: boolean;
}

export interface ChatwootIntegrationView {
  id: string;
  organization_id: string;
  base_url: string;
  chatwoot_account_id: number;
  inbox_mappings: {
    inboxes?: ChatwootInboxSummary[];
  };
  ai_auto_reply_enabled: boolean;
  ai_reply_mode: "auto_send" | "draft_note";
  default_brand_id: string | null;
  status: string;
  last_verified_at: string | null;
  last_error: string | null;
  webhook_callback_url: string;
}

export interface AutomationRuleView {
  id: string;
  organization_id: string;
  brand_id: string | null;
  name: string;
  description: string | null;
  channel: "whatsapp" | "instagram" | "facebook";
  trigger_type:
    | "keyword_dm"
    | "comment_to_dm"
    | "inbound_ai_reply"
    | "scheduled_broadcast"
    | "lead_capture";
  trigger_config: {
    keywords?: string[];
    match_mode?: "contains" | "exact" | "starts_with";
  };
  action_type:
    | "send_reply"
    | "ai_brand_reply"
    | "send_wa_template"
    | "assign_chatwoot_label"
    | "handoff_human";
  action_config: {
    reply_template?: string;
    wa_template_name?: string;
    wa_template_language?: string;
    chatwoot_label?: string;
    ai_custom_instruction?: string;
  };
  is_active: boolean;
  priority: number;
  execution_count: number;
  last_triggered_at: string | null;
  created_at: string;
}

export interface AutomationExecutionView {
  id: string;
  rule_id: string | null;
  calendar_event_id: string | null;
  channel: string;
  direction: "outbound" | "inbound";
  provider: string;
  external_event_id: string | null;
  status: "pending" | "success" | "failed" | "skipped";
  request_summary: Record<string, unknown>;
  response_summary: Record<string, unknown>;
  error_message: string | null;
  latency_ms: number | null;
  created_at: string;
}

export interface WhatsAppTemplateView {
  id: string;
  social_account_id: string;
  name: string;
  language: string;
  category: string;
  status: string;
  last_synced_at: string;
}

export interface QueuedCalendarPostView {
  id: string;
  content_id: string | null;
  platform: string | null;
  scheduled_at: string;
  status: string;
  is_auto_post: boolean;
  notes: string | null;
  content_title: string;
}

export interface AutomationHubInitialData {
  organizationId: string;
  organizationName: string;
  canManageChannels: boolean;
  canManageRules: boolean;
  metaOAuthConfigured: boolean;
  metaWebhookUrl: string;
  migrationReady: boolean;
  socialAccounts: SocialAccount[];
  chatwootIntegration: ChatwootIntegrationView | null;
  brands: BrandOptionItem[];
  rules: AutomationRuleView[];
  executions: AutomationExecutionView[];
  whatsappTemplates: WhatsAppTemplateView[];
  scheduledQueue: QueuedCalendarPostView[];
  initialConversations: ChatwootConversationSummary[];
}
