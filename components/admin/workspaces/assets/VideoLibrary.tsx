import Link from "next/link";
import { Download,Film } from "lucide-react";
import { PageTitle } from "@/components/admin/shared/PageTitle";
import type { VideoProject } from "@/lib/schemas";

const statusLabels:Record<VideoProject["status"],string>={
  storyboard:"分镜编辑中",
  "awaiting-assets":"等待素材",
  ready:"可以渲染",
  rendering:"正在渲染",
  rendered:"已渲染",
  failed:"渲染失败",
  scheduled:"已排期",
  published:"已发布",
  archived:"已归档",
};

export function VideoLibrary({items}:{items:VideoProject[]}){
  const projects=[...items].sort((left,right)=>right.updatedAt.localeCompare(left.updatedAt));

  return <>
    <PageTitle
      eyebrow="PRIVATE VIDEO ASSETS"
      title="视频项目"
      copy="集中查看文章生成的视频项目、渲染结果与复用入口。项目文件和媒体素材保存在本机私有目录。"
    />
    <section className="admin-card pipeline" aria-label="视频项目资产">
      <div className="card-heading"><h2>本地视频资产</h2><span>{projects.length} 个项目</span></div>
      {projects.map(project=><div className="pipeline-row" key={project.id}>
        <Film size={17}/>
        <div>
          <Link href={`/admin/production/video/${project.id}`}><b>{project.title}</b></Link>
          <span>{project.articleTitle} · {project.scenes.length} 个分镜 · 更新于 {new Date(project.updatedAt).toLocaleDateString("zh-CN")}</span>
        </div>
        <div>
          <em className={`video-status ${project.status}`}>{statusLabels[project.status]}</em>
          {(project.outputFile||project.finalCut)&&<a href={`/api/admin/video-projects/${project.id}/output`} download>
            <Download size={13}/>下载 MP4
          </a>}
        </div>
      </div>)}
      {!projects.length&&<div className="content-empty">
        <Film/><b>还没有视频项目</b>
        <span>从内容生产工作台选择文章，手动创建第一个视频项目。</span>
        <Link href="/admin/production/video">进入视频生产</Link>
      </div>}
    </section>
  </>;
}
