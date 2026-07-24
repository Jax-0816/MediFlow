"use client";

import { useState } from "react";
import { FolderOpen } from "lucide-react";
import { PageTitle } from "@/components/admin/shared/PageTitle";
import { jsonFetch } from "@/lib/admin/api-client";

export function MediaLibrary(){
  const [message,setMessage]=useState("");

  async function upload(event:React.ChangeEvent<HTMLInputElement>){
    const file=event.target.files?.[0];
    if(!file)return;

    const form=new FormData();
    form.append("file",file);
    try{
      const data=await jsonFetch<{path:string}>("/api/admin/upload",{
        method:"POST",
        body:form,
      });
      setMessage(`已保存：${data.path}`);
    }catch(cause){
      setMessage(cause instanceof Error?cause.message:"上传失败");
    }
  }

  return <>
    <PageTitle eyebrow="MEDIA LIBRARY" title="素材库" copy="图片和附件都保存在仓库中，换电脑也不会丢。"/>
    <label className="upload-zone">
      <FolderOpen/>
      <b>上传封面或附件</b>
      <span>支持 JPG、PNG、WebP、GIF、PDF，单个文件不超过 8MB</span>
      <input type="file" accept="image/jpeg,image/png,image/webp,image/gif,application/pdf" onChange={upload}/>
    </label>
    {message&&<p className="upload-message" role="status">{message}</p>}
  </>;
}
