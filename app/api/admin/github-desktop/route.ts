import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { requireAuth } from "@/lib/auth";

const exec=promisify(execFile);
async function gitRemote(){
  try{
    const {stdout}=await exec("git",["remote","get-url","origin"],{cwd:process.cwd(),timeout:2000});
    return stdout.trim().replace(/^git@github\.com:/,"https://github.com/").replace(/\.git$/,"");
  }catch{return ""}
}
async function tryOpen(args:string[]){
  await exec("open",args,{timeout:3000});
}

export async function POST(){
  try{
    await requireAuth();
    if(process.platform!=="darwin")return Response.json({error:"当前系统不支持自动打开 GitHub Desktop"},{status:400});
    const remote=await gitRemote();
    const attempts:string[][]=[
      ["-b","com.github.GitHubClient",process.cwd()],
      ["-a","GitHub Desktop",process.cwd()],
      ...(remote?[[`x-github-client://openRepo/${remote}`]]:[]),
      ...(remote?[[`github-mac://openRepo/${remote}`]]:[]),
    ];
    for(const args of attempts){
      try{await tryOpen(args);return Response.json({ok:true})}catch{}
    }
    return Response.json({error:"无法打开 GitHub Desktop，请确认已安装并手动打开当前仓库。"},{status:400});
  }catch(e){
    if(e instanceof Error&&e.message==="UNAUTHORIZED")return Response.json({error:"登录已过期"},{status:401});
    return Response.json({error:"无法打开 GitHub Desktop，请确认已安装并手动打开当前仓库。"},{status:400});
  }
}
