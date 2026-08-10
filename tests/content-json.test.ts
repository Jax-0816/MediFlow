import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach,describe,expect,it,vi } from "vitest";

vi.mock("server-only",()=>({}),{virtual:true});

const originalCwd=process.cwd();
const roots:string[]=[];

async function makeRoot(){
  const root=await fs.mkdtemp(path.join(os.tmpdir(),"mediflow-content-json-"));
  roots.push(root);
  await fs.mkdir(path.join(root,"data"),{recursive:true});
  return root;
}

async function loadContentModule(root:string){
  vi.resetModules();
  process.chdir(root);
  return import("@/lib/content");
}

afterEach(async()=>{
  process.chdir(originalCwd);
  await Promise.all(roots.splice(0).map(root=>fs.rm(root,{recursive:true,force:true})));
  vi.resetModules();
});

describe("JSON content persistence",()=>{
  it("returns the fallback only when the JSON file does not exist",async()=>{
    const root=await makeRoot();
    const { readJson }=await loadContentModule(root);

    await expect(readJson("missing.json",[{id:"fallback"}])).resolves.toEqual([{id:"fallback"}]);
  });

  it("does not hide a corrupted JSON file behind the fallback",async()=>{
    const root=await makeRoot();
    await fs.writeFile(path.join(root,"data","broken.json"),"{ broken json","utf8");
    const { readJson }=await loadContentModule(root);

    await expect(readJson("broken.json",[])).rejects.toThrow();
  });
});
