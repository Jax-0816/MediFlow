"use client";

import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Check,
  Clapperboard,
  Copy,
  Download,
  FileVideo,
  ImagePlus,
  Music,
  Save,
  Sparkles,
  Upload,
} from "lucide-react";
import { LoadErrorState, LoadingState } from "@/components/admin/shared/AsyncState";
import { PageTitle } from "@/components/admin/shared/PageTitle";
import { jsonFetch } from "@/lib/admin/api-client";
import {
  videoMotionTypes,
  type VideoProject,
  type VideoScene,
} from "@/lib/schemas";
import {
  compileImagePrompts,
  moveVideoScene,
  summarizeVideoReadiness,
  videoStatusLabels,
  type SceneMoveDirection,
  type VideoAssetKind,
} from "./video-model";
import {
  createDraftRevisionTracker,
  persistThenRenderVideoProject,
  persistThenUploadVideoAsset,
  requestStoryboardRegeneration,
  type VideoProjectRequest,
} from "./video-operations";
import { OpenCutHandoffPanel, type OpenCutBusyState } from "./OpenCutHandoffPanel";

type ProjectListResponse = { items: VideoProject[] };
type ProjectResponse = { item: VideoProject };
type ProjectBusyState = "" | "save" | "storyboard" | "upload" | "render" | "export" | "editing" | "final-cut";

const motionLabels = {
  "push-in": "缓慢推进",
  "pull-out": "缓慢拉远",
  "pan-left": "向左平移",
  "pan-right": "向右平移",
  float: "轻微漂浮",
  parallax: "景深视差",
  hold: "静止停留",
} as const;

