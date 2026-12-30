import { createClient as createSupabaseAdmin } from "@supabase/supabase-js";
import { decryptSecret } from "@/lib/crypto/vault";

export interface ChatwootConfig {
  baseUrl: string;
  accountId: number;
  apiToken: string;
}

export interface ChatwootInboxSummary {
  id: number;
  name: string;
  channel_type: string;
  mapped_platform: "whatsapp" | "instagram" | "facebook" | "website" | "other";
  phone_number?: string | null;
}

export interface ChatwootConversationSummary {
  id: number;
  inbox_id: number;
  status: "open" | "resolved" | "pending" | "snoozed" | string;
  channel: string;
  mapped_platform: "whatsapp" | "instagram" | "facebook" | "website" | "other";
  labels: string[];
  unread_count: number;
  last_activity_at: number;
  contact: {
    id?: number;
    name: string;
    phone_number?: string | null;
    email?: string | null;
    thumbnail?: string | null;
  };
  last_message?: {
    id: number;
    content: string;
    message_type: number;
    private: boolean;
    created_at: number;
  } | null;
}

export interface ChatwootMessageItem {
  id: number;
  content: string;
  message_type: number;
  private: boolean;
  created_at: number;
  sender_name: string;
}

const BLOCKED_HOSTS = new Set([
  "169.254.169.254",
  "100.100.100.200",
  "metadata.google.internal",
  "metadata",
  "0.0.0.0",
]);

export function normalizeAndValidateChatwootBaseUrl(rawUrl: string): string {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error("URL Chatwoot tidak valid");
  }

  const allowHttpDev = process.env.NODE_ENV === "development";
  if (parsed.protocol !== "https:" && !(allowHttpDev && parsed.protocol === "http:")) {
    throw new Error("URL Chatwoot wajib menggunakan HTTPS di environment produksi");
  }

  const hostLower = parsed.hostname.toLowerCase();
  if (BLOCKED_HOSTS.has(hostLower) || hostLower.startsWith("169.254.")) {
    throw new Error("Host Chatwoot tidak diizinkan oleh kebijakan keamanan SSRF");
  }

  if (
    !allowHttpDev &&
    (hostLower === "localhost" ||
      hostLower === "127.0.0.1" ||
      hostLower === "::1" ||
      hostLower.startsWith("10.") ||
      hostLower.startsWith("192.168."))
  ) {
    throw new Error("Host jaringan privat tidak diizinkan di mode produksi");
  }

  return `${parsed.origin}${parsed.pathname}`.replace(/\/+$/, "");
}

export function mapChatwootChannelToPlatform(
  channelType?: string | null,
  inboxName?: string | null
): "whatsapp" | "instagram" | "facebook" | "website" | "other" {
  const c = (channelType || "").toLowerCase();
  const n = (inboxName || "").toLowerCase();
  if (c.includes("whatsapp") || n.includes("whatsapp") || n.includes("wa ")) return "whatsapp";
  if (c.includes("instagram") || n.includes("instagram") || n.includes("ig ")) return "instagram";
  if (c.includes("facebook") || c.includes("messenger") || n.includes("facebook")) return "facebook";
  if (c.includes("webwidget") || c.includes("api")) return "website";
  return "other";
}

function getServiceRoleClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    throw new Error("Konfigurasi Supabase Service Role belum lengkap di server");
  }
  return createSupabaseAdmin(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

// Column-level SELECT on api_token_encrypted is revoked from authenticated users,
// so server-side Chatwoot operations resolve credentials via service_role AFTER caller verifies org membership.
export async function getOrgChatwootConfig(
  organizationId: string
): Promise<(ChatwootConfig & { webhookSecret: string; status: string }) | null> {
  const admin = getServiceRoleClient();
  const { data, error } = await admin
    .from("chatwoot_integrations")
    .select(
      "base_url, chatwoot_account_id, api_token_encrypted, webhook_secret_encrypted, status"
    )
    .eq("organization_id", organizationId)
    .maybeSingle();

  if (error || !data) {
    return null;
  }

  const baseUrl = normalizeAndValidateChatwootBaseUrl(data.base_url);
  const apiToken = decryptSecret(data.api_token_encrypted);
  const webhookSecret = decryptSecret(data.webhook_secret_encrypted);

  return {
    baseUrl,
    accountId: data.chatwoot_account_id,
    apiToken,
    webhookSecret,
    status: data.status,
  };
}

async function chatwootFetch<T>(
  config: ChatwootConfig,
  accountRelativePath: string,
  init?: RequestInit
): Promise<{ ok: boolean; status: number; data: T }> {
  const cleanBase = normalizeAndValidateChatwootBaseUrl(config.baseUrl);
  const rel = accountRelativePath.startsWith("/")
    ? accountRelativePath
    : `/${accountRelativePath}`;
  const url = `${cleanBase}/api/v1/accounts/${config.accountId}${rel}`;

  const headers = new Headers(init?.headers);
  headers.set("api_access_token", config.apiToken);
  if (init?.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const res = await fetch(url, {
    ...init,
    headers,
    signal: AbortSignal.timeout(12000),
    cache: "no-store",
  });

  const data = (await res.json().catch(() => ({}))) as T;
  return { ok: res.ok, status: res.status, data };
}

export async function verifyAndDiscoverChatwootInboxes(config: ChatwootConfig): Promise<{
  ok: boolean;
  inboxes: ChatwootInboxSummary[];
  error?: string;
}> {
  try {
    const res = await chatwootFetch<{
      payload?: Array<{
        id: number;
        name: string;
        channel_type?: string;
        phone_number?: string | null;
      }>;
      error?: string;
      message?: string;
    }>(config, "/inboxes");

    if (!res.ok) {
      return {
        ok: false,
        inboxes: [],
        error:
          res.data?.error ||
          res.data?.message ||
          `Chatwoot merespons HTTP ${res.status}. Periksa Account ID & API Access Token.`,
      };
    }

    const rawList = Array.isArray(res.data?.payload) ? res.data.payload : [];
    const inboxes: ChatwootInboxSummary[] = rawList.map((item) => ({
      id: item.id,
      name: item.name,
      channel_type: item.channel_type || "Channel::Api",
      mapped_platform: mapChatwootChannelToPlatform(item.channel_type, item.name),
      phone_number: item.phone_number ?? null,
    }));

    return { ok: true, inboxes };
  } catch (err) {
    return {
      ok: false,
      inboxes: [],
      error: err instanceof Error ? err.message : "Gagal menghubungi server Chatwoot",
    };
  }
}

export async function listChatwootConversations(
  config: ChatwootConfig,
  opts?: {
    status?: "open" | "pending" | "resolved" | "all";
    inboxId?: number;
    page?: number;
  }
): Promise<{
  ok: boolean;
  conversations: ChatwootConversationSummary[];
  error?: string;
}> {
  try {
    const params = new URLSearchParams();
    params.set("assignee_type", "all");
    params.set("status", opts?.status || "open");
    params.set("page", String(opts?.page || 1));
    if (opts?.inboxId) {
      params.set("inbox_id", String(opts.inboxId));
    }

    const res = await chatwootFetch<{
      data?: {
        payload?: Array<Record<string, unknown>>;
      };
      payload?: Array<Record<string, unknown>>;
      error?: string;
    }>(config, `/conversations?${params.toString()}`);

    if (!res.ok) {
      return {
        ok: false,
        conversations: [],
        error: res.data?.error || `Gagal mengambil percakapan Chatwoot (HTTP ${res.status})`,
      };
    }

    const rawItems =
      (Array.isArray(res.data?.data?.payload)
        ? res.data.data?.payload
        : Array.isArray(res.data?.payload)
          ? res.data.payload
          : []) ?? [];

    const conversations: ChatwootConversationSummary[] = rawItems.map((raw) => {
      const meta = (raw.meta as Record<string, unknown> | undefined) ?? {};
      const sender = (meta.sender as Record<string, unknown> | undefined) ?? {};
      const channelStr = String(meta.channel || raw.channel || "");
      const messagesArr = Array.isArray(raw.messages)
        ? (raw.messages as Array<Record<string, unknown>>)
        : [];
      const lastMsg = messagesArr.length > 0 ? messagesArr[messagesArr.length - 1] : null;

      return {
        id: Number(raw.id),
        inbox_id: Number(raw.inbox_id || 0),
        status: String(raw.status || "open"),
        channel: channelStr,
        mapped_platform: mapChatwootChannelToPlatform(channelStr),
        labels: Array.isArray(raw.labels) ? (raw.labels as string[]) : [],
        unread_count: Number(raw.unread_count || 0),
        last_activity_at: Number(raw.last_activity_at || raw.timestamp || 0),
        contact: {
          id: sender.id ? Number(sender.id) : undefined,
          name: String(sender.name || "Pelanggan"),
          phone_number: sender.phone_number ? String(sender.phone_number) : null,
          email: sender.email ? String(sender.email) : null,
          thumbnail: sender.thumbnail ? String(sender.thumbnail) : null,
        },
        last_message: lastMsg
          ? {
              id: Number(lastMsg.id || 0),
              content: String(lastMsg.content || ""),
              message_type: Number(lastMsg.message_type ?? 0),
              private: Boolean(lastMsg.private),
              created_at: Number(lastMsg.created_at || 0),
            }
          : null,
      };
    });

    return { ok: true, conversations };
  } catch (err) {
    return {
      ok: false,
      conversations: [],
      error: err instanceof Error ? err.message : "Gagal memuat daftar percakapan Chatwoot",
    };
  }
}

export async function listChatwootMessages(
  config: ChatwootConfig,
  conversationId: number
): Promise<{
  ok: boolean;
  messages: ChatwootMessageItem[];
  error?: string;
}> {
  try {
    const res = await chatwootFetch<{
      payload?: Array<Record<string, unknown>>;
      error?: string;
    }>(config, `/conversations/${conversationId}/messages`);

    if (!res.ok) {
      return {
        ok: false,
        messages: [],
        error: res.data?.error || `HTTP ${res.status}`,
      };
    }

    const rawList = Array.isArray(res.data?.payload) ? res.data.payload : [];
    const messages: ChatwootMessageItem[] = rawList
      .filter((m) => Number(m.message_type ?? 0) !== 2)
      .slice(-30)
      .map((m) => {
        const sender = (m.sender as Record<string, unknown> | undefined) ?? {};
        return {
          id: Number(m.id || 0),
          content: String(m.content || ""),
          message_type: Number(m.message_type ?? 0),
          private: Boolean(m.private),
          created_at: Number(m.created_at || 0),
          sender_name: String(
            sender.name || (Number(m.message_type ?? 0) === 0 ? "Pelanggan" : "Tim")
          ),
        };
      });

    return { ok: true, messages };
  } catch (err) {
    return {
      ok: false,
      messages: [],
      error: err instanceof Error ? err.message : "Gagal memuat pesan percakapan",
    };
  }
}

export async function sendChatwootConversationMessage(
  config: ChatwootConfig,
  conversationId: number,
  params: {
    content: string;
    privateNote?: boolean;
  }
): Promise<{ ok: boolean; messageId?: number; error?: string }> {
  try {
    const res = await chatwootFetch<{ id?: number; error?: string }>(
      config,
      `/conversations/${conversationId}/messages`,
      {
        method: "POST",
        body: JSON.stringify({
          content: params.content,
          message_type: "outgoing",
          private: Boolean(params.privateNote),
        }),
      }
    );

    if (!res.ok) {
      return {
        ok: false,
        error: res.data?.error || `Gagal mengirim pesan ke Chatwoot (HTTP ${res.status})`,
      };
    }

    return { ok: true, messageId: res.data?.id };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Gagal mengirim balasan Chatwoot",
    };
  }
}

// Chatwoot's /labels endpoint replaces the full label set rather than appending,
// so we fetch existing labels first before merging the new label.
export async function appendChatwootConversationLabel(
  config: ChatwootConfig,
  conversationId: number,
  newLabel: string
): Promise<{ ok: boolean; labels?: string[]; error?: string }> {
  const cleanLabel = newLabel.trim().toLowerCase().replace(/\s+/g, "-");
  if (!cleanLabel) return { ok: false, error: "Nama label kosong" };

  const currentRes = await chatwootFetch<{ payload?: string[]; labels?: string[] }>(
    config,
    `/conversations/${conversationId}/labels`
  );
  if (!currentRes.ok) {
    return { ok: false, error: "Gagal membaca label eksisting sebelum menambahkan label baru" };
  }

  const existing = Array.isArray(currentRes.data?.payload)
    ? currentRes.data.payload
    : Array.isArray(currentRes.data?.labels)
      ? currentRes.data.labels
      : [];

  const merged = Array.from(new Set([...existing, cleanLabel]));
  const postRes = await chatwootFetch<{ payload?: string[] }>(
    config,
    `/conversations/${conversationId}/labels`,
    {
      method: "POST",
      body: JSON.stringify({ labels: merged }),
    }
  );

  if (!postRes.ok) {
    return { ok: false, error: `Gagal memperbarui label percakapan (HTTP ${postRes.status})` };
  }

  return { ok: true, labels: merged };
}

export async function toggleChatwootConversationStatus(
  config: ChatwootConfig,
  conversationId: number,
  status: "open" | "pending" | "resolved"
): Promise<{ ok: boolean; error?: string }> {
  const res = await chatwootFetch<{ error?: string }>(
    config,
    `/conversations/${conversationId}/toggle_status`,
    {
      method: "POST",
      body: JSON.stringify({ status }),
    }
  );

  if (!res.ok) {
    return { ok: false, error: res.data?.error || `HTTP ${res.status}` };
  }
  return { ok: true };
}
