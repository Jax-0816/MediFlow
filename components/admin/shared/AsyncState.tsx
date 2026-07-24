import { CircleAlert,Loader2 } from "lucide-react";

export function LoadingState({label}:{label:string}){
  return <section className="admin-empty-state" role="status" aria-live="polite">
    <Loader2 className="spin" aria-hidden="true"/>
    <h2>{label}</h2>
  </section>;
}

export function LoadErrorState({message,onRetry}:{message:string;onRetry:()=>void}){
  return <section className="admin-empty-state" role="alert" aria-live="assertive">
    <CircleAlert aria-hidden="true"/>
    <h2>工作区加载失败</h2>
    <p>{message}</p>
    <button className="admin-primary" type="button" onClick={onRetry}>重新加载</button>
  </section>;
}