function formatUpdatedAt(value: string) {
  return new Date(value).toLocaleString("zh-CN", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function VideoProjectListView({ projects }: { projects: VideoProject[] }) {
  const sorted = [...projects].sort(
    (left, right) => new Date(right.updatedAt).getTime() - new Date(left.updatedAt).getTime(),
  );

  return (
    <section className="video-project-library" aria-label="视频项目">
      <header>
        <div>
          <span>视频项目</span>
          <b>{sorted.length} 个项目</b>
        </div>
        <small>由文章生成分镜，再上传 GPT 生图与旁白音频。</small>
      </header>
      {sorted.length ? (
        <div className="video-project-list">
          {sorted.map((project) => {
            const readiness = summarizeVideoReadiness(project);
            return (
              <Link href={`/admin/production/video/${project.id}`} key={project.id}>
                <span className="video-list-icon"><FileVideo aria-hidden="true" /></span>
                <span className="video-list-copy">
                  <b>{project.title}</b>
                  <small>源文章：{project.articleTitle}</small>
                  <em>
                    {project.scenes.length} 幕 · {readiness.totalSeconds} 秒 · 更新于 {formatUpdatedAt(project.updatedAt)}
                  </em>
                </span>
                <span className={`video-status ${project.status}`}>
                  {videoStatusLabels[project.status]}
                </span>
              </Link>
            );
          })}
        </div>
      ) : (
        <div className="video-empty">
          <Clapperboard aria-hidden="true" />
          <b>还没有视频项目</b>
          <p>先从内容生产列表选择一篇文章，再点击“创建视频”。</p>
          <Link className="admin-primary" href="/admin/production">返回内容生产</Link>
        </div>
      )}
    </section>
  );
}

export function VideoProductionHome() {
  const [projects, setProjects] = useState<VideoProject[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [error, setError] = useState("");

  async function loadProjects() {
    setState("loading");
    setError("");
    try {
      const response = await jsonFetch<ProjectListResponse>("/api/admin/video-projects");
      setProjects(response.items);
      setState("ready");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "视频项目加载失败");
      setState("error");
    }
  }

  useEffect(() => {
    // This page owns only video-project metadata; binary assets stay private.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadProjects();
  }, []);

  if (state === "loading") return <LoadingState label="正在加载视频项目" />;
  if (state === "error") {
    return <LoadErrorState message={error} onRetry={() => { void loadProjects(); }} />;
  }

  return (
    <>
      <PageTitle
        eyebrow="VIDEO PRODUCTION"
        title="视频生产"
        copy="把文章拆成竖屏分镜，复制提示词到 GPT 生图，上传素材后在本地完成电影化运镜、字幕与转场。"
        action={<Link className="admin-primary" href="/admin/production"><ArrowLeft size={16} />文章生产</Link>}
      />
      <VideoProjectListView projects={projects} />
    </>
  );
}

type VideoProjectEditorViewProps = {
  project: VideoProject;
  busy: ProjectBusyState;
  error: string;
  notice: string;
  dirty?: boolean;
  onProjectChange: (project: VideoProject) => void;
  onSave: () => void;
  onGenerateStoryboard: () => void;
  onCopyPrompts: () => void;
  onUpload: (kind: VideoAssetKind, file: File, sceneId?: string) => void;
  onExportOpenCut?: () => void;
  onMarkEditing?: () => void;
  onUploadFinal?: (file: File) => void;
  onMoveScene: (sceneId: string, direction: SceneMoveDirection) => void;
  onRender: () => void;
};

function replaceScene(project: VideoProject, nextScene: VideoScene) {
  return {
    ...project,
    scenes: project.scenes.map((scene) => scene.id === nextScene.id ? nextScene : scene),
  };
}

export function VideoProjectEditorView({
  project,
  busy,
  error,
  notice,
  dirty = false,
  onProjectChange,
  onSave,
  onGenerateStoryboard,
  onCopyPrompts,
  onUpload,
  onExportOpenCut = () => undefined,
  onMarkEditing = () => undefined,
  onUploadFinal = () => undefined,
  onMoveScene,
  onRender,
}: VideoProjectEditorViewProps) {
  const readiness = summarizeVideoReadiness(project);
  const isBusy = Boolean(busy);
  const isRendering = busy === "render" || project.status === "rendering";
  const outputUrl = `/api/admin/video-projects/${project.id}/output`;

  return (
    <div className="video-editor" aria-busy={isBusy}>
      <div className="video-editor-head">
        <Link href="/admin/production/video"><ArrowLeft size={16} />返回视频项目</Link>
        <div>
          {dirty && <span className="video-dirty-state">有未保存修改</span>}
          <span className={`video-status ${project.status}`}>{videoStatusLabels[project.status]}</span>
        </div>
      </div>

      <section className="video-project-meta">
        <div>
          <span>源文章</span>
          <b>{project.articleTitle}</b>
          <small>9:16 · 1080 × 1920 · 30 FPS · {readiness.totalSeconds} 秒</small>
        </div>
        <label>
          视频标题
          <input
            value={project.title}
            maxLength={120}
            disabled={isBusy}
            onChange={(event) => onProjectChange({ ...project, title: event.target.value })}
          />
        </label>
        <label>
          统一视觉方向
          <textarea
            value={project.styleDirection}
            maxLength={1000}
            disabled={isBusy}
            onChange={(event) => onProjectChange({ ...project, styleDirection: event.target.value })}
          />
        </label>
        <div className="video-project-actions">
          <button type="button" disabled={isBusy} onClick={onGenerateStoryboard}>
            <Sparkles size={15} />{busy === "storyboard" ? "正在生成…" : "AI 重新生成分镜"}
          </button>
          <button type="button" disabled={isBusy} onClick={onCopyPrompts}>
            <Copy size={15} />复制全部生图提示词
          </button>
          <button type="button" disabled={isBusy} onClick={onSave}>
            <Save size={15} />{busy === "save" ? "正在保存…" : "保存分镜"}
          </button>
        </div>
      </section>

      {error && <p className="video-feedback error" role="alert">{error}</p>}
      {notice && <p className="video-feedback success" role="status"><Check size={14} />{notice}</p>}

      <section className="video-scenes" aria-label="分镜编辑">
        <header>
          <div>
            <span>分镜脚本</span>
            <b>{project.scenes.length} 幕</b>
          </div>
          <small>字幕与旁白可人工修改；每幕上传一张已在 GPT 生成的图片。</small>
        </header>
        {project.scenes.map((scene, index) => {
          const assetUrl = scene.imageFile
            ? `/api/admin/video-projects/${project.id}/assets/${encodeURIComponent(scene.imageFile)}`
            : "";
          return (
            <article className="video-scene" key={scene.id}>
              <div className="video-scene-order">
                <strong>{String(scene.order).padStart(2, "0")}</strong>
                <div>
                  <button
                    type="button"
                    aria-label={`上移第 ${scene.order} 幕`}
                    disabled={isBusy || index === 0}
                    onClick={() => onMoveScene(scene.id, "up")}
                  ><ArrowUp size={14} /></button>
                  <button
                    type="button"
                    aria-label={`下移第 ${scene.order} 幕`}
                    disabled={isBusy || index === project.scenes.length - 1}
                    onClick={() => onMoveScene(scene.id, "down")}
                  ><ArrowDown size={14} /></button>
                </div>
              </div>

              <div className="video-scene-image">
                {assetUrl ? (
                  <Image
                    src={assetUrl}
                    width={270}
                    height={480}
                    unoptimized
                    alt={`第 ${scene.order} 幕分镜图片`}
                  />
                ) : (
                  <span><ImagePlus aria-hidden="true" />尚未上传图片</span>
                )}
                <label>
                  <Upload size={14} />
                  {scene.imageFile ? "替换分镜图片" : "上传分镜图片"}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    disabled={isBusy}
                    aria-label={`第 ${scene.order} 幕分镜图片`}
                    onChange={(event) => {
                      const file = event.target.files?.[0];
                      if (file) onUpload("image", file, scene.id);
                      event.currentTarget.value = "";
                    }}
                  />
                </label>
                <small>JPEG / PNG / WebP，最大 12MB</small>
              </div>

              <div className="video-scene-fields">
                <label>
                  字幕
                  <input
                    value={scene.caption}
                    maxLength={160}
                    disabled={isBusy}
                    onChange={(event) => onProjectChange(replaceScene(project, {
                      ...scene,
                      caption: event.target.value,
                    }))}
                  />
                </label>
                <label>
                  旁白
                  <textarea
                    value={scene.narration}
                    maxLength={800}
                    disabled={isBusy}
                    onChange={(event) => onProjectChange(replaceScene(project, {
                      ...scene,
                      narration: event.target.value,
                    }))}
                  />
                </label>
                <label className="video-prompt-field">
                  GPT 生图提示词
                  <textarea
                    value={scene.imagePrompt}
                    maxLength={2000}
                    disabled={isBusy}
                    onChange={(event) => onProjectChange(replaceScene(project, {
                      ...scene,
                      imagePrompt: event.target.value,
                    }))}
                  />
                </label>
                <div className="video-scene-settings">
                  <label>
                    运镜
                    <select
                      value={scene.motion}
                      disabled={isBusy}
                      onChange={(event) => onProjectChange(replaceScene(project, {
                        ...scene,
                        motion: event.target.value as VideoScene["motion"],
                      }))}
                    >
                      {videoMotionTypes.map((motion) => (
                        <option value={motion} key={motion}>{motionLabels[motion]}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    时长（秒）
                    <input
                      type="number"
                      min={3}
                      max={12}
                      step={1}
                      value={scene.durationFrames / project.fps}
                      disabled={isBusy}
                      onChange={(event) => onProjectChange(replaceScene(project, {
                        ...scene,
                        durationFrames: Math.round(Number(event.target.value) * project.fps),
                      }))}
                    />
                  </label>
                </div>
              </div>
            </article>
          );
        })}
      </section>

      <section className="video-audio-render">
        <div className="video-audio">
          <div>
            <Music aria-hidden="true" />
            <span>
              <b>旁白与音乐</b>
              <small>音频可选；没有音频也能渲染。</small>
            </span>
          </div>
          <div className="video-audio-inputs">
            <label>
              <Upload size={14} />上传旁白音频
              <input
                type="file"
                accept="audio/mpeg,audio/wav,audio/x-wav,audio/mp4,audio/x-m4a"
                disabled={isBusy}
                aria-label="上传旁白音频"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) onUpload("narration", file);
                  event.currentTarget.value = "";
                }}
              />
              <small>{project.narrationFile || "仅支持 MP3、WAV 或 M4A，最大 30MB"}</small>
            </label>
            <label>
              <Upload size={14} />上传背景音乐
              <input
                type="file"
                accept="audio/mpeg,audio/wav,audio/x-wav,audio/mp4,audio/x-m4a"
                disabled={isBusy}
                aria-label="上传背景音乐"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) onUpload("bgm", file);
                  event.currentTarget.value = "";
                }}
              />
              <small>{project.bgmFile || "仅支持 MP3、WAV 或 M4A，最大 30MB"}</small>
            </label>
          </div>
        </div>

        <div className="video-render-panel">
          <span>本地渲染</span>
          <b>{readiness.message}</b>
          <small>电影化运镜、字幕和转场将由 Remotion 在本机生成。</small>
          {project.error && <p role="alert">{project.error}</p>}
          {project.outputFile || project.finalCut ? (
            <div className="video-output">
              <video src={outputUrl} controls preload="metadata" aria-label="已渲染视频预览" />
              <a className="admin-primary" href={outputUrl} download>
                <Download size={15} />下载 MP4
              </a>
            </div>
          ) : (
            <button
              className="admin-primary"
              type="button"
              disabled={!readiness.ready || isBusy || isRendering}
              onClick={onRender}
            >{isRendering ? "正在渲染…" : "开始渲染"}</button>
          )}
        </div>
      </section>

      <OpenCutHandoffPanel
        project={project}
        busy={(
          busy === "export" ? "export" : busy === "editing" ? "editing" : busy === "final-cut" ? "upload" : ""
        ) as OpenCutBusyState}
        error={error}
        notice={notice}
        onExport={onExportOpenCut}
        onMarkEditing={onMarkEditing}
        onUploadFinal={onUploadFinal}
      />
    </div>
  );
}

