import crypto from "crypto";
import { NextResponse } from "next/server";
import { decryptSecret, timingSafeCompare } from "@/lib/crypto/vault";
import {
  mapChatwootChannelToPlatform,
  normalizeAndValidateChatwootBaseUrl,
} from "@/lib/social/chatwoot-client";
import {
  getAutomationServiceClient,
  processInboundAutomationEvent,
} from "@/lib/social/automation-engine";
import { chatwootWebhookPayloadSchema } from "@/schemas/automation";

function verifyChatwootSecret(params: {
  rawBody: string;
  expectedSecret: string;
  queryToken: string | null;
  headerSecret: string | null;
  signatureHeader: string | null;
}): boolean {
  if (params.headerSecret && timingSafeCompare(params.headerSecret, params.expectedSecret)) {
    return true;
  }
  if (params.queryToken && timingSafeCompare(params.queryToken, params.expectedSecret)) {
    return true;
  }
  if (params.signatureHeader) {
    const cleanSig = params.signatureHeader.replace(/^sha256=/i, "");
    const expectedHmac = crypto
      .createHmac("sha256", params.expectedSecret)
      .update(params.rawBody, "utf8")
      .digest("hex");
    if (timingSafeCompare(cleanSig, expectedHmac)) {
      return true;
    }
  }
  return false;
}

export async function POST(request: Request) {
  const reqUrl = new URL(request.url);
  const orgIdParam = reqUrl.searchParams.get("org");
  const queryToken = reqUrl.searchParams.get("token");
  const headerSecret = request.headers.get("x-demarco-webhook-secret");
  const signatureHeader =
    request.headers.get("x-chatwoot-signature") ||
    request.headers.get("x-hub-signature-256");

  const rawBody = await request.text();
  let jsonBody: unknown;
  try {
    jsonBody = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }

  const parsed = chatwootWebhookPayloadSchema.safeParse(jsonBody);
  if (!parsed.success) {
    return NextResponse.json({ error: "Unsupported Chatwoot payload" }, { status: 400 });
  }

  const payload = parsed.data;
  const admin = getAutomationServiceClient();

  let integrationQuery = admin
    .from("chatwoot_integrations")
    .select(
      "organization_id, base_url, chatwoot_account_id, api_token_encrypted, webhook_secret_encrypted, ai_auto_reply_enabled, ai_reply_mode, default_brand_id, status"
    )
    .eq("status", "active");

  if (orgIdParam) {
    integrationQuery = integrationQuery.eq("organization_id", orgIdParam);
  } else if (payload.account?.id) {
    integrationQuery = integrationQuery.eq("chatwoot_account_id", payload.account.id);
  } else {
    return NextResponse.json({ error: "Missing organization context" }, { status: 400 });
  }

  const { data: candidates, error: intErr } = await integrationQuery.limit(5);
  if (intErr || !candidates || candidates.length === 0) {
    return NextResponse.json({ error: "Integration not found" }, { status: 404 });
  }

  let verifiedIntegration: (typeof candidates)[number] | null = null;
  for (const candidate of candidates) {
    try {
      const expectedSecret = decryptSecret(candidate.webhook_secret_encrypted);
      if (
        verifyChatwootSecret({
          rawBody,
          expectedSecret,
          queryToken,
          headerSecret,
          signatureHeader,
        })
      ) {
        verifiedIntegration = candidate;
        break;
      }
    } catch {
      continue;
    }
  }

  if (!verifiedIntegration) {
    return NextResponse.json({ error: "Unauthorized webhook signature" }, { status: 401 });
  }

  // Only react to genuine incoming customer messages; ignore agent/bot replies and private notes to prevent echo loops.
  const isMessageCreated = payload.event === "message_created";
  const isIncoming =
    payload.message_type === "incoming" || payload.message_type === 0;
  const senderType = (payload.sender?.type || "").toLowerCase();
  const isAgentOrBot = senderType === "user" || senderType === "agent_bot";

  if (!isMessageCreated || !isIncoming || payload.private || isAgentOrBot) {
    return NextResponse.json({ received: true, skipped: "non_customer_message" });
  }

  const messageText = (payload.content || "").trim();
  const conversationId = payload.conversation?.id;
  if (!messageText || !conversationId) {
    return NextResponse.json({ received: true, skipped: "empty_content" });
  }

  const mapped = mapChatwootChannelToPlatform(
    payload.inbox?.channel_type || payload.conversation?.channel,
    payload.inbox?.name
  );
  const channel: "whatsapp" | "instagram" | "facebook" =
    mapped === "instagram" || mapped === "facebook" ? mapped : "whatsapp";

  const apiToken = decryptSecret(verifiedIntegration.api_token_encrypted);
  const baseUrl = normalizeAndValidateChatwootBaseUrl(verifiedIntegration.base_url);

  const result = await processInboundAutomationEvent({
    organizationId: verifiedIntegration.organization_id,
    provider: "chatwoot",
    channel,
    externalEventId: payload.id ? `cw-msg:${payload.id}` : `cw-conv:${conversationId}:${Date.now()}`,
    triggerContext: "dm",
    messageText,
    senderName: payload.sender?.name || "Pelanggan",
    senderPhone: payload.sender?.phone_number ?? null,
    chatwootConversationId: conversationId,
    chatwootConfig: {
      baseUrl,
      accountId: verifiedIntegration.chatwoot_account_id,
      apiToken,
    },
    aiReplyModeOverride: verifiedIntegration.ai_auto_reply_enabled
      ? (verifiedIntegration.ai_reply_mode as "auto_send" | "draft_note")
      : undefined,
    defaultBrandId: verifiedIntegration.default_brand_id,
  });

  return NextResponse.json({ received: true, result });
}
