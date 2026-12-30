import crypto from "crypto";
import { timingSafeCompare } from "@/lib/crypto/vault";

const META_GRAPH_VERSION = "v21.0";
const META_GRAPH_BASE = `https://graph.facebook.com/${META_GRAPH_VERSION}`;

export interface MetaGraphErrorPayload {
  error?: {
    message?: string;
    type?: string;
    code?: number;
    error_subcode?: number;
    fbtrace_id?: string;
  };
}

export interface MetaTokenVerificationResult {
  valid: boolean;
  id?: string;
  name?: string;
  expiresAt?: string | null;
  scopes?: string[];
  error?: string;
}

export interface MetaPublishResult {
  success: boolean;
  externalPostId?: string;
  publishedUrl?: string;
  error?: string;
  raw?: Record<string, unknown>;
}

export interface MetaWhatsAppTemplateSummary {
  meta_template_id: string;
  name: string;
  language: string;
  category: "MARKETING" | "UTILITY" | "AUTHENTICATION";
  status: "APPROVED" | "PENDING" | "REJECTED" | "PAUSED" | "DISABLED";
  components: unknown[];
}

export interface DiscoveredMetaAsset {
  platform: "facebook" | "instagram" | "whatsapp";
  account_id: string;
  account_name: string;
  access_token: string;
  page_id?: string;
  ig_business_account_id?: string;
  waba_id?: string;
  phone_number_id?: string;
}

function sanitizeMetaError(raw: unknown): string {
  const msg = raw instanceof Error ? raw.message : String(raw ?? "Meta API request failed");
  return msg
    .replace(/access_token=[^&\s]+/gi, "access_token=[REDACTED]")
    .replace(/EAA[0-9A-Za-z]+/g, "[REDACTED_META_TOKEN]")
    .slice(0, 400);
}

