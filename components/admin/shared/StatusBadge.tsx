type StatusTone="neutral"|"success"|"warning"|"error";

export function StatusBadge({children,tone="neutral"}:{children:React.ReactNode;tone?:StatusTone}){
  return <span className={`admin-status-badge ${tone}`}>{children}</span>;
}
