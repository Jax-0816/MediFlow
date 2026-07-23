export const workspaceIds=["intelligence","production","publishing","assets"] as const;

export type WorkspaceId=(typeof workspaceIds)[number];
export type WorkspaceRoute=`/admin/${WorkspaceId}`;

export type AdminWorkspace={
  id:WorkspaceId;
  route:WorkspaceRoute;
  label:string;
  eyebrow:string;
  description:string;
};

export const DEFAULT_WORKSPACE_ID:WorkspaceId="production";

const workspaceMetadata:Record<WorkspaceId,Omit<AdminWorkspace,"id"|"route">>={
  intelligence:{
    label:"智能情报",
    eyebrow:"INTELLIGENCE",
    description:"收集趋势信号，筛选值得进入生产的选题。",
  },
  production:{
    label:"内容生产",
    eyebrow:"PRODUCTION",
    description:"把选题推进为可审核、可发布的内容资产。",
  },
  publishing:{
    label:"发布运营",
    eyebrow:"PUBLISHING",
    description:"安排发布节奏，跟进各平台的内容状态。",
  },
  assets:{
    label:"资产中心",
    eyebrow:"ASSETS",
    description:"管理素材与 Skill 等可复用的仓库资产。",
  },
};

export const ADMIN_WORKSPACES:readonly AdminWorkspace[]=workspaceIds.map(id=>({
  id,
  route:`/admin/${id}`,
  ...workspaceMetadata[id],
}));

export function isWorkspaceId(value:unknown):value is WorkspaceId{
  return typeof value==="string"&&workspaceIds.includes(value as WorkspaceId);
}

export function resolveWorkspaceId(value:unknown):WorkspaceId{
  return isWorkspaceId(value)?value:DEFAULT_WORKSPACE_ID;
}

export function getWorkspace(value:unknown):AdminWorkspace{
  const id=resolveWorkspaceId(value);
  return ADMIN_WORKSPACES.find(workspace=>workspace.id===id)!;
}
