"use client";

import { CheckCircle2, Download, ExternalLink, Scissors, Upload } from "lucide-react";
import type { VideoProject, VideoCutStatus } from "@/lib/schemas";

export type OpenCutBusyState = "" | "export" | "editing" | "upload";

const cutStatusLabels: Record<VideoCutStatus, string> = {
  none: "待精剪",
  exported: "已导出",
  editing: "精剪中",
  finalized: "已成片",
};

export function OpenCutHandoffPanel({
  project,
  busy,
  error,
  notice,
  onExport,
  onMarkEditing,
  onUploadFinal,
}: {
  project: VideoProject;
  busy: OpenCutBusyState;
  error?: string;
  notice?: string;
  onExport: () => void;
  onMarkEditing: () => void;
  onUploadFinal: (file: File) => void;
}) {
  const status = project.cutStatus ?? "none";
  const hasPackage = Boolean(project.opencutPackage);
  const hasFinalCut = Boolean(project.finalCut);
  const isBusy = Boolean(busy);

  return (
    <section className="opencut-handoff" aria-busy={isBusy}>
      <div className="opencut-handoff-head">
        <div>
          <span><Scissors size={15} />OPENCUT 精剪交接</span>
          <h2>把草稿交给 OpenCut，成片再回到 MediFlow</h2>
          <p>分镜、字幕和素材由 MediFlow 管理；OpenCut 负责时间线、转场、音频和最终导出。</p>
        </div>
        <strong className={`opencut-status ${status}`}>
          {status === "finalized" && <CheckCircle2 size={14} />}
          {cutStatusLabels[status]}
        </strong>
      </div>

      {error && <p className="video-feedback error" role="alert">{error}</p>}
      {notice && <p className="video-feedback success" role="status">{notice}</p>}

      <div className="opencut-handoff-actions">
        <button type="button" className="admin-primary" disabled={isBusy} onClick={onExport}>
          <Scissors size={15} />{busy === "export" ? "正在整理项目包…" : hasPackage ? "重新导出项目包" : "导出 OpenCut 项目包"}
        </button>
        {hasPackage && (
          <a className="admin-secondary" href={`/api/admin/video-projects/${project.id}/opencut`} download>
            <Download size={15} />下载项目包
          </a>
        )}
        {hasPackage && status !== "finalized" && status !== "editing" && (
          <button type="button" className="admin-secondary" disabled={isBusy} onClick={onMarkEditing}>
            <ExternalLink size={15} />{busy === "editing" ? "正在更新…" : "标记为精剪中"}
          </button>
        )}
        <label className="admin-secondary opencut-upload">
          <Upload size={15} />{busy === "upload" ? "正在回收成片…" : hasFinalCut ? "替换最终成片" : "上传最终成片"}
          <input
            type="file"
            accept="video/mp4"
            disabled={isBusy}
            aria-label="上传 OpenCut 最终成片"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) onUploadFinal(file);
              event.currentTarget.value = "";
            }}
          />
        </label>
      </div>
      <small className="opencut-handoff-note">
        {project.opencutPackage?.createdAt
          ? `最近导出：${new Date(project.opencutPackage.createdAt).toLocaleString("zh-CN")}`
          : "第一次使用时先导出并解压项目包，把素材导入 OpenCut；manifest.json 用于核对分镜与字幕。"}
      </small>
    </section>
  );
}
