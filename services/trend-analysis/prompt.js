export function buildTrendAnalysisPrompt(trend) {
  return [
    "你是一名AI行业趋势分析师。",
    "请根据热点信息完成趋势判断与内容机会分析。",
    "任务：",
    "1. 判断热点价值",
    "2. 分析用户关注原因",
    "3. 判断未来趋势",
    "4. 生成内容创作方向",
    "5. 输出推荐评分",
    "必须只返回 JSON 对象，格式如下：",
    '{"summary":"热点总结","reason":"为什么受到关注","trend":"未来趋势判断","audience":"目标用户","contentAngles":["内容方向1","内容方向2","内容方向3"],"score":90}',
    "",
    `热点标题：${trend.title}`,
    `热点内容：${trend.rawContent || "暂无"}`,
    `关键词：${Array.isArray(trend.keywords) ? trend.keywords.join(" / ") : trend.keywords || "暂无"}`,
    `热度评分：${trend.heatScore}`,
    `趋势方向：${trend.trendDirection}`,
    `来源：${trend.source}`,
  ].join("\n");
}
