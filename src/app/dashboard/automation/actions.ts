"use server";

import crypto from "crypto";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUserContext, hasPermission } from "@/lib/auth/authorization";
import { createAuditLog } from "@/lib/audit";
import { encryptSecret, resolveStoredSecret } from "@/lib/crypto/vault";
import { SocialService } from "@/lib/social";
import {
  executeDirectCalendarPublish,
  generateBrandSafeCustomerReply,
  getAutomationServiceClient,
} from "@/lib/social/automation-engine";
import {
  type ChatwootConversationSummary,
  type ChatwootMessageItem,
  getOrgChatwootConfig,
  listChatwootConversations,
  listChatwootMessages,
  normalizeAndValidateChatwootBaseUrl,
  sendChatwootConversationMessage,
  toggleChatwootConversationStatus,
  verifyAndDiscoverChatwootInboxes,
} from "@/lib/social/chatwoot-client";
import {
  fetchWhatsAppTemplates,
  sendWhatsAppTemplateMessage,
} from "@/lib/social/meta-graph";
import {
  connectMetaAccountSchema,
  saveChatwootIntegrationSchema,
  sendChatwootReplySchema,
  sendWhatsAppTestTemplateSchema,
  upsertAutomationRuleSchema,
} from "@/schemas/automation";

async function requireOrgAdminContext() {
  const context = await getCurrentUserContext();
  if (!context) throw new Error("Sesi login berakhir. Silakan login kembali.");

  const allowed =
    (await hasPermission("organizations.update")) ||
    (await hasPermission("automation.update"));
  if (!allowed) {
    throw new Error("Anda tidak memiliki izin untuk mengubah konfigurasi integrasi organisasi.");
  }

  return context;
}

async function requireRuleEditorContext() {
  const context = await getCurrentUserContext();
  if (!context) throw new Error("Sesi login berakhir. Silakan login kembali.");

  const allowed =
    (await hasPermission("automation.update")) ||
    (await hasPermission("automation.create")) ||
    (await hasPermission("campaigns.update")) ||
    (await hasPermission("organizations.update"));

  if (!allowed) {
    throw new Error("Anda tidak memiliki izin untuk mengelola aturan otomatisasi.");
  }

  return context;
}

export async function connectMetaChannelAction(rawInput: unknown): Promise<{
  success: boolean;
  verified?: boolean;
  message?: string;
  error?: string;
}> {
  try {
    await requireOrgAdminContext();
    const parsed = connectMetaAccountSchema.safeParse(rawInput);
    if (!parsed.success) {
      return {
        success: false,
        error: parsed.error.issues.map((i) => i.message).join(", "),
      };
    }

    const data = parsed.data;
    const saved = await SocialService.connectAccount({
      platform: data.platform,
      account_id: data.account_id,
      account_name: data.account_name,
      access_token: data.access_token,
      provider_type: data.provider_type,
      waba_id: data.waba_id || null,
      phone_number_id: data.phone_number_id || null,
      page_id: data.page_id || null,
      ig_business_account_id: data.ig_business_account_id || null,
    });

    let verified = true;
    let verifyMsg = "Akun berhasil disimpan dengan enkripsi AES-256-GCM.";

    if (
      data.platform === "instagram" ||
      data.platform === "facebook" ||
      data.platform === "whatsapp"
    ) {
      const check = await SocialService.verifyAccountConnection(saved.id);
      verified = check.valid;
      verifyMsg = check.valid
        ? `Terhubung & terverifikasi ke Meta (${check.resolvedName || data.account_name}).`
        : `Tersimpan, namun verifikasi Meta mengembalikan catatan: ${check.error}`;
    }

    revalidatePath("/dashboard/automation");
    revalidatePath("/dashboard/settings/social");
    return { success: true, verified, message: verifyMsg };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Gagal menghubungkan channel Meta",
    };
  }
}

