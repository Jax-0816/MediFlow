import { Check,Download,FileArchive,FileText,Terminal,Upload } from "lucide-react";
import { PageTitle } from "@/components/admin/shared/PageTitle";
import type { Skill } from "@/lib/schemas";

export function SkillLibrary({items}:{items:Skill[]}){
  const totalCompatibility=[...new Set(items.flatMap(item=>item.compatibility))];
  const latest=items[0];

  return <>
    <PageTitle
      eyebrow="VERSIONED KNOWLEDGE"
      title="Skill 管理"
      copy="把可复用的 AI 工作方法沉淀成目录、版本和下载包，不必只依赖 Codex 代写。"
    />
    <section className="skill-console" aria-label="Skill 管理概览">
      <div className="skill-console-main">
        <div>
          <span>本地 Skill 仓库</span>
          <h2>content/skills</h2>
          <p>每个子目录就是一个 Skill。只要目录里有 <code>SKILL.md</code>，后台接口会自动读取 front matter 并显示在这里。</p>
        </div>
        <div className="skill-console-paths">
          <div><span>入口说明</span><code>SKILLS.md</code></div>
          <div><span>Skill 文件</span><code>content/skills/&lt;slug&gt;/SKILL.md</code></div>
          <div><span>下载包</span><code>public/downloads/&lt;slug&gt;.zip</code></div>
        </div>
      </div>
      <div className="skill-console-stats">
        <article><span>Skill 数量</span><b>{items.length}</b><small>已发布知识包</small></article>
        <article><span>兼容环境</span><b>{totalCompatibility.length}</b><small>{totalCompatibility.slice(0,2).join(" / ")||"待补充"}</small></article>
        <article>
          <span>最近更新</span>
          <b>{latest?new Date(latest.updatedAt).toLocaleDateString("zh-CN",{month:"2-digit",day:"2-digit"}):"--"}</b>
          <small>{latest?.slug||"暂无 Skill"}</small>
        </article>
      </div>
    </section>
    <div className="skill-admin-layout">
      <section className="skill-library" aria-label="已安装 Skill">
        <div className="card-heading"><h2>Skill 资产</h2><span>{items.length} 个知识包</span></div>
        <div className="skill-admin-grid">
          {items.map(skill=><article key={skill.slug} className="skill-admin-card">
            <div className="skill-card-main">
              <div className="skill-card-icon"><FileText size={17}/></div>
              <div>
                <div className="skill-card-topline"><span>{skill.category}</span><em>v{skill.version}</em></div>
                <h2>{skill.name}</h2>
                <p>{skill.summary}</p>
                <div className="skill-compatibility">{skill.compatibility.map(item=><span key={item}>{item}</span>)}</div>
              </div>
            </div>
            <div className="skill-card-actions">
              <code>{skill.slug}</code>
              <span>{new Date(skill.updatedAt).toLocaleDateString("zh-CN")}</span>
              <a href={`/downloads/${skill.slug}.zip`} download><Download size={14}/>下载</a>
            </div>
          </article>)}
        </div>
      </section>
      <aside className="skill-uploader" aria-label="新增 Skill 指引">
        <div className="skill-uploader-head">
          <Upload/>
          <div><span>新增 Skill</span><b>手动放入目录即可</b></div>
        </div>
        <ol>
          <li><span>1</span><p>在 <code>content/skills/你的-skill-slug/</code> 新建文件夹。</p></li>
          <li><span>2</span><p>把你的 <code>SKILL.md</code> 放进去，可附带 <code>README.md</code>、<code>examples/</code>、脚本或素材。</p></li>
          <li><span>3</span><p>确保 <code>SKILL.md</code> 顶部有 name、slug、summary、version、updatedAt、status 等字段。</p></li>
          <li><span>4</span><p>运行打包命令，生成公开下载用的 zip。</p></li>
        </ol>
        <div className="skill-command-card"><Terminal size={15}/><code>npm run skills:pack</code></div>
        <div className="skill-checklist">
          <span><Check size={13}/>英文 slug</span>
          <span><Check size={13}/>完整 front matter</span>
          <span><Check size={13}/>生成 zip</span>
        </div>
        <div className="skill-note">
          <FileArchive size={15}/>
          <p>不是只能靠 Codex 保存。你可以用 Finder、VS Code、GitHub 网页上传，或者解压别人给你的 Skill 包到这个目录。</p>
        </div>
      </aside>
    </div>
  </>;
}
