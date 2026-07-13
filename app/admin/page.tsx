import { AdminApp } from "@/components/AdminApp";
export const metadata={title:"创作工作台",robots:{index:false,follow:false}};
export default function Admin(){const enabled=process.env.NODE_ENV!=="production"||process.env.ADMIN_ENABLED==="true"||process.env.NEXT_PUBLIC_ADMIN_ENABLED==="true";return enabled?<AdminApp/>:<main className="disabled-admin"><h1>工作台未在生产环境开放</h1><p>这是预期的安全设置。请在本地启动 MediFlow 继续创作。</p></main>}
