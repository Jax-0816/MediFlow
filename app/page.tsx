import Link from "next/link";
import { ArrowRight, Bot, Download, Sparkles } from "lucide-react";
import { ArticleCard } from "@/components/ArticleCard";
import { SiteHeader } from "@/components/SiteHeader";
import { listArticles, listSkills } from "@/lib/content";

export default async function Home() {
  const [articles, skills] = await Promise.all([listArticles(), listSkills()]);
  return <>
    <SiteHeader />
    <main>
      <section className="hero shell">
        <div className="eyebrow"><Sparkles size={14}/> AI COMMERCE EDITORIAL OS</div>
        <h1>把 AI 变成<br/><span>电商增长</span>的日常能力</h1>
        <p className="hero-copy">研究趋势，拆解工作流，分享真正能落地的 Skill。少一点概念，多一点可复用的增长系统。</p>
        <div className="hero-actions"><Link className="button primary" href="/articles">阅读最新洞察 <ArrowRight size={17}/></Link><Link className="button ghost" href="/skills">浏览 Skill 库</Link></div>
        <div className="hero-grid">
          <div className="signal-card"><span>本周信号</span><strong>AI Agent 正从客服入口走向交易全链路</strong><p>关注业务闭环，而不是工具数量。</p></div>
          <div className="metric-card"><Bot/><strong>{articles.length + skills.length}</strong><span>份可复用内容资产</span></div>
          <div className="metric-card accent"><Download/><strong>{skills.length}</strong><span>个可下载 Skill</span></div>
        </div>
      </section>
      <section className="section shell"><div className="section-head"><div><span className="kicker">EDITOR&apos;S PICK</span><h2>最新洞察</h2></div><Link href="/articles">全部文章 <ArrowRight size={15}/></Link></div><div className="article-grid">{articles.slice(0,3).map((a, i)=><ArticleCard key={a.slug} article={a} index={i}/>)}</div></section>
      <section className="skill-strip"><div className="shell"><div className="section-head light"><div><span className="kicker">OPEN WORKFLOWS</span><h2>拿走就能用的 Skill</h2></div><Link href="/skills">进入 Skill 库 <ArrowRight size={15}/></Link></div><div className="skill-list">{skills.map(skill=><Link className="skill-row" href={`/skills/${skill.slug}`} key={skill.slug}><div><span className="skill-version">v{skill.version}</span><h3>{skill.name}</h3><p>{skill.summary}</p></div><div className="skill-meta"><span>{skill.category}</span><span>{skill.compatibility.join(" · ")}</span><ArrowRight/></div></Link>)}</div></div></section>
    </main>
    <footer><div className="shell"><strong>MediFlow</strong><span>AI 电商实践、内容与 Skill</span><span>© 2026</span></div></footer>
  </>;
}