export async function verifySocialAccountAction(accountId: string): Promise<{
  success: boolean;
  valid?: boolean;
  message?: string;
  error?: string;
}> {
  try {
    await requireOrgAdminContext();
    const res = await SocialService.verifyAccountConnection(accountId);
    revalidatePath("/dashboard/automation");
    revalidatePath("/dashboard/settings/social");

    if (!res.valid) {
      return { success: false, valid: false, error: res.error || "Token tidak valid" };
    }

    return {
      success: true,
      valid: true,
      message: `Koneksi aktif (${res.resolvedName || "Meta Verified"}).`,
    };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Gagal memverifikasi akun",
    };
  }
}

export async function disconnectSocialAccountAction(accountId: string): Promise<{
  success: boolean;
  error?: string;
}> {
  try {
    const context = await requireOrgAdminContext();
    const supabase = await createClient();

    const { error } = await supabase
      .from("social_accounts")
      .delete()
      .eq("id", accountId)
      .eq("organization_id", context.organization.id);

    if (error) {
      return { success: false, error: "Gagal memutuskan koneksi akun sosial" };
    }

    await createAuditLog({
      organization_id: context.organization.id,
      table_name: "social_accounts",
      record_id: accountId,
      action: "delete",
    });

    revalidatePath("/dashboard/automation");
    revalidatePath("/dashboard/settings/social");
    return { success: true };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Gagal menghapus akun sosial",
    };
  }
}

export async function syncWhatsAppTemplatesAction(accountId: string): Promise<{
  success: boolean;
  syncedCount?: number;
  error?: string;
}> {
  try {
    const context = await requireOrgAdminContext();
    const admin = getAutomationServiceClient();

    const { data: acc, error: accErr } = await admin
      .from("social_accounts")
      .select("id, organization_id, platform, account_id, waba_id, access_token, token_encrypted")
      .eq("id", accountId)
      .eq("organization_id", context.organization.id)
      .eq("platform", "whatsapp")
      .single();

    if (accErr || !acc) {
      return { success: false, error: "Akun WhatsApp Business tidak ditemukan" };
    }

    if (!acc.waba_id) {
      return {
        success: false,
        error: "WABA ID belum diisi pada akun WhatsApp ini. Perbarui koneksi dengan WABA ID untuk sinkronisasi template.",
      };
    }

    const token = resolveStoredSecret(acc.access_token, acc.token_encrypted);
    const tplRes = await fetchWhatsAppTemplates({
      wabaId: acc.waba_id,
      accessToken: token,
    });

    if (!tplRes.success) {
      return { success: false, error: tplRes.error };
    }

    if (tplRes.templates.length > 0) {
      const rows = tplRes.templates.map((t) => ({
        organization_id: context.organization.id,
        social_account_id: acc.id,
        meta_template_id: t.meta_template_id,
        name: t.name,
        language: t.language,
        category: t.category,
        status: t.status,
        components: t.components,
        last_synced_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      }));

      const { error: upsertErr } = await admin
        .from("whatsapp_templates")
        .upsert(rows, { onConflict: "organization_id,social_account_id,name,language" });

      if (upsertErr) {
        return { success: false, error: upsertErr.message };
      }
    }

    revalidatePath("/dashboard/automation");
    return { success: true, syncedCount: tplRes.templates.length };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Gagal menyinkronkan template WhatsApp",
    };
  }
}

