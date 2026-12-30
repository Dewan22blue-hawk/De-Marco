"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, ArrowRight, Plus, Share2, Trash2, Workflow } from "lucide-react";
import type { SocialAccount } from "@/lib/social";
import { connectSocialAccountAction, deleteSocialAccountAction } from "./actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CustomSelect } from "@/components/ui/custom-select";
import {
  AlertModal,
  AlertModalAction,
  AlertModalCancel,
  AlertModalContent,
  AlertModalDescription,
  AlertModalFooter,
  AlertModalHeader,
  AlertModalTitle,
} from "@/components/ui/alert-modal";

export function SocialAccountsClient({
  initialAccounts,
}: {
  initialAccounts: SocialAccount[];
}) {
  const router = useRouter();
  const [accounts, setAccounts] = useState(initialAccounts);
  const [isConnecting, setIsConnecting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmTarget, setConfirmTarget] = useState<SocialAccount | null>(null);

  const [platform, setPlatform] = useState("instagram");
  const [accountName, setAccountName] = useState("");
  const [accountId, setAccountId] = useState("");
  const [accessToken, setAccessToken] = useState("");

  const handleConnect = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsConnecting(true);
    setError(null);

    try {
      const formData = new FormData();
      formData.append("platform", platform);
      formData.append("account_name", accountName);
      formData.append("account_id", accountId);
      formData.append("access_token", accessToken);

      await connectSocialAccountAction(formData);

      setAccountName("");
      setAccountId("");
      setAccessToken("");
      router.refresh();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to connect account");
    } finally {
      setIsConnecting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!confirmTarget) return;
    const target = confirmTarget;
    setConfirmTarget(null);
    setAccounts(accounts.filter((a) => a.id !== target.id));
    try {
      await deleteSocialAccountAction(target.id);
      router.refresh();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to delete account");
    }
  };

  return (
    <div className="space-y-8">
      <div className="clay-surface rounded-3xl p-6 border border-primary/30 bg-primary/5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 text-xs font-bold text-primary uppercase tracking-wider">
            <Workflow className="w-4 h-4" />
            Omnichannel &amp; Chatwoot Bridge
          </div>
          <h3 className="text-base font-bold text-on-surface">
            Kelola Otomatisasi WA, Instagram, Facebook &amp; Chatwoot di Automation Hub
          </h3>
          <p className="text-xs text-on-surface-variant">
            Gunakan Automation Hub untuk Meta OAuth, sinkronisasi template WhatsApp WABA, aturan Comment-to-DM, dan balasan AI Chatwoot.
          </p>
        </div>
        <Link
          href="/dashboard/automation"
          className="clay-button-primary px-4 py-2.5 rounded-xl text-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
        >
          <span>Buka Automation Hub</span>
          <ArrowRight className="w-4 h-4" />
        </Link>
      </div>

      <div className="clay-surface rounded-3xl p-6 border border-outline-variant/30">
        <h3 className="text-title-md font-bold mb-4 text-on-surface">
          Connected Accounts
        </h3>
        {accounts.length === 0 ? (
          <div className="text-center py-8">
            <div className="w-12 h-12 rounded-full bg-surface-container flex items-center justify-center mx-auto mb-3 text-on-surface-variant">
              <Share2 size={24} />
            </div>
            <p className="text-on-surface-variant font-medium">
              No social accounts connected yet.
            </p>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {accounts.map((account) => (
              <div
                key={account.id}
                className="flex items-center justify-between p-4 rounded-2xl bg-surface-container-low border border-outline-variant/50"
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary">
                    <Share2 size={20} />
                  </div>
                  <div>
                    <p className="font-bold text-on-surface text-sm capitalize">
                      {account.platform}
                    </p>
                    <p className="text-xs text-on-surface-variant">
                      {account.account_name}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  {account.expires_at &&
                    new Date(account.expires_at) < new Date() && (
                      <span className="text-xs font-semibold px-2 py-0.5 bg-error/10 text-error rounded-full">
                        Expired
                      </span>
                    )}
                  <button
                    type="button"
                    onClick={() => setConfirmTarget(account)}
                    className="p-2 rounded-xl text-error hover:bg-error/10 transition-colors"
                    title="Disconnect"
                  >
                    <Trash2 size={18} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="clay-surface rounded-3xl p-6 border border-outline-variant/30">
        <h3 className="text-title-md font-bold mb-4 text-on-surface">
          Connect New Account (AES-256-GCM Encrypted)
        </h3>
        <form onSubmit={handleConnect} className="space-y-5 max-w-lg">
          {error && (
            <div className="p-3 rounded-xl bg-error/10 text-error text-sm font-medium flex items-center gap-2">
              <AlertCircle size={16} />
              {error}
            </div>
          )}

          <div className="space-y-2">
            <label className="text-sm font-semibold text-on-surface">
              Platform
            </label>
            <CustomSelect
              value={platform}
              onChange={setPlatform}
              options={[
                { value: "instagram", label: "Instagram" },
                { value: "facebook", label: "Facebook" },
                { value: "whatsapp", label: "WhatsApp" },
                { value: "linkedin", label: "LinkedIn" },
                { value: "website", label: "Website / Blog" },
                { value: "other", label: "Other" },
              ]}
            />
          </div>

          <div className="space-y-2">
            <label className="text-sm font-semibold text-on-surface">
              Account Name
            </label>
            <Input
              value={accountName}
              onChange={(e) => setAccountName(e.target.value)}
              placeholder="e.g. Deraly Official"
              required
            />
          </div>

          <div className="space-y-2">
            <label className="text-sm font-semibold text-on-surface">
              Account / Phone Number ID
            </label>
            <Input
              value={accountId}
              onChange={(e) => setAccountId(e.target.value)}
              placeholder="Platform specific ID (FB Page ID / IG ID / WABA Phone ID)"
              required
            />
          </div>

          <div className="space-y-2">
            <label className="text-sm font-semibold text-on-surface">
              Access Token
            </label>
            <Input
              type="password"
              value={accessToken}
              onChange={(e) => setAccessToken(e.target.value)}
              placeholder="System User or OAuth Access Token"
              required
            />
          </div>

          <div className="pt-2">
            <Button
              type="submit"
              isLoading={isConnecting}
              className="w-full flex items-center justify-center gap-2"
            >
              <Plus size={18} />
              Connect Account
            </Button>
          </div>
        </form>
      </div>

      <AlertModal
        open={Boolean(confirmTarget)}
        onOpenChange={(open) => !open && setConfirmTarget(null)}
      >
        <AlertModalContent>
          <AlertModalHeader>
            <AlertModalTitle>Disconnect Social Account?</AlertModalTitle>
            <AlertModalDescription>
              Are you sure you want to remove{" "}
              <strong>{confirmTarget?.account_name}</strong>? Scheduled auto-posts for this channel will pause until reconnected.
            </AlertModalDescription>
          </AlertModalHeader>
          <AlertModalFooter>
            <AlertModalCancel>Cancel</AlertModalCancel>
            <AlertModalAction
              onClick={handleConfirmDelete}
              className="bg-red-600 hover:bg-red-700"
            >
              Disconnect
            </AlertModalAction>
          </AlertModalFooter>
        </AlertModalContent>
      </AlertModal>
    </div>
  );
}
