export function PageTitle({eyebrow,title,copy,action}:{eyebrow:string;title:string;copy:string;action?:React.ReactNode}){
  return <div className="admin-title">
    <div>
      <span>{eyebrow}</span>
      <h1>{title}</h1>
      <p>{copy}</p>
    </div>
    {action}
  </div>;
}
