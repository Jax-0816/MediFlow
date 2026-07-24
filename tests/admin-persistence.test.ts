import { describe,expect,it,vi } from "vitest";
import { persistThenApply } from "@/lib/admin/persistence";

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
