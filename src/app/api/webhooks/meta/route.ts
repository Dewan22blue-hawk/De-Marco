import { NextResponse } from "next/server";
import { timingSafeCompare } from "@/lib/crypto/vault";
import {
  getAutomationServiceClient,
  processInboundAutomationEvent,
} from "@/lib/social/automation-engine";
import { verifyMetaWebhookSignature } from "@/lib/social/meta-graph";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const mode = url.searchParams.get("hub.mode");
  const token = url.searchParams.get("hub.verify_token") || "";
  const challenge = url.searchParams.get("hub.challenge") || "";
  const expectedToken = process.env.META_WEBHOOK_VERIFY_TOKEN || "";

  if (mode === "subscribe" && expectedToken && timingSafeCompare(token, expectedToken)) {
    return new Response(challenge, {
      status: 200,
      headers: { "Content-Type": "text/plain" },
    });
  }

  return NextResponse.json({ error: "Forbidden" }, { status: 403 });
}

export async function POST(request: Request) {
  const rawBody = await request.text();
  const signature = request.headers.get("x-hub-signature-256");

  if (!verifyMetaWebhookSignature(rawBody, signature)) {
    return NextResponse.json({ error: "Invalid webhook signature" }, { status: 401 });
  }

  let payload: Record<string, unknown>;
  try {
    payload = JSON.parse(rawBody) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Malformed JSON" }, { status: 400 });
  }

  const objectType = String(payload.object || "");
  const entries = Array.isArray(payload.entry)
    ? (payload.entry as Array<Record<string, unknown>>)
    : [];

  const admin = getAutomationServiceClient();
  let processed = 0;

  for (const entry of entries) {
    if (objectType === "whatsapp_business_account") {
      const changes = Array.isArray(entry.changes)
        ? (entry.changes as Array<Record<string, unknown>>)
        : [];

      for (const change of changes) {
        const val = (change.value as Record<string, unknown>) ?? {};
        const metadata = (val.metadata as Record<string, unknown>) ?? {};
        const phoneNumberId = String(metadata.phone_number_id || "");
        if (!phoneNumberId) continue;

        const { data: acc } = await admin
          .from("social_accounts")
          .select("organization_id")
          .eq("platform", "whatsapp")
          .or(`phone_number_id.eq.${phoneNumberId},account_id.eq.${phoneNumberId}`)
          .eq("status", "active")
          .limit(1)
          .maybeSingle();

        if (!acc?.organization_id) continue;

        const contacts = Array.isArray(val.contacts)
          ? (val.contacts as Array<Record<string, unknown>>)
          : [];
        const contactProfile = (contacts[0]?.profile as Record<string, unknown>) ?? {};
        const senderName = String(contactProfile.name || "Pelanggan WhatsApp");

        const messages = Array.isArray(val.messages)
          ? (val.messages as Array<Record<string, unknown>>)
          : [];

        for (const msg of messages) {
          const msgId = String(msg.id || "");
          const fromPhone = String(msg.from || "");
          const textObj = (msg.text as Record<string, unknown>) ?? {};
          const bodyText = String(textObj.body || "").trim();
          if (!bodyText) continue;

          await processInboundAutomationEvent({
            organizationId: acc.organization_id,
            provider: "whatsapp_cloud",
            channel: "whatsapp",
            externalEventId: msgId,
            triggerContext: "dm",
            messageText: bodyText,
            senderName,
            senderPhone: fromPhone,
          });
          processed += 1;
        }
      }
    } else if (objectType === "instagram" || objectType === "page") {
      const channel = objectType === "instagram" ? "instagram" : "facebook";
      const targetId = String(entry.id || "");
      if (!targetId) continue;

      const lookupFilter =
        channel === "instagram"
          ? `ig_business_account_id.eq.${targetId},account_id.eq.${targetId}`
          : `page_id.eq.${targetId},account_id.eq.${targetId}`;

      const { data: acc } = await admin
        .from("social_accounts")
        .select("organization_id")
        .eq("platform", channel)
        .or(lookupFilter)
        .eq("status", "active")
        .limit(1)
        .maybeSingle();

      if (!acc?.organization_id) continue;

      const changes = Array.isArray(entry.changes)
        ? (entry.changes as Array<Record<string, unknown>>)
        : [];

      for (const change of changes) {
        const field = String(change.field || "");
        const val = (change.value as Record<string, unknown>) ?? {};

        if (field === "comments" || (field === "feed" && val.item === "comment")) {
          const commentId = String(val.id || val.comment_id || "");
          const commentText = String(val.text || val.message || "").trim();
          const fromObj = (val.from as Record<string, unknown>) ?? {};
          const authorId = String(fromObj.id || "");

          // Prevent replying to the page/account's own comments.
          if (!commentId || !commentText || authorId === targetId) continue;

          await processInboundAutomationEvent({
            organizationId: acc.organization_id,
            provider: "meta_graph",
            channel,
            externalEventId: `comment:${commentId}`,
            triggerContext: "comment",
            messageText: commentText,
            senderName: String(fromObj.username || fromObj.name || "Komentator"),
            commentId,
          });
          processed += 1;
        }
      }
    }
  }

  return NextResponse.json({ received: true, processed });
}