export function VideoProjectEditor({ projectId }: { projectId: string }) {
  const [project, setProject] = useState<VideoProject | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [loadError, setLoadError] = useState("");
  const [busy, setBusy] = useState<ProjectBusyState>("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [dirty, setDirty] = useState(false);
  const revisionTracker = useRef(createDraftRevisionTracker()).current;
  const actionInFlight = useRef(false);
  const requestProject: VideoProjectRequest = (url, options) => (
    jsonFetch<ProjectResponse>(url, options)
  );

  const loadProject = useCallback(async () => {
    setState("loading");
    setLoadError("");
    try {
      const response = await jsonFetch<ProjectResponse>(`/api/admin/video-projects/${projectId}`);
      revisionTracker.replaceFromServer(() => setProject(response.item));
      setDirty(false);
      setState("ready");
    } catch (cause) {
      setLoadError(cause instanceof Error ? cause.message : "视频项目加载失败");
      setState("error");
    }
  }, [projectId, revisionTracker]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadProject();
  }, [loadProject]);

  async function runProjectAction(
    action: Exclude<ProjectBusyState, "">,
    operation: () => Promise<ProjectResponse>,
    successMessage: string,
  ) {
    if (!project || actionInFlight.current) return;
    actionInFlight.current = true;
    const operationRevision = revisionTracker.capture();
    setBusy(action);
    setError("");
    setNotice("");
    try {
      const response = await operation();
      const applied = revisionTracker.applyIfCurrent(operationRevision, () => {
        setProject(response.item);
        setDirty(false);
      });
      setNotice(applied
        ? successMessage
        : "服务端操作已完成，但检测到更新的本地修改，因此没有覆盖当前草稿。请保存后重试。");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "操作失败，请重试");
    } finally {
      setBusy("");
      actionInFlight.current = false;
    }
  }

  function uploadAsset(kind: VideoAssetKind, file: File, sceneId?: string) {
    if (!project) return;
    void runProjectAction("upload", () => persistThenUploadVideoAsset({
      project,
      kind,
      file,
      sceneId,
      request: requestProject,
    }), kind === "image" ? "草稿已保存，分镜图片已上传" : "草稿已保存，音频已上传");
  }

  if (state === "loading") return <LoadingState label="正在加载视频项目" />;
  if (state === "error") {
    return <LoadErrorState message={loadError} onRetry={() => { void loadProject(); }} />;
  }
  if (!project) {
    return <LoadErrorState message="视频项目不存在" onRetry={() => { void loadProject(); }} />;
  }

  return (
    <VideoProjectEditorView
      project={project}
      busy={busy}
      error={error}
      notice={notice}
      dirty={dirty}
      onProjectChange={(next) => {
        revisionTracker.markEdited();
        setProject(next);
        setDirty(true);
        setNotice("");
      }}
      onSave={() => {
        void runProjectAction("save", () => jsonFetch<ProjectResponse>(
          `/api/admin/video-projects/${project.id}`,
          {
            method: "PUT",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ project }),
          },
        ), "视频项目已保存");
      }}
      onGenerateStoryboard={() => {
        if (actionInFlight.current) return;
        actionInFlight.current = true;
        const operationRevision = revisionTracker.capture();
        setBusy("storyboard");
        setError("");
        setNotice("");
        void requestStoryboardRegeneration({
          projectId: project.id,
          dirty: revisionTracker.isDirty(),
          hasDestructiveAssets: Boolean(
            project.outputFile || project.scenes.some((scene) => scene.imageFile),
          ),
          confirmDiscard: (message) => window.confirm(message),
          request: requestProject,
        }).then((result) => {
          if (result.cancelled) return;
          const applied = revisionTracker.applyIfCurrent(operationRevision, () => {
            setProject(result.response.item);
            setDirty(false);
          });
          setNotice(applied
            ? "AI 分镜已生成，请人工核对后再上传图片"
            : "AI 分镜已生成，但检测到更新的本地修改，因此没有覆盖当前草稿。");
        }).catch((cause: unknown) => {
          setError(cause instanceof Error ? cause.message : "分镜生成失败，请重试");
        }).finally(() => {
          setBusy("");
          actionInFlight.current = false;
        });
      }}
      onCopyPrompts={() => {
        setError("");
        void navigator.clipboard.writeText(compileImagePrompts(project))
          .then(() => setNotice("全部生图提示词已复制，可直接粘贴到 GPT"))
          .catch(() => setError("复制失败，请检查浏览器剪贴板权限"));
      }}
      onUpload={uploadAsset}
      onExportOpenCut={() => {
        void runProjectAction(
          "export",
          () => jsonFetch<ProjectResponse>(`/api/admin/video-projects/${project.id}/opencut`, { method: "POST" }),
          "OpenCut 项目包已生成，下载并解压后即可把素材导入 OpenCut",
        );
      }}
      onMarkEditing={() => {
        void runProjectAction(
          "editing",
          () => jsonFetch<ProjectResponse>(`/api/admin/video-projects/${project.id}/cut-status`, {
            method: "PUT",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ status: "editing" }),
          }),
          "项目已标记为精剪中",
        );
      }}
      onUploadFinal={(file) => {
        const form = new FormData();
        form.set("file", file);
        void runProjectAction(
          "final-cut",
          () => jsonFetch<ProjectResponse>(`/api/admin/video-projects/${project.id}/final-cut`, {
            method: "POST",
            body: form,
          }),
          "最终成片已回收，可以进入发布排期",
        );
      }}
      onMoveScene={(sceneId, direction) => {
        revisionTracker.markEdited();
        setProject({ ...project, scenes: moveVideoScene(project.scenes, sceneId, direction) });
        setDirty(true);
        setNotice("分镜顺序已调整，保存后生效");
      }}
      onRender={() => {
        void runProjectAction(
          "render",
          () => persistThenRenderVideoProject(project, requestProject),
          "草稿已保存，视频渲染完成",
        );
      }}
    />
  );
}