async function metaFetchJson<T>(
  path: string,
  accessToken: string,
  init?: RequestInit
): Promise<{ ok: boolean; status: number; data: T & MetaGraphErrorPayload }> {
  const url = path.startsWith("https://") ? path : `${META_GRAPH_BASE}${path}`;
  const headers = new Headers(init?.headers);
  headers.set("Authorization", `Bearer ${accessToken}`);
  if (init?.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const res = await fetch(url, {
    ...init,
    headers,
    signal: AbortSignal.timeout(15000),
    cache: "no-store",
  });

  const data = (await res.json().catch(() => ({}))) as T & MetaGraphErrorPayload;
  return { ok: res.ok, status: res.status, data };
}

export function isMetaOAuthConfigured(): boolean {
  return Boolean(process.env.META_APP_ID && process.env.META_APP_SECRET);
}

export function buildMetaOAuthAuthorizeUrl(params: {
  redirectUri: string;
  state: string;
}): string {
  const appId = process.env.META_APP_ID;
  if (!appId) {
    throw new Error("META_APP_ID belum dikonfigurasi di server");
  }

  const scopes = [
    "pages_show_list",
    "pages_read_engagement",
    "pages_manage_posts",
    "pages_messaging",
    "instagram_basic",
    "instagram_content_publish",
    "instagram_manage_comments",
    "instagram_manage_messages",
    "whatsapp_business_management",
    "whatsapp_business_messaging",
    "business_management",
  ];

  const url = new URL(`https://www.facebook.com/${META_GRAPH_VERSION}/dialog/oauth`);
  url.searchParams.set("client_id", appId);
  url.searchParams.set("redirect_uri", params.redirectUri);
  url.searchParams.set("state", params.state);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", scopes.join(","));
  return url.toString();
}

export async function exchangeMetaCodeForLongLivedToken(params: {
  code: string;
  redirectUri: string;
}): Promise<{ accessToken: string; expiresAt: string | null }> {
  const appId = process.env.META_APP_ID;
  const appSecret = process.env.META_APP_SECRET;
  if (!appId || !appSecret) {
    throw new Error("META_APP_ID atau META_APP_SECRET belum dikonfigurasi");
  }

  const tokenUrl = new URL(`${META_GRAPH_BASE}/oauth/access_token`);
  tokenUrl.searchParams.set("client_id", appId);
  tokenUrl.searchParams.set("client_secret", appSecret);
  tokenUrl.searchParams.set("redirect_uri", params.redirectUri);
  tokenUrl.searchParams.set("code", params.code);

  const shortRes = await fetch(tokenUrl.toString(), {
    signal: AbortSignal.timeout(12000),
    cache: "no-store",
  });
  const shortData = (await shortRes.json().catch(() => ({}))) as {
    access_token?: string;
    expires_in?: number;
  } & MetaGraphErrorPayload;

  if (!shortRes.ok || !shortData.access_token) {
    throw new Error(shortData.error?.message || "Gagal menukar kode OAuth Meta");
  }

  const longUrl = new URL(`${META_GRAPH_BASE}/oauth/access_token`);
  longUrl.searchParams.set("grant_type", "fb_exchange_token");
  longUrl.searchParams.set("client_id", appId);
  longUrl.searchParams.set("client_secret", appSecret);
  longUrl.searchParams.set("fb_exchange_token", shortData.access_token);

  const longRes = await fetch(longUrl.toString(), {
    signal: AbortSignal.timeout(12000),
    cache: "no-store",
  });
  const longData = (await longRes.json().catch(() => ({}))) as {
    access_token?: string;
    expires_in?: number;
  } & MetaGraphErrorPayload;

  const finalToken = longData.access_token || shortData.access_token;
  const expiresIn = longData.expires_in ?? shortData.expires_in;
  const expiresAt =
    typeof expiresIn === "number" && expiresIn > 0
      ? new Date(Date.now() + expiresIn * 1000).toISOString()
      : null;

  return { accessToken: finalToken, expiresAt };
}

export async function discoverMetaConnectedAssets(
  userAccessToken: string
): Promise<DiscoveredMetaAsset[]> {
  const discovered: DiscoveredMetaAsset[] = [];

  const pagesRes = await metaFetchJson<{
    data?: Array<{
      id: string;
      name: string;
      access_token?: string;
      instagram_business_account?: {
        id: string;
        username?: string;
        name?: string;
      };
    }>;
  }>(
    "/me/accounts?fields=id,name,access_token,instagram_business_account{id,username,name}&limit=25",
    userAccessToken
  );

  if (pagesRes.ok && Array.isArray(pagesRes.data.data)) {
    for (const page of pagesRes.data.data) {
      const pageToken = page.access_token || userAccessToken;
      discovered.push({
        platform: "facebook",
        account_id: page.id,
        account_name: page.name,
        access_token: pageToken,
        page_id: page.id,
      });

      if (page.instagram_business_account?.id) {
        const ig = page.instagram_business_account;
        discovered.push({
          platform: "instagram",
          account_id: ig.id,
          account_name: ig.username ? `@${ig.username}` : ig.name || `${page.name} (IG)`,
          access_token: pageToken,
          page_id: page.id,
          ig_business_account_id: ig.id,
        });
      }
    }
  }

  const bizRes = await metaFetchJson<{
    data?: Array<{
      id: string;
      name: string;
      owned_whatsapp_business_accounts?: {
        data?: Array<{ id: string; name?: string }>;
      };
    }>;
  }>(
    "/me/businesses?fields=id,name,owned_whatsapp_business_accounts{id,name}&limit=10",
    userAccessToken
  );

  if (bizRes.ok && Array.isArray(bizRes.data.data)) {
    for (const biz of bizRes.data.data) {
      const wabas = biz.owned_whatsapp_business_accounts?.data ?? [];
      for (const waba of wabas) {
        const phonesRes = await metaFetchJson<{
          data?: Array<{
            id: string;
            display_phone_number?: string;
            verified_name?: string;
          }>;
        }>(`/${waba.id}/phone_numbers?fields=id,display_phone_number,verified_name`, userAccessToken);

        for (const phone of phonesRes.data.data ?? []) {
          discovered.push({
            platform: "whatsapp",
            account_id: phone.id,
            account_name:
              phone.verified_name ||
              phone.display_phone_number ||
              waba.name ||
              "WhatsApp Business",
            access_token: userAccessToken,
            waba_id: waba.id,
            phone_number_id: phone.id,
          });
        }
      }
    }
  }

  return discovered;
}

export async function verifyMetaChannelToken(params: {
  platform: string;
  accountId: string;
  accessToken: string;
  phoneNumberId?: string | null;
  igBusinessAccountId?: string | null;
  pageId?: string | null;
}): Promise<MetaTokenVerificationResult> {
  try {
    if (params.platform === "whatsapp") {
      const phoneId = params.phoneNumberId || params.accountId;
      const res = await metaFetchJson<{
        id?: string;
        display_phone_number?: string;
        verified_name?: string;
      }>(`/${encodeURIComponent(phoneId)}?fields=id,display_phone_number,verified_name`, params.accessToken);

      if (!res.ok) {
        return {
          valid: false,
          error: res.data.error?.message || `HTTP ${res.status} dari WhatsApp Cloud API`,
        };
      }
      return {
        valid: true,
        id: res.data.id,
        name: res.data.verified_name || res.data.display_phone_number,
      };
    }

    if (params.platform === "instagram") {
      const igId = params.igBusinessAccountId || params.accountId;
      const res = await metaFetchJson<{
        id?: string;
        username?: string;
        name?: string;
      }>(`/${encodeURIComponent(igId)}?fields=id,username,name`, params.accessToken);

      if (!res.ok) {
        return {
          valid: false,
          error: res.data.error?.message || `HTTP ${res.status} dari Instagram Graph API`,
        };
      }
      return {
        valid: true,
        id: res.data.id,
        name: res.data.username ? `@${res.data.username}` : res.data.name,
      };
    }

    const targetId = params.pageId || params.accountId || "me";
    const res = await metaFetchJson<{ id?: string; name?: string }>(
      `/${encodeURIComponent(targetId)}?fields=id,name`,
      params.accessToken
    );

    if (!res.ok) {
      return {
        valid: false,
        error: res.data.error?.message || `HTTP ${res.status} dari Meta Graph API`,
      };
    }

    return {
      valid: true,
      id: res.data.id,
      name: res.data.name,
    };
  } catch (err) {
    return {
      valid: false,
      error: sanitizeMetaError(err),
    };
  }
}

export async function publishFacebookPagePost(params: {
  pageId: string;
  accessToken: string;
  message: string;
  mediaUrl?: string;
  isVideo?: boolean;
}): Promise<MetaPublishResult> {
  try {
    if (params.mediaUrl && params.isVideo) {
      const res = await metaFetchJson<{ id?: string }>(
        `/${encodeURIComponent(params.pageId)}/videos`,
        params.accessToken,
        {
          method: "POST",
          body: JSON.stringify({
            file_url: params.mediaUrl,
            description: params.message,
          }),
        }
      );
      if (!res.ok || !res.data.id) {
        return {
          success: false,
          error: res.data.error?.message || "Gagal mem-publish video ke Facebook Page",
        };
      }
      return {
        success: true,
        externalPostId: res.data.id,
        publishedUrl: `https://www.facebook.com/${res.data.id}`,
        raw: res.data as Record<string, unknown>,
      };
    }

    if (params.mediaUrl) {
      const res = await metaFetchJson<{ id?: string; post_id?: string }>(
        `/${encodeURIComponent(params.pageId)}/photos`,
        params.accessToken,
        {
          method: "POST",
          body: JSON.stringify({
            url: params.mediaUrl,
            caption: params.message,
          }),
        }
      );
      if (!res.ok || (!res.data.post_id && !res.data.id)) {
        return {
          success: false,
          error: res.data.error?.message || "Gagal mem-publish foto ke Facebook Page",
        };
      }
      const postId = res.data.post_id || res.data.id!;
      return {
        success: true,
        externalPostId: postId,
        publishedUrl: `https://www.facebook.com/${postId}`,
        raw: res.data as Record<string, unknown>,
      };
    }

    const res = await metaFetchJson<{ id?: string }>(
      `/${encodeURIComponent(params.pageId)}/feed`,
      params.accessToken,
      {
        method: "POST",
        body: JSON.stringify({ message: params.message }),
      }
    );

    if (!res.ok || !res.data.id) {
      return {
        success: false,
        error: res.data.error?.message || "Gagal mem-publish status ke Facebook Page",
      };
    }

    return {
      success: true,
      externalPostId: res.data.id,
      publishedUrl: `https://www.facebook.com/${res.data.id}`,
      raw: res.data as Record<string, unknown>,
    };
  } catch (err) {
    return { success: false, error: sanitizeMetaError(err) };
  }
}

export async function publishInstagramMedia(params: {
  igAccountId: string;
  accessToken: string;
  caption: string;
  mediaUrl?: string;
  isVideo?: boolean;
}): Promise<MetaPublishResult> {
  if (!params.mediaUrl) {
    return {
      success: false,
      error: "Instagram Content Publishing API mewajibkan URL gambar atau video publik (HTTPS)",
    };
  }

  try {
    const containerBody: Record<string, unknown> = params.isVideo
      ? {
          media_type: "REELS",
          video_url: params.mediaUrl,
          caption: params.caption,
        }
      : {
          image_url: params.mediaUrl,
          caption: params.caption,
        };

    const createRes = await metaFetchJson<{ id?: string }>(
      `/${encodeURIComponent(params.igAccountId)}/media`,
      params.accessToken,
      {
        method: "POST",
        body: JSON.stringify(containerBody),
      }
    );

    if (!createRes.ok || !createRes.data.id) {
      return {
        success: false,
        error: createRes.data.error?.message || "Gagal membuat Instagram media container",
      };
    }

    const creationId = createRes.data.id;

    // Video/Reels containers require asynchronous transcoding before media_publish succeeds.
    if (params.isVideo) {
      for (let attempt = 0; attempt < 6; attempt++) {
        await new Promise((resolve) => setTimeout(resolve, 2500));
        const statusRes = await metaFetchJson<{ status_code?: string }>(
          `/${encodeURIComponent(creationId)}?fields=status_code`,
          params.accessToken
        );
        if (statusRes.data.status_code === "FINISHED") break;
        if (statusRes.data.status_code === "ERROR") {
          return {
            success: false,
            error: "Instagram menolak proses transcoding video container",
          };
        }
      }
    }

    const publishRes = await metaFetchJson<{ id?: string }>(
      `/${encodeURIComponent(params.igAccountId)}/media_publish`,
      params.accessToken,
      {
        method: "POST",
        body: JSON.stringify({ creation_id: creationId }),
      }
    );

    if (!publishRes.ok || !publishRes.data.id) {
      return {
        success: false,
        error: publishRes.data.error?.message || "Gagal mem-publish media ke Instagram",
      };
    }

    const permRes = await metaFetchJson<{ permalink?: string }>(
      `/${encodeURIComponent(publishRes.data.id)}?fields=permalink`,
      params.accessToken
    );

    return {
      success: true,
      externalPostId: publishRes.data.id,
      publishedUrl: permRes.data.permalink || `https://www.instagram.com/`,
      raw: publishRes.data as Record<string, unknown>,
    };
  } catch (err) {
    return { success: false, error: sanitizeMetaError(err) };
  }
}

export async function fetchWhatsAppTemplates(params: {
  wabaId: string;
  accessToken: string;
}): Promise<{
  success: boolean;
  templates: MetaWhatsAppTemplateSummary[];
  error?: string;
}> {
  try {
    const res = await metaFetchJson<{
      data?: Array<{
        id: string;
        name: string;
        language: string;
        category?: string;
        status?: string;
        components?: unknown[];
      }>;
    }>(
      `/${encodeURIComponent(params.wabaId)}/message_templates?fields=id,name,language,category,status,components&limit=100`,
      params.accessToken
    );

    if (!res.ok) {
      return {
        success: false,
        templates: [],
        error: res.data.error?.message || "Gagal menarik daftar template dari Meta WABA",
      };
    }

    const allowedCategories = new Set(["MARKETING", "UTILITY", "AUTHENTICATION"]);
    const allowedStatuses = new Set(["APPROVED", "PENDING", "REJECTED", "PAUSED", "DISABLED"]);

    const templates: MetaWhatsAppTemplateSummary[] = (res.data.data ?? []).map((item) => {
      const cat = (item.category || "MARKETING").toUpperCase();
      const st = (item.status || "PENDING").toUpperCase();
      return {
        meta_template_id: item.id,
        name: item.name,
        language: item.language || "id",
        category: (allowedCategories.has(cat) ? cat : "MARKETING") as MetaWhatsAppTemplateSummary["category"],
        status: (allowedStatuses.has(st) ? st : "PENDING") as MetaWhatsAppTemplateSummary["status"],
        components: Array.isArray(item.components) ? item.components : [],
      };
    });

    return { success: true, templates };
  } catch (err) {
    return { success: false, templates: [], error: sanitizeMetaError(err) };
  }
}

export async function sendWhatsAppTemplateMessage(params: {
  phoneNumberId: string;
  accessToken: string;
  recipientPhone: string;
  templateName: string;
  languageCode?: string;
  bodyParameters?: string[];
}): Promise<MetaPublishResult> {
  try {
    const normalizedPhone = params.recipientPhone.replace(/[^\d]/g, "");
    const components =
      params.bodyParameters && params.bodyParameters.length > 0
        ? [
            {
              type: "body",
              parameters: params.bodyParameters.map((text) => ({
                type: "text",
                text: text.slice(0, 1024),
              })),
            },
          ]
        : undefined;

    const res = await metaFetchJson<{
      messages?: Array<{ id: string }>;
    }>(`/${encodeURIComponent(params.phoneNumberId)}/messages`, params.accessToken, {
      method: "POST",
      body: JSON.stringify({
        messaging_product: "whatsapp",
        recipient_type: "individual",
        to: normalizedPhone,
        type: "template",
        template: {
          name: params.templateName,
          language: { code: params.languageCode || "id" },
          ...(components ? { components } : {}),
        },
      }),
    });

    const msgId = res.data.messages?.[0]?.id;
    if (!res.ok || !msgId) {
      return {
        success: false,
        error: res.data.error?.message || "Gagal mengirim pesan template WhatsApp Cloud API",
      };
    }

    return {
      success: true,
      externalPostId: msgId,
      raw: res.data as Record<string, unknown>,
    };
  } catch (err) {
    return { success: false, error: sanitizeMetaError(err) };
  }
}

export async function sendWhatsAppTextMessage(params: {
  phoneNumberId: string;
  accessToken: string;
  recipientPhone: string;
  body: string;
}): Promise<MetaPublishResult> {
  try {
    const normalizedPhone = params.recipientPhone.replace(/[^\d]/g, "");
    const res = await metaFetchJson<{
      messages?: Array<{ id: string }>;
    }>(`/${encodeURIComponent(params.phoneNumberId)}/messages`, params.accessToken, {
      method: "POST",
      body: JSON.stringify({
        messaging_product: "whatsapp",
        recipient_type: "individual",
        to: normalizedPhone,
        type: "text",
        text: { preview_url: false, body: params.body.slice(0, 4096) },
      }),
    });

    const msgId = res.data.messages?.[0]?.id;
    if (!res.ok || !msgId) {
      return {
        success: false,
        error: res.data.error?.message || "Gagal mengirim pesan WhatsApp",
      };
    }

    return {
      success: true,
      externalPostId: msgId,
      raw: res.data as Record<string, unknown>,
    };
  } catch (err) {
    return { success: false, error: sanitizeMetaError(err) };
  }
}

export async function sendInstagramPrivateReplyToComment(params: {
  igOrPageId: string;
  accessToken: string;
  commentId: string;
  message: string;
}): Promise<MetaPublishResult> {
  try {
    const res = await metaFetchJson<{ message_id?: string; recipient_id?: string }>(
      `/${encodeURIComponent(params.igOrPageId)}/messages`,
      params.accessToken,
      {
        method: "POST",
        body: JSON.stringify({
          recipient: { comment_id: params.commentId },
          message: { text: params.message.slice(0, 1000) },
        }),
      }
    );

    if (!res.ok || !res.data.message_id) {
      return {
        success: false,
        error: res.data.error?.message || "Gagal mengirim Comment-to-DM Private Reply",
      };
    }

    return {
      success: true,
      externalPostId: res.data.message_id,
      raw: res.data as Record<string, unknown>,
    };
  } catch (err) {
    return { success: false, error: sanitizeMetaError(err) };
  }
}

export function verifyMetaWebhookSignature(
  rawBody: string,
  signatureHeader: string | null,
  appSecret?: string
): boolean {
  const secret = appSecret || process.env.META_APP_SECRET;
  if (!secret || !signatureHeader || !signatureHeader.startsWith("sha256=")) {
    return false;
  }
  const expectedHex = crypto.createHmac("sha256", secret).update(rawBody, "utf8").digest("hex");
  const expectedHeader = `sha256=${expectedHex}`;
  return timingSafeCompare(signatureHeader, expectedHeader);
}
