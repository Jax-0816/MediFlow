import { articleSchema } from "@/lib/schemas";

export async function persistThenApply<T>(persist:()=>Promise<T>,apply:()=>void):Promise<T>{
  const result=await persist();
  apply();
  return result;
}

export async function replaceAfterSuccessfulWrite(
  destination:string,
  superseded:string|undefined,
  value:string,
  operations:{
    write:(file:string,value:string)=>Promise<void>;
    remove:(file:string)=>Promise<void>;
  },
){
  await operations.write(destination,value);
  if(superseded&&superseded!==destination)await operations.remove(superseded);
}

export type SaveQueueResult<T>=
  |{ok:true;value:T}
  |{ok:false;error:unknown};

export type RevisionGuard={
  revision:number;
  isLatest:()=>boolean;
  commit:(apply:()=>void)=>boolean;
};

export type SerializedRevisionResult=
  |{ok:true;revision:number;latest:boolean}
  |{ok:false;revision:number;latest:boolean;error:unknown;recoveryError?:unknown};

export function createSerializedRevisionQueue<T>({
  persist,
  onLatestFailure,
}:{
  persist:(value:T,revision:number)=>Promise<void>;
  onLatestFailure?:(error:unknown,revision:RevisionGuard)=>Promise<void>|void;
}){
  let latestRevision=0;
  let tail:Promise<void>=Promise.resolve();

  return {
    enqueue(value:T):Promise<SerializedRevisionResult>{
      const revision=++latestRevision;
      const guard:RevisionGuard={
        revision,
        isLatest:()=>revision===latestRevision,
        commit(apply){
          if(!guard.isLatest())return false;
          apply();
          return true;
        },
      };
      const operation=tail.then(async():Promise<SerializedRevisionResult>=>{
        try{
          await persist(value,revision);
          return {ok:true,revision,latest:guard.isLatest()};
        }catch(error){
          if(guard.isLatest()&&onLatestFailure){
            try{
              await onLatestFailure(error,guard);
            }catch(recoveryError){
              return {ok:false,revision,latest:guard.isLatest(),error,recoveryError};
            }
          }
          return {ok:false,revision,latest:guard.isLatest(),error};
        }
      });
      tail=operation.then(()=>undefined);
      return operation;
    },
  };
}

export function createVersionedSaveQueue<T,R>(persist:(value:T,previous:R|undefined)=>Promise<R>){
  let tail:Promise<void>=Promise.resolve();
  let hasSavedValue=false;
  let savedVersion=-1;
  let savedValue:R;

  return {
    flush(read:()=>{version:number;value:T}):Promise<SaveQueueResult<R>>{
      const operation=tail.then(async()=>{
        const snapshot=read();
        if(hasSavedValue&&snapshot.version===savedVersion){
          return {ok:true as const,value:savedValue};
        }
        try{
          const value=await persist(snapshot.value,hasSavedValue?savedValue:undefined);
          savedVersion=snapshot.version;
          savedValue=value;
          hasSavedValue=true;
          return {ok:true as const,value};
        }catch(error){
          return {ok:false as const,error};
        }
      });
      tail=operation.then(()=>undefined);
      return operation;
    },
  };
}

export function getArticleReturnAction(originalSlug:string,input:unknown):"flush"|"close"|"block"{
  if(!originalSlug)return "close";
  return articleSchema.safeParse(input).success?"flush":"block";
}