export async function sendTestWhatsAppTemplateAction(rawInput: unknown): Promise<{
  success: boolean;
  externalId?: string;
  error?: string;
}> {
  try {
    const context = await requireRuleEditorContext();
    const parsed = sendWhatsAppTestTemplateSchema.safeParse(rawInput);
    if (!parsed.success) {
      return {
        success: false,
        error: parsed.error.issues.map((i) => i.message).join(", "),
      };
    }

    const admin = getAutomationServiceClient();
    const { data: acc } = await admin
      .from("social_accounts")
      .select("id, account_id, phone_number_id, access_token, token_encrypted")
      .eq("id", parsed.data.social_account_id)
      .eq("organization_id", context.organization.id)
      .eq("platform", "whatsapp")
      .single();

    if (!acc) {
      return { success: false, error: "Akun WhatsApp tidak ditemukan" };
    }

    const startedAt = Date.now();
    const token = resolveStoredSecret(acc.access_token, acc.token_encrypted);
    const res = await sendWhatsAppTemplateMessage({
      phoneNumberId: acc.phone_number_id || acc.account_id,
      accessToken: token,
      recipientPhone: parsed.data.recipient_phone,
      templateName: parsed.data.template_name,
      languageCode: parsed.data.language_code,
    });

    await admin.from("automation_executions").insert({
      organization_id: context.organization.id,
      channel: "whatsapp",
      direction: "outbound",
      provider: "whatsapp_cloud",
      external_event_id: res.externalPostId || null,
      status: res.success ? "success" : "failed",
      request_summary: {
        template_name: parsed.data.template_name,
        recipient_masked: parsed.data.recipient_phone.slice(0, 5) + "****",
      },
      response_summary: res.success ? { message_id: res.externalPostId } : {},
      error_message: res.error || null,
      latency_ms: Date.now() - startedAt,
    });

    revalidatePath("/dashboard/automation");
    if (!res.success) {
      return { success: false, error: res.error };
    }
    return { success: true, externalId: res.externalPostId };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Gagal mengirim pesan uji WhatsApp",
    };
  }
}

export async function saveChatwootIntegrationAction(rawInput: unknown): Promise<{
  success: boolean;
  verified?: boolean;
  inboxCount?: number;
  message?: string;
  error?: string;
}> {
  try {
    const context = await requireOrgAdminContext();
    const parsed = saveChatwootIntegrationSchema.safeParse(rawInput);
    if (!parsed.success) {
      return {
        success: false,
        error: parsed.error.issues.map((i) => i.message).join(", "),
      };
    }

    const input = parsed.data;
    const cleanBaseUrl = normalizeAndValidateChatwootBaseUrl(input.base_url);
    const admin = getAutomationServiceClient();

    if (input.default_brand_id) {
      const { data: brandCheck } = await admin
        .from("brands")
        .select("id")
        .eq("id", input.default_brand_id)
        .eq("organization_id", context.organization.id)
        .maybeSingle();
      if (!brandCheck) {
        return { success: false, error: "Brand Kit yang dipilih tidak valid untuk organisasi ini" };
      }
    }

    const existing = await getOrgChatwootConfig(context.organization.id);
    const plainApiToken = input.api_token?.trim() || existing?.apiToken;
    if (!plainApiToken) {
      return {
        success: false,
        error: "API Access Token Chatwoot wajib diisi saat konfigurasi pertama kali",
      };
    }

    const plainWebhookSecret =
      input.webhook_secret?.trim() ||
      existing?.webhookSecret ||
      crypto.randomBytes(24).toString("hex");

    const discovery = await verifyAndDiscoverChatwootInboxes({
      baseUrl: cleanBaseUrl,
      accountId: input.chatwoot_account_id,
      apiToken: plainApiToken,
    });

    const upsertData = {
      organization_id: context.organization.id,
      base_url: cleanBaseUrl,
      chatwoot_account_id: input.chatwoot_account_id,
      api_token_encrypted: encryptSecret(plainApiToken),
      webhook_secret_encrypted: encryptSecret(plainWebhookSecret),
      inbox_mappings: discovery.ok
        ? { inboxes: discovery.inboxes }
        : { inboxes: [] },
      ai_auto_reply_enabled: input.ai_auto_reply_enabled,
      ai_reply_mode: input.ai_reply_mode,
      default_brand_id: input.default_brand_id || null,
      status: discovery.ok ? "active" : "error",
      last_verified_at: discovery.ok ? new Date().toISOString() : null,
      last_error: discovery.ok ? null : discovery.error || "Gagal memverifikasi server Chatwoot",
      updated_by: context.user.id,
      updated_at: new Date().toISOString(),
      ...(existing ? {} : { created_by: context.user.id }),
    };

    const { data: savedRow, error: saveErr } = await admin
      .from("chatwoot_integrations")
      .upsert(upsertData, { onConflict: "organization_id" })
      .select("id")
      .single();

    if (saveErr) {
      return { success: false, error: saveErr.message };
    }

    await createAuditLog({
      organization_id: context.organization.id,
      table_name: "chatwoot_integrations",
      record_id: savedRow.id,
      action: existing ? "update" : "create",
      new_data: {
        base_url: cleanBaseUrl,
        chatwoot_account_id: input.chatwoot_account_id,
        ai_auto_reply_enabled: input.ai_auto_reply_enabled,
        ai_reply_mode: input.ai_reply_mode,
        verified: discovery.ok,
      },
    });

    revalidatePath("/dashboard/automation");

    return {
      success: true,
      verified: discovery.ok,
      inboxCount: discovery.inboxes.length,
      message: discovery.ok
        ? `Chatwoot Bridge aktif! Berhasil mendeteksi ${discovery.inboxes.length} inbox omnichannel.`
        : `Konfigurasi tersimpan terenkripsi, namun server Chatwoot belum merespons: ${discovery.error}`,
    };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Gagal menyimpan konfigurasi Chatwoot Bridge",
    };
  }
}

