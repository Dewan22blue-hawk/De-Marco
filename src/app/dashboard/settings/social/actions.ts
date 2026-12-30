"use server";

import { revalidatePath } from "next/cache";
import { SocialService } from "@/lib/social";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUserContext, hasPermission } from "@/lib/auth/authorization";
import { createAuditLog } from "@/lib/audit";
import { connectMetaAccountSchema } from "@/schemas/automation";

export async function connectSocialAccountAction(formData: FormData) {
  const context = await getCurrentUserContext();
  if (!context) throw new Error("Unauthorized");

  const canManage =
    (await hasPermission("organizations.update")) ||
    (await hasPermission("automation.update"));
  if (!canManage) {
    throw new Error("Forbidden: Missing organizations.update permission");
  }

  const parsed = connectMetaAccountSchema.safeParse({
    platform: formData.get("platform"),
    account_name: formData.get("account_name"),
    account_id: formData.get("account_id"),
    access_token: formData.get("access_token"),
  });

  if (!parsed.success) {
    throw new Error(parsed.error.issues.map((i) => i.message).join(", "));
  }

  await SocialService.connectAccount(parsed.data);

  revalidatePath("/dashboard/settings/social");
  revalidatePath("/dashboard/automation");
}

export async function deleteSocialAccountAction(id: string) {
  const context = await getCurrentUserContext();
  if (!context) throw new Error("Unauthorized");

  const canManage =
    (await hasPermission("organizations.update")) ||
    (await hasPermission("automation.update"));
  if (!canManage) {
    throw new Error("Forbidden: Missing organizations.update permission");
  }

  const supabase = await createClient();

  const { error } = await supabase
    .from("social_accounts")
    .delete()
    .eq("id", id)
    .eq("organization_id", context.organization.id);

  if (error) {
    throw new Error("Failed to delete account");
  }

  await createAuditLog({
    organization_id: context.organization.id,
    table_name: "social_accounts",
    record_id: id,
    action: "delete",
  });

  revalidatePath("/dashboard/settings/social");
  revalidatePath("/dashboard/automation");
}
