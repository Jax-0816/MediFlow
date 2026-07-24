export async function persistThenApply<T>(persist:()=>Promise<T>,apply:()=>void):Promise<T>{
  const result=await persist();
  apply();
  return result;
}
