import crypto from "crypto";
import { NextResponse } from "next/server";
import { getCurrentUserContext, hasPermission } from "@/lib/auth/authorization";
import { createSignedState } from "@/lib/crypto/vault";
import {
  buildMetaOAuthAuthorizeUrl,
  isMetaOAuthConfigured,
} from "@/lib/social/meta-graph";

export async function GET(request: Request) {
  const origin = process.env.NEXT_PUBLIC_APP_URL || new URL(request.url).origin;
  const hubUrl = new URL("/dashboard/automation", origin);

  const context = await getCurrentUserContext();
  if (!context) {
    return NextResponse.redirect(new URL("/login", origin));
  }

  const canManage =
    (await hasPermission("organizations.update")) ||
    (await hasPermission("automation.update"));

  if (!canManage) {
    hubUrl.searchParams.set("oauth_error", "forbidden");
    return NextResponse.redirect(hubUrl);
  }

  if (!isMetaOAuthConfigured()) {
    hubUrl.searchParams.set("oauth_error", "meta_app_not_configured");
    return NextResponse.redirect(hubUrl);
  }

  const nonce = crypto.randomBytes(16).toString("hex");
  const state = createSignedState({
    orgId: context.organization.id,
    userId: context.user.id,
    nonce,
    exp: Date.now() + 10 * 60 * 1000,
  });

  const redirectUri = `${origin.replace(/\/+$/, "")}/api/oauth/meta/callback`;
  const authorizeUrl = buildMetaOAuthAuthorizeUrl({ redirectUri, state });

  const response = NextResponse.redirect(authorizeUrl);
  response.cookies.set("demarco_meta_oauth_nonce", nonce, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: 600,
    path: "/",
  });
  return response;
}
