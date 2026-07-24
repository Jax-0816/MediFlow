import { ADMIN_WORKSPACES,DEFAULT_WORKSPACE_ID,resolveWorkspaceId,type WorkspaceId } from "./workspace-registry";

export const LAST_WORKSPACE_STORAGE_KEY="mediflow:last-workspace";

export type StorageLike={
  getItem(key:string):string|null;
  setItem(key:string,value:string):void;
};

function browserStorage():StorageLike|undefined{
  if(typeof window==="undefined")return undefined;
  try{return window.localStorage}catch{return undefined}
}

export function readLastWorkspace(storage:StorageLike|undefined=browserStorage()):WorkspaceId{
  try{return resolveWorkspaceId(storage?.getItem(LAST_WORKSPACE_STORAGE_KEY))}catch{return DEFAULT_WORKSPACE_ID}
}

export function saveLastWorkspace(value:unknown,storage:StorageLike|undefined=browserStorage()):WorkspaceId{
  const workspaceId=resolveWorkspaceId(value);
  try{storage?.setItem(LAST_WORKSPACE_STORAGE_KEY,workspaceId)}catch{}
  return workspaceId;
}

export function resolveWorkspaceIdFromPathname(pathname:string):WorkspaceId|null{
  return ADMIN_WORKSPACES.find(workspace=>pathname===workspace.route||pathname.startsWith(`${workspace.route}/`))?.id??null;
}