export async function testChatwootConnectionAction(): Promise<{
  success: boolean;
  inboxCount?: number;
  message?: string;
  error?: string;
}> {
  try {
    const context = await requireOrgAdminContext();
    const cfg = await getOrgChatwootConfig(context.organization.id);
    if (!cfg) {
      return { success: false, error: "Konfigurasi Chatwoot belum disimpan" };
    }

    const check = await verifyAndDiscoverChatwootInboxes(cfg);
    const admin = getAutomationServiceClient();

    await admin
      .from("chatwoot_integrations")
      .update({
        status: check.ok ? "active" : "error",
        ...(check.ok ? { inbox_mappings: { inboxes: check.inboxes } } : {}),
        last_verified_at: check.ok ? new Date().toISOString() : null,
        last_error: check.ok ? null : check.error || "Connection failed",
        updated_at: new Date().toISOString(),
      })
      .eq("organization_id", context.organization.id);

    revalidatePath("/dashboard/automation");

    if (!check.ok) {
      return { success: false, error: check.error };
    }

    return {
      success: true,
      inboxCount: check.inboxes.length,
      message: `Koneksi Chatwoot sehat (${check.inboxes.length} inbox terdeteksi).`,
    };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Gagal menguji koneksi Chatwoot",
    };
  }
}

export async function disconnectChatwootAction(): Promise<{
  success: boolean;
  error?: string;
}> {
  try {
    const context = await requireOrgAdminContext();
    const supabase = await createClient();

    const { error } = await supabase
      .from("chatwoot_integrations")
      .delete()
      .eq("organization_id", context.organization.id);

    if (error) {
      return { success: false, error: "Gagal menghapus integrasi Chatwoot" };
    }

    await createAuditLog({
      organization_id: context.organization.id,
      table_name: "chatwoot_integrations",
      action: "delete",
    });

    revalidatePath("/dashboard/automation");
    return { success: true };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Gagal menghapus integrasi Chatwoot",
    };
  }
}

