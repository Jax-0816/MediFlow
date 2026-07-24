export type TrendAnalysis={
  summary:string;
  reason:string;
  trend:string;
  audience:string;
  contentAngles:string[];
  score:number;
};

export type Trend={
  id:string;
  title:string;
  source:string;
  keywords:string[];
  rawContent:string;
  heatScore:number;
  trendDirection:string;
  analysisResult:TrendAnalysis|null;
  status:string;
  createdAt:string;
  updatedAt:string;
};

export type RecommendedTopic={
  id:string;
  title:string;
  trendId:string;
  contentAngle:string;
  aiScore:number;
  status:string;
  createdAt:string;
};

export type CollectionSource={
  name:string;
  status:string;
  count:number;
  error?:string;
};

export type CollectionResult={
  collectedAt:string;
  collectedCount:number;
  addedCount:number;
  topicCount:number;
  sources:CollectionSource[];
  analysisErrors:{title:string;error:string}[];
  trends:Trend[];
  topics:RecommendedTopic[];
};

export type TrendAnalysisResponse={
  analysis:TrendAnalysis;
  topics:RecommendedTopic[];
};
