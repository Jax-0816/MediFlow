import { describe,expect,it,vi } from "vitest";
import {
  createVersionedSaveQueue,
  getArticleReturnAction,
  persistThenApply,
  replaceAfterSuccessfulWrite,
} from "@/lib/admin/persistence";

describe("persistThenApply",()=>{
  it("applies a local update only after persistence succeeds",async()=>{
    let resolvePersist=()=>{};
    const persist=vi.fn(()=>new Promise<void>(resolve=>{
      resolvePersist=resolve;
    }));
    const apply=vi.fn();
    const saving=persistThenApply(persist,apply);

    expect(apply).not.toHaveBeenCalled();
    resolvePersist();
    await saving;

    expect(apply).toHaveBeenCalledOnce();
  });

  it("does not apply a local update when persistence rejects",async()=>{
    const persist=vi.fn(async()=>{
      throw new Error("保存失败");
    });
    const apply=vi.fn();

    await expect(persistThenApply(persist,apply)).rejects.toThrow("保存失败");

    expect(apply).not.toHaveBeenCalled();
  });
});

describe("production persistence regressions",()=>{
  const validArticle={
    title:"有效标题",
    slug:"valid-slug",
    summary:"这是一段长度足够的文章摘要内容",
    cover:"",
    category:"AI 电商",
    tags:["AI"],
    status:"draft",
    createdAt:"2026-07-24T00:00:00.000Z",
    updatedAt:"2026-07-24T00:00:00.000Z",
    publishedAt:"",
    seoTitle:"",
    seoDescription:"",
    body:"正文",
  };

  it("writes the validated destination before removing the superseded file",async()=>{
    expect(typeof replaceAfterSuccessfulWrite).toBe("function");
    const events:string[]=[];

    await replaceAfterSuccessfulWrite("new.md","old.md","new contents",{
      write:async(file,value)=>{events.push(`write:${file}:${value}`)},
      remove:async(file)=>{events.push(`remove:${file}`)},
    });

    expect(events).toEqual(["write:new.md:new contents","remove:old.md"]);
  });

  it("keeps the superseded file when writing the replacement fails",async()=>{
    expect(typeof replaceAfterSuccessfulWrite).toBe("function");
    const remove=vi.fn(async()=>{});

    await expect(replaceAfterSuccessfulWrite("new.md","old.md","new contents",{
      write:async()=>{throw new Error("disk full")},
      remove,
    })).rejects.toThrow("disk full");

    expect(remove).not.toHaveBeenCalled();
  });

  it("deduplicates timer and return flushes for the same editor version",async()=>{
    expect(typeof createVersionedSaveQueue).toBe("function");
    let release=()=>{};
    const persist=vi.fn((value:string)=>new Promise<string>(resolve=>{
      release=()=>resolve(value);
    }));
    const queue=createVersionedSaveQueue(persist);
    const read=()=>({version:1,value:"latest article"});

    const timerFlush=queue.flush(read);
    const returnFlush=queue.flush(read);
    await vi.waitFor(()=>expect(persist).toHaveBeenCalledOnce());
    release();

    await expect(timerFlush).resolves.toEqual({ok:true,value:"latest article"});
    await expect(returnFlush).resolves.toEqual({ok:true,value:"latest article"});
    expect(persist).toHaveBeenCalledOnce();
  });

  it("serializes a newer editor version behind the active save and passes forward its saved identity",async()=>{
    expect(typeof createVersionedSaveQueue).toBe("function");
    let releaseFirst=()=>{};
    const persist=vi.fn((value:string,previous:string|undefined)=>{
      if(!previous)return new Promise<string>(resolve=>{
        releaseFirst=()=>resolve("first-saved");
      });
      return Promise.resolve(`${previous}:${value}`);
    });
    const queue=createVersionedSaveQueue(persist);
    let version=1;
    let value="first draft";

    const first=queue.flush(()=>({version,value}));
    await vi.waitFor(()=>expect(persist).toHaveBeenCalledOnce());
    version=2;
    value="latest draft";
    const latest=queue.flush(()=>({version,value}));
    releaseFirst();

    await expect(first).resolves.toEqual({ok:true,value:"first-saved"});
    await expect(latest).resolves.toEqual({ok:true,value:"first-saved:latest draft"});
    expect(persist).toHaveBeenNthCalledWith(2,"latest draft","first-saved");
  });

  it("flushes valid existing articles, closes invalid new drafts, and blocks invalid existing articles",()=>{
    expect(typeof getArticleReturnAction).toBe("function");
    expect(getArticleReturnAction("valid-slug",validArticle)).toBe("flush");
    expect(getArticleReturnAction("",{...validArticle,slug:"",title:""})).toBe("close");
    expect(getArticleReturnAction("valid-slug",{...validArticle,title:""})).toBe("block");
  });
});
