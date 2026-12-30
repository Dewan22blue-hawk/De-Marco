import { createClient } from "@/lib/supabase/server";
import { getCurrentUserContext } from "@/lib/auth/authorization";
import { encryptSecret, resolveStoredSecret } from "@/lib/crypto/vault";
import { createAuditLog } from "@/lib/audit";
import { getAutomationServiceClient } from "./automation-engine";
import {
  publishFacebookPagePost,
  publishInstagramMedia,
  verifyMetaChannelToken,
} from "./meta-graph";

export interface SocialAccount {
  id: string;
  organization_id: string;
  platform: "instagram" | "facebook" | "linkedin" | "whatsapp" | "website" | "other";
  account_id: string;
  account_name: string;
  status: string;
  expires_at?: string | null;
  provider_type?: "meta_direct" | "chatwoot" | "n8n";
  waba_id?: string | null;
  phone_number_id?: string | null;
  page_id?: string | null;
  ig_business_account_id?: string | null;
  last_synced_at?: string | null;
  last_error?: string | null;
}

export interface PostContent {
  text: string;
  mediaUrls?: string[];
  isVideo?: boolean;
}

export class SocialService {
  static async getAccounts(): Promise<SocialAccount[]> {
    const context = await getCurrentUserContext();
    if (!context) throw new Error("Unauthorized");

    const supabase = await createClient();

    const extendedRes = await supabase
      .from("social_accounts")
      .select(
        "id, organization_id, platform, account_id, account_name, status, expires_at, provider_type, waba_id, phone_number_id, page_id, ig_business_account_id, last_synced_at, last_error"
      )
      .eq("organization_id", context.organization.id)
      .order("created_at", { ascending: false });

    if (!extendedRes.error && extendedRes.data) {
      return extendedRes.data as SocialAccount[];
    }

    // Fallback when migration 20261230000001_social_automation_hub.sql has not been pushed yet.
    const legacyRes = await supabase
      .from("social_accounts")
      .select("id, organization_id, platform, account_id, account_name, status, expires_at")
      .eq("organization_id", context.organization.id);

    if (legacyRes.error) {
      console.error("Error fetching social accounts:", legacyRes.error);
      return [];
    }

    return (legacyRes.data ?? []) as SocialAccount[];
  }

  static async connectAccount(payload: {
    platform: string;
    account_id: string;
    account_name: string;
    access_token: string;
    expires_at?: string | null;
    provider_type?: "meta_direct" | "chatwoot" | "n8n";
    waba_id?: string | null;
    phone_number_id?: string | null;
    page_id?: string | null;
    ig_business_account_id?: string | null;
  }): Promise<SocialAccount> {
    const context = await getCurrentUserContext();
    if (!context) throw new Error("Unauthorized");

    const supabase = await createClient();
    const encryptedToken = encryptSecret(payload.access_token.trim());

    const upsertRow = {
      organization_id: context.organization.id,
      platform: payload.platform,
      account_id: payload.account_id.trim(),
      account_name: payload.account_name.trim(),
      access_token: encryptedToken,
      token_encrypted: true,
      expires_at: payload.expires_at ?? null,
      provider_type: payload.provider_type ?? "meta_direct",
      waba_id: payload.waba_id || null,
      phone_number_id: payload.phone_number_id || null,
      page_id: payload.page_id || null,
      ig_business_account_id: payload.ig_business_account_id || null,
      status: "active",
      last_error: null,
      updated_at: new Date().toISOString(),
      created_by: context.user.id,
    };

    const { data: saved, error } = await supabase
      .from("social_accounts")
      .upsert(upsertRow, { onConflict: "organization_id,platform,account_id" })
      .select(
        "id, organization_id, platform, account_id, account_name, status, expires_at, provider_type, waba_id, phone_number_id, page_id, ig_business_account_id"
      )
      .single();

    if (error) {
      throw new Error(error.message || "Gagal menyimpan koneksi akun sosial");
    }

    await createAuditLog({
      organization_id: context.organization.id,
      table_name: "social_accounts",
      record_id: saved.id,
      action: "create",
      new_data: {
        platform: saved.platform,
        account_id: saved.account_id,
        account_name: saved.account_name,
        token_encrypted: true,
      },
    });

    return saved as SocialAccount;
  }

  static async verifyAccountConnection(accountId: string): Promise<{
    valid: boolean;
    resolvedName?: string;
    error?: string;
  }> {
    const context = await getCurrentUserContext();
    if (!context) throw new Error("Unauthorized");

    const admin = getAutomationServiceClient();
    const { data: account, error } = await admin
      .from("social_accounts")
      .select(
        "id, organization_id, platform, account_id, account_name, access_token, token_encrypted, phone_number_id, ig_business_account_id, page_id"
      )
      .eq("id", accountId)
      .eq("organization_id", context.organization.id)
      .single();

    if (error || !account) {
      return { valid: false, error: "Akun sosial tidak ditemukan di organisasi Anda" };
    }

    const token = resolveStoredSecret(account.access_token, account.token_encrypted);
    const check = await verifyMetaChannelToken({
      platform: account.platform,
      accountId: account.account_id,
      accessToken: token,
      phoneNumberId: account.phone_number_id,
      igBusinessAccountId: account.ig_business_account_id,
      pageId: account.page_id,
    });

    await admin
      .from("social_accounts")
      .update({
        status: check.valid ? "active" : "error",
        last_synced_at: new Date().toISOString(),
        last_error: check.valid ? null : check.error || "Token verification failed",
        ...(check.valid && check.name ? { account_name: check.name } : {}),
      })
      .eq("id", account.id)
      .eq("organization_id", context.organization.id);

    return {
      valid: check.valid,
      resolvedName: check.name,
      error: check.error,
    };
  }

  static async postContent(
    accountId: string,
    content: PostContent
  ): Promise<{ success: boolean; url?: string; error?: string }> {
    const context = await getCurrentUserContext();
    if (!context) return { success: false, error: "Unauthorized" };

    const admin = getAutomationServiceClient();
    const { data: account, error } = await admin
      .from("social_accounts")
      .select(
        "id, organization_id, platform, account_id, access_token, token_encrypted, page_id, ig_business_account_id"
      )
      .eq("id", accountId)
      .eq("organization_id", context.organization.id)
      .single();

    if (error || !account) {
      return { success: false, error: "Account not found or access denied" };
    }

    const accessToken = resolveStoredSecret(account.access_token, account.token_encrypted);
    const mediaUrl = content.mediaUrls?.[0];

    if (account.platform === "facebook") {
      const res = await publishFacebookPagePost({
        pageId: account.page_id || account.account_id,
        accessToken,
        message: content.text,
        mediaUrl,
        isVideo: content.isVideo,
      });
      return { success: res.success, url: res.publishedUrl, error: res.error };
    }

    if (account.platform === "instagram") {
      const res = await publishInstagramMedia({
        igAccountId: account.ig_business_account_id || account.account_id,
        accessToken,
        caption: content.text,
        mediaUrl,
        isVideo: content.isVideo,
      });
      return { success: res.success, url: res.publishedUrl, error: res.error };
    }

    return {
      success: false,
      error: `Direct publishing belum didukung untuk platform ${account.platform}`,
    };
  }
}
