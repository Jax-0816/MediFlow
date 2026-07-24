import { CircleDashed } from "lucide-react";

export function EmptyState({title,copy,action}:{title:string;copy:string;action?:React.ReactNode}){
  return <section className="admin-empty-state">
    <CircleDashed aria-hidden="true"/>
    <h2>{title}</h2>
    <p>{copy}</p>
    {action}
  </section>;
}
