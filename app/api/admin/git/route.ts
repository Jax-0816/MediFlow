import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { requireAuth } from "@/lib/auth";

const exec=promisify(execFile);

const generatedPathPrefixes=[
  "content/articles/posts/",
  "data/video-projects/",
  "graphify-out/",
];

const generatedPaths=new Set([
  "data/topics.json",
  "data/trend-collections.json",
  "data/trends.json",
]);

function normalizeStatusPath(line:string){
  const rawPath=line.slice(3).trim();
  const renamedPath=rawPath.includes(" -> ")?rawPath.split(" -> ").at(-1) ?? rawPath:rawPath;
  return renamedPath.replace(/^"|"$/g,"");
}

function isGeneratedPath(filePath:string){
  return generatedPaths.has(filePath)||generatedPathPrefixes.some(prefix=>filePath.startsWith(prefix));
}

export async function GET(){
  const checkedAt=new Date().toISOString();
  try{
    await requireAuth();
  }catch{
    return Response.json({error:"登录已过期"},{status:401});
  }
  try{
    const {stdout}=await exec("git",["status","--porcelain","--untracked-files=all"],{cwd:process.cwd(),timeout:3000});
    const lines=stdout.trim()?stdout.trimEnd().split("\n"):[];
    const generatedCount=lines.filter(line=>isGeneratedPath(normalizeStatusPath(line))).length;
    const syncableCount=lines.length-generatedCount;
    return Response.json({
      dirty:syncableCount>0,
      count:syncableCount,
      syncableCount,
      generatedCount,
      totalCount:lines.length,
      checkedAt,
    });
  }catch{
    return Response.json({dirty:false,count:0,syncableCount:0,generatedCount:0,totalCount:0,checkedAt,error:"Git 状态读取失败"});
  }
}
