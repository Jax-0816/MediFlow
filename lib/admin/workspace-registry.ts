export const workspaceIds=["intelligence","production","publishing","assets"] as const;

export type WorkspaceId=(typeof workspaceIds)[number];
export type WorkspaceRoute=`/admin/${WorkspaceId}`;

export type AdminWorkspace={
  id:WorkspaceId;
  route:WorkspaceRoute;
};

export const DEFAULT_WORKSPACE_ID:WorkspaceId="production";

export const ADMIN_WORKSPACES:readonly AdminWorkspace[]=workspaceIds.map(id=>({
  id,
  route:`/admin/${id}`,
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