export async function upsertAutomationRuleAction(rawInput: unknown): Promise<{
  success: boolean;
  error?: string;
}> {
  try {
    const context = await requireRuleEditorContext();
    const parsed = upsertAutomationRuleSchema.safeParse(rawInput);
    if (!parsed.success) {
      return {
        success: false,
        error: parsed.error.issues.map((i) => i.message).join(", "),
      };
    }

    const data = parsed.data;
    const supabase = await createClient();

    if (data.brand_id) {
      const { data: brandRow } = await supabase
        .from("brands")
        .select("id")
        .eq("id", data.brand_id)
        .eq("organization_id", context.organization.id)
        .maybeSingle();
      if (!brandRow) {
        return { success: false, error: "Brand Kit tidak ditemukan di organisasi Anda" };
      }
    }

    const rowPayload = {
      organization_id: context.organization.id,
      brand_id: data.brand_id || null,
      name: data.name,
      description: data.description || null,
      channel: data.channel,
      trigger_type: data.trigger_type,
      trigger_config: {
        keywords: data.keywords,
        match_mode: data.match_mode,
      },
      action_type: data.action_type,
      action_config: {
        reply_template: data.reply_template || "",
        wa_template_name: data.wa_template_name || "",
        wa_template_language: data.wa_template_language || "id",
        chatwoot_label: data.chatwoot_label || "",
        ai_custom_instruction: data.ai_custom_instruction || "",
      },
      priority: data.priority,
      is_active: data.is_active,
      updated_by: context.user.id,
      updated_at: new Date().toISOString(),
    };

    if (data.id) {
      const { error } = await supabase
        .from("automation_rules")
        .update(rowPayload)
        .eq("id", data.id)
        .eq("organization_id", context.organization.id);

      if (error) return { success: false, error: error.message };

      await createAuditLog({
        organization_id: context.organization.id,
        table_name: "automation_rules",
        record_id: data.id,
        action: "update",
        new_data: { name: data.name, channel: data.channel, action_type: data.action_type },
      });
    } else {
      const { data: created, error } = await supabase
        .from("automation_rules")
        .insert({ ...rowPayload, created_by: context.user.id })
        .select("id")
        .single();

      if (error) return { success: false, error: error.message };

      await createAuditLog({
        organization_id: context.organization.id,
        table_name: "automation_rules",
        record_id: created.id,
        action: "create",
        new_data: { name: data.name, channel: data.channel, action_type: data.action_type },
      });
    }

    revalidatePath("/dashboard/automation");
    return { success: true };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Gagal menyimpan aturan otomatisasi",
    };
  }
}

export async function toggleAutomationRuleAction(
  ruleId: string,
  isActive: boolean
): Promise<{ success: boolean; error?: string }> {
  try {
    const context = await requireRuleEditorContext();
    const supabase = await createClient();

    const { error } = await supabase
      .from("automation_rules")
      .update({
        is_active: isActive,
        updated_by: context.user.id,
        updated_at: new Date().toISOString(),
      })
      .eq("id", ruleId)
      .eq("organization_id", context.organization.id);

    if (error) return { success: false, error: error.message };

    revalidatePath("/dashboard/automation");
    return { success: true };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Gagal memperbarui status rule",
    };
  }
}

export async function deleteAutomationRuleAction(ruleId: string): Promise<{
  success: boolean;
  error?: string;
}> {
  try {
    const context = await requireRuleEditorContext();
    const supabase = await createClient();

    const { error } = await supabase
      .from("automation_rules")
      .delete()
      .eq("id", ruleId)
      .eq("organization_id", context.organization.id);

    if (error) return { success: false, error: error.message };

    await createAuditLog({
      organization_id: context.organization.id,
      table_name: "automation_rules",
      record_id: ruleId,
      action: "delete",
    });

    revalidatePath("/dashboard/automation");
    return { success: true };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Gagal menghapus rule otomatisasi",
    };
  }
}

export async function triggerManualPublishAction(calendarEventId: string): Promise<{
  success: boolean;
  publishedUrl?: string;
  error?: string;
}> {
  try {
    const context = await requireRuleEditorContext();
    const res = await executeDirectCalendarPublish({
      organizationId: context.organization.id,
      calendarEventId,
    });

    revalidatePath("/dashboard/automation");
    revalidatePath("/dashboard/calendar");
    revalidatePath("/dashboard/contents");
    return res;
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Gagal menjalankan direct publish",
    };
  }
}

