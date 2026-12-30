import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getCurrentUserContext, hasPermission } from "@/lib/auth/authorization";
import { timingSafeCompare, verifySignedState } from "@/lib/crypto/vault";
import { SocialService } from "@/lib/social";
import {
  discoverMetaConnectedAssets,
  exchangeMetaCodeForLongLivedToken,
} from "@/lib/social/meta-graph";

interface MetaOAuthState {
  orgId: string;
  userId: string;
  nonce: string;
  exp: number;
}

export async function GET(request: Request) {
  const reqUrl = new URL(request.url);
  const origin = process.env.NEXT_PUBLIC_APP_URL || reqUrl.origin;
  const hubUrl = new URL("/dashboard/automation", origin);

  const errorParam = reqUrl.searchParams.get("error");
  if (errorParam) {
    hubUrl.searchParams.set("oauth_error", "access_denied");
    return NextResponse.redirect(hubUrl);
  }

  const code = reqUrl.searchParams.get("code");
  const stateParam = reqUrl.searchParams.get("state");
  if (!code || !stateParam) {
    hubUrl.searchParams.set("oauth_error", "missing_code");
    return NextResponse.redirect(hubUrl);
  }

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

  const parsedState = verifySignedState<Record<string, unknown>>(stateParam) as MetaOAuthState | null;
  const cookieStore = await cookies();
  const cookieNonce = cookieStore.get("demarco_meta_oauth_nonce")?.value || "";

  if (
    !parsedState ||
    typeof parsedState.nonce !== "string" ||
    !cookieNonce ||
    !timingSafeCompare(parsedState.nonce, cookieNonce) ||
    parsedState.orgId !== context.organization.id ||
    parsedState.userId !== context.user.id ||
    typeof parsedState.exp !== "number" ||
    Date.now() > parsedState.exp
  ) {
    hubUrl.searchParams.set("oauth_error", "invalid_state");
    const invalidRes = NextResponse.redirect(hubUrl);
    invalidRes.cookies.delete("demarco_meta_oauth_nonce");
    return invalidRes;
  }

  try {
    const redirectUri = `${origin.replace(/\/+$/, "")}/api/oauth/meta/callback`;
    const { accessToken, expiresAt } = await exchangeMetaCodeForLongLivedToken({
      code,
      redirectUri,
    });

    const assets = await discoverMetaConnectedAssets(accessToken);
    let savedCount = 0;

    for (const asset of assets) {
      await SocialService.connectAccount({
        platform: asset.platform,
        account_id: asset.account_id,
        account_name: asset.account_name,
        access_token: asset.access_token,
        expires_at: expiresAt,
        provider_type: "meta_direct",
        page_id: asset.page_id,
        ig_business_account_id: asset.ig_business_account_id,
        waba_id: asset.waba_id,
        phone_number_id: asset.phone_number_id,
      });
      savedCount += 1;
    }

    hubUrl.searchParams.set("oauth_connected", String(savedCount));
  } catch (err) {
    console.error("Meta OAuth callback error:", err);
    hubUrl.searchParams.set("oauth_error", "exchange_failed");
  }

  const res = NextResponse.redirect(hubUrl);
  res.cookies.delete("demarco_meta_oauth_nonce");
  return res;
}
