"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Bot,
  Edit3,
  MessageCircle,
  Plus,
  Power,
  Sparkles,
  Trash2,
  Zap,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { CustomSelect } from "@/components/ui/custom-select";
import { Input } from "@/components/ui/input";
import { TagsInput } from "@/components/ui/tags-input";
import { Textarea } from "@/components/ui/textarea";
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
import {
  deleteAutomationRuleAction,
  toggleAutomationRuleAction,
  upsertAutomationRuleAction,
} from "./actions";
import type {
  AutomationRuleView,
  BrandOptionItem,
  WhatsAppTemplateView,
} from "./types";

interface RulesPanelProps {
  canManageRules: boolean;
  rules: AutomationRuleView[];
  brands: BrandOptionItem[];
  whatsappTemplates: WhatsAppTemplateView[];
  onNotice: (title: string, description: string, isError?: boolean) => void;
}

const RULE_BLUEPRINTS = [
  {
    title: "IG Comment-to-DM Keyword PROMO",
    channel: "instagram" as const,
    trigger_type: "comment_to_dm" as const,
    keywords: ["promo", "harga", "info", "mau"],
    match_mode: "contains" as const,
    action_type: "send_reply" as const,
    reply_template:
      "Halo Kak! Terima kasih sudah komentar di postingan kami. Berikut info promo & katalog resmi kami. Ada produk yang sedang Kakak cari?",
    ai_custom_instruction: "",
    priority: 10,
  },
  {
    title: "WA Inbound AI Brand Concierge",
    channel: "whatsapp" as const,
    trigger_type: "inbound_ai_reply" as const,
    keywords: [],
    match_mode: "contains" as const,
    action_type: "ai_brand_reply" as const,
    reply_template: "",
    ai_custom_instruction:
      "Jawab pertanyaan umum seputar layanan brand dengan ramah, dan tanyakan kebutuhan utama pelanggan.",
    priority: 50,
  },
  {
    title: "FB Messenger Eskalasi Tim Sales",
    channel: "facebook" as const,
    trigger_type: "keyword_dm" as const,
    keywords: ["kerjasama", "quotation", "enterprise", "invoice"],
    match_mode: "contains" as const,
    action_type: "handoff_human" as const,
    reply_template: "",
    ai_custom_instruction: "",
    priority: 5,
  },
];

