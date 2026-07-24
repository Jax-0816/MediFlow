export async function jsonFetch<T>(url:string,options?:RequestInit):Promise<T>{
  const response=await fetch(url,options);
  const data:unknown=await response.json().catch(()=>({}));

  if(!response.ok){
    const message=typeof data==="object"&&data!==null&&"error" in data&&typeof data.error==="string"
      ?data.error
      :"请求失败";
    throw new Error(message);
  }

  return data as T;
}
