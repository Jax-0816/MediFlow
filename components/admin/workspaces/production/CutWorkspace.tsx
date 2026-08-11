"use client";

import { useEffect, useMemo, useState } from "react";
import { ArrowRight, FileVideo } from "lucide-react";
import { LoadErrorState, LoadingState } from "@/components/admin/shared/AsyncState";
import { PageTitle } from "@/components/admin/shared/PageTitle";
import { jsonFetch } from "@/lib/admin/api-client";
import type { VideoProject } from "@/lib/schemas";
import { OpenCutHandoffPanel, type OpenCutBusyState } from "./OpenCutHandoffPanel";

type ProjectListResponse = { items: VideoProject[] };
type ProjectResponse = { item: VideoProject };

const groups = [
  ["none", "待精剪", "先导出一个可复用的 OpenCut 项目包。"],
  ["exported", "已导出", "项目包已经生成，可以在 OpenCut 中开始精剪。"],
  ["editing", "精剪中", "剪辑完成后把 MP4 成片回收到这里。"],
  ["finalized", "已成片", "成片已经回到 MediFlow，可以进入发布排期。"],
] as const;

export function CutWorkspace() {
  const [projects, setProjects] = useState<VideoProject[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState<Record<string, { busy: OpenCutBusyState; message: string; error: string }>>({});

  async function loadProjects() {
    setState("loading");
    setError("");
    try {
      const response = await jsonFetch<ProjectListResponse>("/api/admin/video-projects");
      setProjects(response.items);
      setState("ready");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "剪辑项目加载失败");
      setState("error");
    }
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadProjects();
  }, []);

  const visibleProjects = useMemo(
    () => projects.filter((project) => project.status !== "archived" && project.status !== "published"),
    [projects],
  );

  function setItemFeedback(id: string, next: Partial<{ busy: OpenCutBusyState; message: string; error: string }>) {
    const emptyFeedback = { busy: "" as OpenCutBusyState, message: "", error: "" };
    setFeedback((current) => ({
      ...current,
      [id]: { ...emptyFeedback, ...current[id], ...next },
    }));
  }

  async function exportPackage(project: VideoProject) {
    setItemFeedback(project.id, { busy: "export", message: "", error: "" });
    try {
      const response = await jsonFetch<ProjectResponse>(`/api/admin/video-projects/${project.id}/opencut`, { method: "POST" });
      setProjects((current) => current.map((item) => item.id === project.id ? response.item : item));
      setItemFeedback(project.id, { busy: "", message: "项目包已生成，下载并解压后即可把素材导入 OpenCut。" });
    } catch (cause) {
      setItemFeedback(project.id, { busy: "", error: cause instanceof Error ? cause.message : "项目包导出失败" });
    }
  }

  async function markEditing(project: VideoProject) {
    setItemFeedback(project.id, { busy: "editing", message: "", error: "" });
    try {
      const response = await jsonFetch<ProjectResponse>(`/api/admin/video-projects/${project.id}/cut-status`, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ status: "editing" }),
      });
      setProjects((current) => current.map((item) => item.id === project.id ? response.item : item));
      setItemFeedback(project.id, { busy: "", message: "项目已标记为精剪中。" });
    } catch (cause) {
      setItemFeedback(project.id, { busy: "", error: cause instanceof Error ? cause.message : "状态更新失败" });
    }
  }

  async function uploadFinal(project: VideoProject, file: File) {
    setItemFeedback(project.id, { busy: "upload", message: "", error: "" });
    try {
      const form = new FormData();
      form.set("file", file);
      const response = await jsonFetch<ProjectResponse>(`/api/admin/video-projects/${project.id}/final-cut`, {
        method: "POST",
        body: form,
      });
      setProjects((current) => current.map((item) => item.id === project.id ? response.item : item));
      setItemFeedback(project.id, { busy: "", message: "最终成片已回收，可以进入发布排期。" });
    } catch (cause) {
      setItemFeedback(project.id, { busy: "", error: cause instanceof Error ? cause.message : "成片回收失败" });
    }
  }

  if (state === "loading") return <LoadingState label="正在加载剪辑项目" />;
  if (state === "error") return <LoadErrorState message={error} onRetry={() => { void loadProjects(); }} />;

  return (
    <>
      <PageTitle
        eyebrow="CUT DESK"
        title="剪辑台"
        copy="把 MediFlow 的视频草稿交给 OpenCut 精剪，再把最终 MP4 回收为可发布资产。"
        action={<a className="admin-secondary" href="https://github.com/OpenCut-app/OpenCut" target="_blank" rel="noreferrer">了解 OpenCut <ArrowRight size={15} /></a>}
      />
      <div className="cut-desk-flow" aria-label="剪辑流程">
        <span><b>01</b>准备分镜与素材</span><ArrowRight size={14} />
        <span><b>02</b>导出项目包</span><ArrowRight size={14} />
        <span><b>03</b>OpenCut 精剪</span><ArrowRight size={14} />
        <span><b>04</b>回收成片并排期</span>
      </div>
      <div className="cut-desk-groups">
        {groups.map(([status, title, copy]) => {
          const items = visibleProjects.filter((project) => (project.cutStatus ?? "none") === status);
          return (
            <section className="cut-desk-group" key={status}>
              <header>
                <div><span>{title}</span><b>{items.length}</b></div>
                <small>{copy}</small>
              </header>
              {items.length ? items.map((project) => {
                const itemFeedback = feedback[project.id] ?? { busy: "" as OpenCutBusyState, message: "", error: "" };
                return (
                  <article className="cut-project" key={project.id}>
                    <div className="cut-project-title">
                      <FileVideo size={17} />
                      <div><b>{project.title}</b><small>{project.articleTitle} · {project.scenes.length} 幕 · {project.finalCut ? "已有最终成片" : project.outputFile ? "已有本地草稿" : "等待素材"}</small></div>
                    </div>
                    <OpenCutHandoffPanel
                      project={project}
                      busy={itemFeedback.busy}
                      error={itemFeedback.error}
                      notice={itemFeedback.message}
                      onExport={() => { void exportPackage(project); }}
                      onMarkEditing={() => { void markEditing(project); }}
                      onUploadFinal={(file) => { void uploadFinal(project, file); }}
                    />
                  </article>
                );
              }) : <p className="cut-desk-empty">当前没有项目</p>}
            </section>
          );
        })}
      </div>
    </>
  );
}
