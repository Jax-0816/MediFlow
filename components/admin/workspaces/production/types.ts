export type CalendarItem={
  id:string;
  title:string;
  date:string;
  channel:string;
  status:string;
  mediaType?:"article"|"video";
  videoProjectId?:string;
};

export type PlatformKey="wechat"|"xiaohongshu"|"zhihu";

export const platformLabels:Record<PlatformKey,string>={
  wechat:"公众号",
  xiaohongshu:"小红书",
  zhihu:"知乎",
};