export function RulesPanel({
  canManageRules,
  rules,
  brands,
  whatsappTemplates,
  onNotice,
}: RulesPanelProps) {
  const router = useRouter();

  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [brandId, setBrandId] = useState(
    brands.find((b) => b.is_default)?.id || ""
  );
  const [channel, setChannel] = useState<"whatsapp" | "instagram" | "facebook">(
    "whatsapp"
  );
  const [triggerType, setTriggerType] = useState<
    "keyword_dm" | "comment_to_dm" | "inbound_ai_reply"
  >("keyword_dm");
  const [keywords, setKeywords] = useState<string[]>([]);
  const [matchMode, setMatchMode] = useState<"contains" | "exact" | "starts_with">(
    "contains"
  );
  const [actionType, setActionType] = useState<
    | "ai_brand_reply"
    | "send_reply"
    | "send_wa_template"
    | "assign_chatwoot_label"
    | "handoff_human"
  >("ai_brand_reply");
  const [replyTemplate, setReplyTemplate] = useState("");
  const [waTemplateName, setWaTemplateName] = useState(
    whatsappTemplates[0]?.name || ""
  );
  const [chatwootLabel, setChatwootLabel] = useState("hot-lead");
  const [aiInstruction, setAiInstruction] = useState("");
  const [priority, setPriority] = useState("10");
  const [isSaving, setIsSaving] = useState(false);
  const [busyRuleId, setBusyRuleId] = useState<string | null>(null);
  const [confirmDeleteRule, setConfirmDeleteRule] =
    useState<AutomationRuleView | null>(null);

  const resetForm = () => {
    setEditingId(undefined);
    setName("");
    setDescription("");
    setChannel("whatsapp");
    setTriggerType("keyword_dm");
    setKeywords([]);
    setMatchMode("contains");
    setActionType("ai_brand_reply");
    setReplyTemplate("");
    setAiInstruction("");
    setPriority("10");
  };

  const applyBlueprint = (bp: (typeof RULE_BLUEPRINTS)[number]) => {
    setEditingId(undefined);
    setName(bp.title);
    setChannel(bp.channel);
    setTriggerType(bp.trigger_type);
    setKeywords(bp.keywords);
    setMatchMode(bp.match_mode);
    setActionType(bp.action_type);
    setReplyTemplate(bp.reply_template);
    setAiInstruction(bp.ai_custom_instruction);
    setPriority(String(bp.priority));
  };

  const startEdit = (rule: AutomationRuleView) => {
    setEditingId(rule.id);
    setName(rule.name);
    setDescription(rule.description || "");
    setBrandId(rule.brand_id || "");
    setChannel(rule.channel);
    setTriggerType(
      rule.trigger_type === "comment_to_dm" ||
        rule.trigger_type === "inbound_ai_reply"
        ? rule.trigger_type
        : "keyword_dm"
    );
    setKeywords(rule.trigger_config?.keywords ?? []);
    setMatchMode(rule.trigger_config?.match_mode || "contains");
    setActionType(rule.action_type);
    setReplyTemplate(rule.action_config?.reply_template || "");
    setWaTemplateName(rule.action_config?.wa_template_name || "");
    setChatwootLabel(rule.action_config?.chatwoot_label || "hot-lead");
    setAiInstruction(rule.action_config?.ai_custom_instruction || "");
    setPriority(String(rule.priority));
  };

  const handleSaveRule = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    try {
      const res = await upsertAutomationRuleAction({
        id: editingId,
        name,
        description,
        brand_id: brandId || null,
        channel,
        trigger_type: triggerType,
        keywords,
        match_mode: matchMode,
        action_type: actionType,
        reply_template: replyTemplate,
        wa_template_name: waTemplateName,
        wa_template_language: "id",
        chatwoot_label: chatwootLabel,
        ai_custom_instruction: aiInstruction,
        priority: Number(priority) || 10,
        is_active: true,
      });

      if (!res.success) {
        onNotice("Gagal Menyimpan Rule", res.error || "Periksa input.", true);
        return;
      }

      onNotice(
        editingId ? "Rule Diperbarui" : "Rule Otomatisasi Aktif",
        `Aturan "${name}" siap memproses event ${channel.toUpperCase()}.`
      );
      resetForm();
      router.refresh();
    } finally {
      setIsSaving(false);
    }
  };

  const handleToggleRule = async (rule: AutomationRuleView) => {
    setBusyRuleId(rule.id);
    try {
      const res = await toggleAutomationRuleAction(rule.id, !rule.is_active);
      if (!res.success) {
        onNotice("Gagal Mengubah Status", res.error || "Terjadi kesalahan.", true);
      } else {
        router.refresh();
      }
    } finally {
      setBusyRuleId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!confirmDeleteRule) return;
    const target = confirmDeleteRule;
    setConfirmDeleteRule(null);
    setBusyRuleId(target.id);
    try {
      const res = await deleteAutomationRuleAction(target.id);
      if (!res.success) {
        onNotice("Gagal Menghapus Rule", res.error || "Terjadi kesalahan.", true);
      } else {
        onNotice("Rule Dihapus", `Rule "${target.name}" telah dihapus.`);
        router.refresh();
      }
    } finally {
      setBusyRuleId(null);
    }
  };

  return (
    <div className="space-y-8">
      {canManageRules && (
        <div className="grid gap-3 md:grid-cols-3">
          {RULE_BLUEPRINTS.map((bp) => (
            <button
              key={bp.title}
              type="button"
              onClick={() => applyBlueprint(bp)}
              className="text-left rounded-2xl bg-surface-container-low hover:bg-surface-container border border-outline-variant/40 hover:border-primary/50 p-4 transition-all group"
            >
              <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-primary mb-1">
                <span>Starter Blueprint &middot; {bp.channel}</span>
                <Sparkles className="w-3.5 h-3.5 group-hover:scale-110 transition-transform" />
              </div>
              <p className="font-bold text-sm text-on-surface">{bp.title}</p>
              <p className="text-xs text-on-surface-variant mt-1">
                Klik untuk mengisi formulir rule otomatis
              </p>
            </button>
          ))}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        {canManageRules && (
          <Card className="lg:col-span-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-on-surface flex items-center gap-2">
                <Zap className="w-5 h-5 text-primary" />
                {editingId ? "Edit Automation Rule" : "Buat Automation Rule"}
              </h3>
              {editingId && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="text-xs font-semibold text-primary hover:underline"
                >
                  Batal Edit
                </button>
              )}
            </div>

            <form onSubmit={handleSaveRule} className="space-y-3.5">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-on-surface">
                  Nama Rule
                </label>
                <Input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Contoh: Auto DM Promo Instagram"
                  required
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-on-surface">
                    Channel Target
                  </label>
                  <CustomSelect
                    value={channel}
                    onChange={(v) =>
                      setChannel(v as "whatsapp" | "instagram" | "facebook")
                    }
                    options={[
                      { value: "whatsapp", label: "WhatsApp" },
                      { value: "instagram", label: "Instagram" },
                      { value: "facebook", label: "Facebook" },
                    ]}
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-on-surface">
                    Prioritas (1 = Tertinggi)
                  </label>
                  <Input
                    type="number"
                    min={1}
                    max={1000}
                    value={priority}
                    onChange={(e) => setPriority(e.target.value)}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-on-surface">
                  Pemicu (Trigger)
                </label>
                <CustomSelect
                  value={triggerType}
                  onChange={(v) =>
                    setTriggerType(
                      v as "keyword_dm" | "comment_to_dm" | "inbound_ai_reply"
                    )
                  }
                  options={[
                    { value: "keyword_dm", label: "Pesan Masuk / DM Mengandung Keyword" },
                    {
                      value: "comment_to_dm",
                      label: "Comment-to-DM (Komentar Post IG/FB)",
                    },
                    {
                      value: "inbound_ai_reply",
                      label: "Semua Pesan Masuk (AI Triage / Fallback)",
                    },
                  ]}
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div className="sm:col-span-2 space-y-1.5">
                  <label className="text-xs font-semibold text-on-surface">
                    Keywords (Tekan Enter; kosongkan = semua pesan)
                  </label>
                  <TagsInput
                    value={keywords}
                    onChange={setKeywords}
                    placeholder="harga, katalog, promo..."
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-on-surface">
                    Pencocokan
                  </label>
                  <CustomSelect
                    value={matchMode}
                    onChange={(v) =>
                      setMatchMode(v as "contains" | "exact" | "starts_with")
                    }
                    options={[
                      { value: "contains", label: "Contains" },
                      { value: "starts_with", label: "Starts With" },
                      { value: "exact", label: "Exact" },
                    ]}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-on-surface">
                  Aksi Otomatis (Action)
                </label>
                <CustomSelect
                  value={actionType}
                  onChange={(v) =>
                    setActionType(
                      v as
                        | "ai_brand_reply"
                        | "send_reply"
                        | "send_wa_template"
                        | "assign_chatwoot_label"
                        | "handoff_human"
                    )
                  }
                  options={[
                    {
                      value: "ai_brand_reply",
                      label: "Balas dengan Gemini AI + Brand Kit",
                    },
                    { value: "send_reply", label: "Kirim Balasan Teks Statis" },
                    {
                      value: "send_wa_template",
                      label: "Kirim WhatsApp Approved Template",
                    },
                    {
                      value: "assign_chatwoot_label",
                      label: "Tambahkan Label di Chatwoot",
                    },
                    {
                      value: "handoff_human",
                      label: "Eskalasi ke Agen Manusia (Chatwoot Open)",
                    },
                  ]}
                />
              </div>

              {actionType === "ai_brand_reply" && (
                <>
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-on-surface">
                      Suara Brand Kit
                    </label>
                    <CustomSelect
                      value={brandId}
                      onChange={setBrandId}
                      options={[
                        { value: "", label: "Default Brand Organisasi" },
                        ...brands.map((b) => ({ value: b.id, label: b.name })),
                      ]}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-on-surface">
                      Instruksi Khusus AI (Opsional)
                    </label>
                    <Textarea
                      value={aiInstruction}
                      onChange={(e) => setAiInstruction(e.target.value)}
                      placeholder="Contoh: Arahkan pelanggan untuk booking jadwal konsultasi gratis."
                    />
                  </div>
                </>
              )}

              {actionType === "send_reply" && (
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-on-surface">
                    Isi Pesan Balasan
                  </label>
                  <Textarea
                    value={replyTemplate}
                    onChange={(e) => setReplyTemplate(e.target.value)}
                    placeholder="Tulis pesan balasan otomatis..."
                    required
                  />
                </div>
              )}

              {actionType === "send_wa_template" && (
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-on-surface">
                    Nama Template WhatsApp (APPROVED)
                  </label>
                  {whatsappTemplates.length > 0 ? (
                    <CustomSelect
                      value={waTemplateName}
                      onChange={setWaTemplateName}
                      options={whatsappTemplates.map((t) => ({
                        value: t.name,
                        label: `${t.name} (${t.language} · ${t.status})`,
                      }))}
                    />
                  ) : (
                    <Input
                      value={waTemplateName}
                      onChange={(e) => setWaTemplateName(e.target.value)}
                      placeholder="hello_world"
                      required
                    />
                  )}
                </div>
              )}

              {actionType === "assign_chatwoot_label" && (
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-on-surface">
                    Label Chatwoot
                  </label>
                  <Input
                    value={chatwootLabel}
                    onChange={(e) => setChatwootLabel(e.target.value)}
                    placeholder="hot-lead"
                    required
                  />
                </div>
              )}

              <Button type="submit" isLoading={isSaving} className="w-full">
                <Plus className="w-4 h-4 mr-2" />
                {editingId ? "Simpan Perubahan Rule" : "Aktifkan Rule"}
              </Button>
            </form>
          </Card>
        )}

        <Card
          className={`${canManageRules ? "lg:col-span-7" : "lg:col-span-12"} space-y-4`}
        >
          <div>
            <h3 className="text-lg font-bold text-on-surface">
              Daftar Automation Rules ({rules.length})
            </h3>
            <p className="text-xs text-on-surface-variant">
              Dieksekusi berurutan berdasarkan angka prioritas terkecil pada setiap webhook Chatwoot maupun Meta.
            </p>
          </div>

          {rules.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-outline-variant/50 p-10 text-center">
              <Bot className="w-10 h-10 mx-auto text-on-surface-variant mb-2" />
              <p className="font-bold text-on-surface">
                Belum ada rule otomatisasi
              </p>
              <p className="text-xs text-on-surface-variant mt-1 max-w-md mx-auto">
                Pilih salah satu Starter Blueprint di atas untuk mengaktifkan Comment-to-DM Instagram, AI Brand Concierge WhatsApp, atau routing Chatwoot.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {rules.map((rule) => {
                const kws = rule.trigger_config?.keywords ?? [];
                const isBusy = busyRuleId === rule.id;
                return (
                  <div
                    key={rule.id}
                    className={`rounded-2xl border p-4 transition-all ${
                      rule.is_active
                        ? "bg-surface-container-low border-outline-variant/40"
                        : "bg-surface-container-lowest/60 border-outline-variant/20 opacity-70"
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase bg-primary/10 text-primary">
                            {rule.channel}
                          </span>
                          <span className="px-2 py-0.5 rounded-md text-[11px] font-mono bg-surface-container text-on-surface-variant">
                            P{rule.priority}
                          </span>
                          <span className="text-xs text-on-surface-variant">
                            {rule.trigger_type} &rarr;{" "}
                            <strong className="text-on-surface">
                              {rule.action_type}
                            </strong>
                          </span>
                        </div>
                        <h4 className="font-bold text-base text-on-surface">
                          {rule.name}
                        </h4>
                        {kws.length > 0 ? (
                          <div className="flex flex-wrap gap-1.5 pt-1">
                            {kws.map((kw) => (
                              <span
                                key={kw}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-xs bg-surface text-on-surface border border-outline-variant/30"
                              >
                                <MessageCircle className="w-3 h-3 text-primary" />
                                {kw}
                              </span>
                            ))}
                          </div>
                        ) : (
                          <p className="text-xs text-on-surface-variant">
                            Berlaku untuk semua pesan masuk di channel ini
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold text-on-surface-variant mr-1">
                          {rule.execution_count}x jalan
                        </span>
                        {canManageRules && (
                          <>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={isBusy}
                              onClick={() => handleToggleRule(rule)}
                              title={rule.is_active ? "Jeda Rule" : "Aktifkan Rule"}
                            >
                              <Power
                                className={`w-3.5 h-3.5 ${
                                  rule.is_active
                                    ? "text-emerald-600"
                                    : "text-on-surface-variant"
                                }`}
                              />
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={isBusy}
                              onClick={() => startEdit(rule)}
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              disabled={isBusy}
                              onClick={() => setConfirmDeleteRule(rule)}
                              className="text-red-600 hover:text-red-700"
                            >
                              <Trash2 className="w-4 h-4" />
                            </Button>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      </div>

      <AlertModal
        open={Boolean(confirmDeleteRule)}
        onOpenChange={(open) => !open && setConfirmDeleteRule(null)}
      >
        <AlertModalContent>
          <AlertModalHeader>
            <AlertModalTitle>Hapus Automation Rule?</AlertModalTitle>
            <AlertModalDescription>
              Rule <strong>{confirmDeleteRule?.name}</strong> akan dihapus permanen dan tidak lagi merespons pesan masuk.
            </AlertModalDescription>
          </AlertModalHeader>
          <AlertModalFooter>
            <AlertModalCancel>Batal</AlertModalCancel>
            <AlertModalAction
              onClick={handleConfirmDelete}
              className="bg-red-600 hover:bg-red-700"
            >
              Hapus Rule
            </AlertModalAction>
          </AlertModalFooter>
        </AlertModalContent>
      </AlertModal>
    </div>
  );
}