export async function fetchChatwootConversationsAction(opts?: {
  status?: "open" | "pending" | "resolved" | "all";
  inboxId?: number;
}): Promise<{
  ok: boolean;
  conversations: ChatwootConversationSummary[];
  error?: string;
}> {
  const context = await getCurrentUserContext();
  if (!context) return { ok: false, conversations: [], error: "Unauthorized" };

  const cfg = await getOrgChatwootConfig(context.organization.id);
  if (!cfg) {
    return {
      ok: false,
      conversations: [],
      error: "Chatwoot Bridge belum dikonfigurasi untuk organisasi ini",
    };
  }

  return listChatwootConversations(cfg, opts);
}

export async function fetchChatwootMessagesAction(conversationId: number): Promise<{
  ok: boolean;
  messages: ChatwootMessageItem[];
  error?: string;
}> {
  const context = await getCurrentUserContext();
  if (!context) return { ok: false, messages: [], error: "Unauthorized" };

  const cfg = await getOrgChatwootConfig(context.organization.id);
  if (!cfg) return { ok: false, messages: [], error: "Chatwoot Bridge belum dikonfigurasi" };

  return listChatwootMessages(cfg, conversationId);
}

export async function generateInboxAiDraftAction(params: {
  channel: string;
  customerName: string;
  customerMessage: string;
  brandId?: string | null;
}): Promise<{ success: boolean; draft?: string; error?: string }> {
  try {
    const context = await getCurrentUserContext();
    if (!context) return { success: false, error: "Unauthorized" };

    if (!params.customerMessage.trim()) {
      return { success: false, error: "Tidak ada pesan pelanggan untuk dianalisis" };
    }

    const admin = getAutomationServiceClient();
    const draft = await generateBrandSafeCustomerReply({
      admin,
      organizationId: context.organization.id,
      brandId: params.brandId,
      channel: params.channel,
      customerName: params.customerName,
      customerMessage: params.customerMessage,
      actorUserId: context.user.id,
    });

    return { success: true, draft };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Gagal menyusun draf balasan AI",
    };
  }
}

export async function sendInboxReplyAction(rawInput: unknown): Promise<{
  success: boolean;
  error?: string;
}> {
  try {
    const context = await requireRuleEditorContext();
    const parsed = sendChatwootReplySchema.safeParse(rawInput);
    if (!parsed.success) {
      return {
        success: false,
        error: parsed.error.issues.map((i) => i.message).join(", "),
      };
    }

    const cfg = await getOrgChatwootConfig(context.organization.id);
    if (!cfg) {
      return { success: false, error: "Chatwoot Bridge belum terhubung" };
    }

    const startedAt = Date.now();
    const res = await sendChatwootConversationMessage(
      cfg,
      parsed.data.conversation_id,
      {
        content: parsed.data.content,
        privateNote: parsed.data.private_note,
      }
    );

    const admin = getAutomationServiceClient();
    await admin.from("automation_executions").insert({
      organization_id: context.organization.id,
      channel: "whatsapp",
      direction: "outbound",
      provider: "chatwoot",
      external_event_id: res.messageId ? `cw-out:${res.messageId}` : null,
      status: res.ok ? "success" : "failed",
      request_summary: {
        conversation_id: parsed.data.conversation_id,
        private_note: parsed.data.private_note,
        preview: parsed.data.content.slice(0, 140),
      },
      response_summary: res.ok ? { message_id: res.messageId } : {},
      error_message: res.error || null,
      latency_ms: Date.now() - startedAt,
    });

    if (!res.ok) {
      return { success: false, error: res.error };
    }

    revalidatePath("/dashboard/automation");
    return { success: true };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Gagal mengirim balasan",
    };
  }
}

export async function updateInboxStatusAction(
  conversationId: number,
  status: "open" | "pending" | "resolved"
): Promise<{ success: boolean; error?: string }> {
  try {
    const context = await requireRuleEditorContext();
    const cfg = await getOrgChatwootConfig(context.organization.id);
    if (!cfg) return { success: false, error: "Chatwoot Bridge belum terhubung" };

    const res = await toggleChatwootConversationStatus(cfg, conversationId, status);
    if (!res.ok) return { success: false, error: res.error };
    return { success: true };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Gagal mengubah status percakapan",
    };
  }
}
