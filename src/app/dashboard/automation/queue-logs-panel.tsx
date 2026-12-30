"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Activity,
  ArrowDownLeft,
  ArrowUpRight,
  Calendar,
  ExternalLink,
  Send,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { CustomSelect } from "@/components/ui/custom-select";
import { triggerManualPublishAction } from "./actions";
import type {
  AutomationExecutionView,
  QueuedCalendarPostView,
} from "./types";

interface QueueLogsPanelProps {
  canManageRules: boolean;
  scheduledQueue: QueuedCalendarPostView[];
  executions: AutomationExecutionView[];
  onNotice: (title: string, description: string, isError?: boolean) => void;
}

export function QueueLogsPanel({
  canManageRules,
  scheduledQueue,
  executions,
  onNotice,
}: QueueLogsPanelProps) {
  const router = useRouter();
  const [publishingId, setPublishingId] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState("all");
  const [channelFilter, setChannelFilter] = useState("all");

  const handlePublishNow = async (item: QueuedCalendarPostView) => {
    setPublishingId(item.id);
    try {
      const res = await triggerManualPublishAction(item.id);
      if (!res.success) {
        onNotice(
          "Direct Publish Gagal",
          res.error || "Periksa koneksi channel & lampiran media.",
          true
        );
      } else {
        onNotice(
          "Konten Berhasil Dipublish",
          res.publishedUrl
            ? `Konten tayang di ${res.publishedUrl}`
            : `Konten "${item.content_title}" berhasil dipublish ke ${item.platform}.`
        );
      }
      router.refresh();
    } finally {
      setPublishingId(null);
    }
  };

  const filteredExecutions = executions.filter((ex) => {
    if (statusFilter !== "all" && ex.status !== statusFilter) return false;
    if (channelFilter !== "all" && ex.channel !== channelFilter) return false;
    return true;
  });

  return (
    <div className="space-y-8">
      <Card className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-lg font-bold text-on-surface flex items-center gap-2">
              <Calendar className="w-5 h-5 text-primary" />
              Outbound Auto-Post Queue ({scheduledQueue.length})
            </h3>
            <p className="text-xs text-on-surface-variant">
              Jadwal konten dari Content Calendar yang siap dipublish otomatis oleh worker atau langsung via Meta Graph API.
            </p>
          </div>
          <Link
            href="/dashboard/calendar"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline"
          >
            Buka Content Calendar
            <ExternalLink className="w-3.5 h-3.5" />
          </Link>
        </div>

        {scheduledQueue.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-outline-variant/50 p-8 text-center text-sm text-on-surface-variant">
            Belum ada jadwal Auto-Post aktif. Jadwalkan konten dari menu{" "}
            <Link
              href="/dashboard/contents"
              className="text-primary font-semibold hover:underline"
            >
              Content Library
            </Link>{" "}
            atau{" "}
            <Link
              href="/dashboard/calendar/new"
              className="text-primary font-semibold hover:underline"
            >
              Calendar
            </Link>
            .
          </div>
        ) : (
          <div className="space-y-2.5">
            {scheduledQueue.map((item) => (
              <div
                key={item.id}
                className="rounded-2xl bg-surface-container-low border border-outline-variant/40 p-4 flex flex-wrap items-center justify-between gap-4"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase bg-primary/10 text-primary">
                      {item.platform || "social"}
                    </span>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                        item.status === "published"
                          ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400"
                          : item.status === "failed"
                            ? "bg-red-500/15 text-red-700 dark:text-red-400"
                            : "bg-amber-500/15 text-amber-700 dark:text-amber-400"
                      }`}
                    >
                      {item.status}
                    </span>
                    <span className="text-xs text-on-surface-variant">
                      {new Date(item.scheduled_at).toLocaleString("id-ID")}
                    </span>
                  </div>
                  <p className="font-bold text-sm text-on-surface truncate">
                    {item.content_title}
                  </p>
                  {item.notes && (
                    <p className="text-xs text-red-600 dark:text-red-400">
                      {item.notes}
                    </p>
                  )}
                </div>

                {canManageRules &&
                  item.status !== "published" &&
                  (item.platform === "facebook" ||
                    item.platform === "instagram") && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      isLoading={publishingId === item.id}
                      onClick={() => handlePublishNow(item)}
                    >
                      <Send className="w-3.5 h-3.5 mr-1.5" />
                      Publish Now (Meta API)
                    </Button>
                  )}
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-lg font-bold text-on-surface flex items-center gap-2">
              <Activity className="w-5 h-5 text-primary" />
              Webhook &amp; Automation Execution Logs
            </h3>
            <p className="text-xs text-on-surface-variant">
              Jejak observabilitas real-time untuk setiap event Meta Graph, WhatsApp Cloud, Chatwoot, dan worker n8n.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <div className="w-36">
              <CustomSelect
                value={channelFilter}
                onChange={setChannelFilter}
                options={[
                  { value: "all", label: "Semua Kanal" },
                  { value: "whatsapp", label: "WhatsApp" },
                  { value: "instagram", label: "Instagram" },
                  { value: "facebook", label: "Facebook" },
                ]}
              />
            </div>
            <div className="w-36">
              <CustomSelect
                value={statusFilter}
                onChange={setStatusFilter}
                options={[
                  { value: "all", label: "Semua Status" },
                  { value: "success", label: "Success" },
                  { value: "failed", label: "Failed" },
                  { value: "skipped", label: "Skipped" },
                ]}
              />
            </div>
          </div>
        </div>

        {filteredExecutions.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-outline-variant/50 p-8 text-center text-sm text-on-surface-variant">
            Belum ada catatan eksekusi otomatisasi untuk filter ini.
          </div>
        ) : (
          <div className="space-y-2">
            {filteredExecutions.map((ex) => (
              <div
                key={ex.id}
                className="rounded-2xl bg-surface-container-low border border-outline-variant/30 p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <div
                    className={`mt-0.5 p-2 rounded-xl shrink-0 ${
                      ex.direction === "inbound"
                        ? "bg-blue-500/10 text-blue-600"
                        : "bg-purple-500/10 text-purple-600"
                    }`}
                  >
                    {ex.direction === "inbound" ? (
                      <ArrowDownLeft className="w-4 h-4" />
                    ) : (
                      <ArrowUpRight className="w-4 h-4" />
                    )}
                  </div>
                  <div className="space-y-0.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold uppercase text-on-surface">
                        {ex.channel}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-surface text-on-surface-variant font-mono text-[11px]">
                        {ex.provider}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full font-bold ${
                          ex.status === "success"
                            ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400"
                            : ex.status === "failed"
                              ? "bg-red-500/15 text-red-700 dark:text-red-400"
                              : "bg-neutral-500/15 text-on-surface-variant"
                        }`}
                      >
                        {ex.status}
                      </span>
                      {ex.latency_ms !== null && (
                        <span className="text-on-surface-variant font-mono">
                          {ex.latency_ms} ms
                        </span>
                      )}
                    </div>
                    {ex.error_message ? (
                      <p className="text-red-600 dark:text-red-400 font-medium">
                        {ex.error_message}
                      </p>
                    ) : (
                      <p className="text-on-surface-variant truncate max-w-xl">
                        {String(
                          ex.request_summary?.preview ||
                            ex.request_summary?.title ||
                            ex.request_summary?.template_name ||
                            ex.response_summary?.action ||
                            "Event berhasil diproses"
                        )}
                      </p>
                    )}
                  </div>
                </div>

                <span className="text-on-surface-variant font-mono shrink-0">
                  {new Date(ex.created_at).toLocaleString("id-ID")}
                </span>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
