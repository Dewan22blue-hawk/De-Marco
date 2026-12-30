import { z } from "zod";

export const socialPlatformSchema = z.enum([
  "instagram",
  "facebook",
  "whatsapp",
  "linkedin",
  "website",
  "other",
]);

export const metaChannelPlatformSchema = z.enum([
  "instagram",
  "facebook",
  "whatsapp",
]);

export const connectMetaAccountSchema = z.object({
  platform: socialPlatformSchema,
  account_name: z.string().trim().min(1, "Nama akun wajib diisi").max(120),
  account_id: z.string().trim().min(1, "Account ID wajib diisi").max(120),
  access_token: z.string().trim().min(10, "Access Token tidak valid").max(2048),
  provider_type: z.enum(["meta_direct", "chatwoot", "n8n"]).default("meta_direct"),
  waba_id: z.string().trim().max(120).optional().or(z.literal("")),
  phone_number_id: z.string().trim().max(120).optional().or(z.literal("")),
  page_id: z.string().trim().max(120).optional().or(z.literal("")),
  ig_business_account_id: z.string().trim().max(120).optional().or(z.literal("")),
});

export const saveChatwootIntegrationSchema = z.object({
  base_url: z
    .string()
    .trim()
    .url("Base URL Chatwoot harus berupa URL valid (misal https://app.chatwoot.com)")
    .max(300),
  chatwoot_account_id: z.coerce
    .number()
    .int()
    .positive("Account ID Chatwoot harus berupa angka positif"),
  api_token: z.string().trim().max(512).optional().or(z.literal("")),
  webhook_secret: z.string().trim().max(512).optional().or(z.literal("")),
  ai_auto_reply_enabled: z.boolean().default(false),
  ai_reply_mode: z.enum(["auto_send", "draft_note"]).default("draft_note"),
  default_brand_id: z.string().uuid().optional().nullable().or(z.literal("")),
});

export const automationTriggerTypeSchema = z.enum([
  "keyword_dm",
  "comment_to_dm",
  "inbound_ai_reply",
  "scheduled_broadcast",
  "lead_capture",
]);

export const automationActionTypeSchema = z.enum([
  "send_reply",
  "ai_brand_reply",
  "send_wa_template",
  "assign_chatwoot_label",
  "handoff_human",
]);

export const upsertAutomationRuleSchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().trim().min(2, "Nama rule minimal 2 karakter").max(120),
  description: z.string().trim().max(400).optional().or(z.literal("")),
  brand_id: z.string().uuid().optional().nullable().or(z.literal("")),
  channel: metaChannelPlatformSchema,
  trigger_type: automationTriggerTypeSchema,
  keywords: z.array(z.string().trim().min(1).max(60)).max(30).default([]),
  match_mode: z.enum(["contains", "exact", "starts_with"]).default("contains"),
  action_type: automationActionTypeSchema,
  reply_template: z.string().trim().max(2000).optional().or(z.literal("")),
  wa_template_name: z.string().trim().max(120).optional().or(z.literal("")),
  wa_template_language: z.string().trim().max(20).default("id"),
  chatwoot_label: z.string().trim().max(80).optional().or(z.literal("")),
  ai_custom_instruction: z.string().trim().max(600).optional().or(z.literal("")),
  priority: z.coerce.number().int().min(1).max(1000).default(10),
  is_active: z.boolean().default(true),
});

export const sendChatwootReplySchema = z.object({
  conversation_id: z.coerce.number().int().positive(),
  content: z.string().trim().min(1, "Isi pesan tidak boleh kosong").max(4000),
  private_note: z.boolean().default(false),
});

export const sendWhatsAppTestTemplateSchema = z.object({
  social_account_id: z.string().uuid(),
  recipient_phone: z
    .string()
    .trim()
    .regex(/^\+?[1-9]\d{7,15}$/, "Nomor tujuan wajib format internasional (misal 628123456789)"),
  template_name: z.string().trim().min(1).max(120),
  language_code: z.string().trim().min(2).max(15).default("id"),
});

export const chatwootWebhookPayloadSchema = z
  .object({
    event: z.string(),
    id: z.union([z.number(), z.string()]).optional(),
    message_type: z.union([z.string(), z.number()]).optional(),
    private: z.boolean().optional(),
    content: z.string().nullable().optional(),
    account: z
      .object({
        id: z.number(),
        name: z.string().optional(),
      })
      .optional(),
    inbox: z
      .object({
        id: z.number(),
        name: z.string().optional(),
        channel_type: z.string().optional(),
      })
      .optional(),
    conversation: z
      .object({
        id: z.number(),
        inbox_id: z.number().optional(),
        channel: z.string().optional(),
        status: z.string().optional(),
        labels: z.array(z.string()).optional(),
      })
      .optional(),
    sender: z
      .object({
        id: z.union([z.number(), z.string()]).optional(),
        name: z.string().optional(),
        phone_number: z.string().nullable().optional(),
        type: z.string().optional(),
      })
      .optional(),
  })
  .passthrough();

export type SocialPlatform = z.infer<typeof socialPlatformSchema>;
export type MetaChannelPlatform = z.infer<typeof metaChannelPlatformSchema>;
export type ConnectMetaAccountInput = z.infer<typeof connectMetaAccountSchema>;
export type SaveChatwootIntegrationInput = z.infer<typeof saveChatwootIntegrationSchema>;
export type UpsertAutomationRuleInput = z.infer<typeof upsertAutomationRuleSchema>;
export type AutomationTriggerType = z.infer<typeof automationTriggerTypeSchema>;
export type AutomationActionType = z.infer<typeof automationActionTypeSchema>;
