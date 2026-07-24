import type { Metadata } from "next";
import { AuthGate } from "@/components/admin/shell/AuthGate";
import { AdminShell } from "@/components/admin/shell/AdminShell";

export const metadata:Metadata={title:"创作工作台",robots:{index:false,follow:false}};

export default function AdminLayout({children}:{children:React.ReactNode}){
  const enabled=process.env.NODE_ENV!=="production"||process.env.ADMIN_ENABLED==="true"||process.env.NEXT_PUBLIC_ADMIN_ENABLED==="true";

  if(!enabled){
    return <main className="disabled-admin">
      <h1>工作台未在生产环境开放</h1>
      <p>这是预期的安全设置。请在本地启动 MediFlow 继续创作。</p>
    </main>;
  }

  return <AuthGate><AdminShell>{children}</AdminShell></AuthGate>;
}
