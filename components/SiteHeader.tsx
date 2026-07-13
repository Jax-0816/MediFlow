import Link from "next/link";
import { Search } from "lucide-react";
export function SiteHeader(){return <header className="site-header"><div className="shell nav"><Link href="/" className="brand"><i/>MediFlow</Link><nav><Link href="/articles">洞察</Link><Link href="/skills">Skill 库</Link><Link href="/about">关于</Link></nav><div className="nav-tools"><Link aria-label="搜索" href="/search"><Search size={18}/></Link><Link className="studio-link" href="/admin">工作台</Link></div></div></header>}
