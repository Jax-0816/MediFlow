export async function collectProductHunt() {
  const token = process.env.PRODUCT_HUNT_TOKEN;
  if (!token) {
    return { skipped: true, reason: "未配置 PRODUCT_HUNT_TOKEN", items: [] };
  }
  const response = await fetch("https://api.producthunt.com/v2/api/graphql", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
    body: JSON.stringify({
      query: "{ posts(first: 10, order: RANKING) { edges { node { name tagline url topics { edges { node { name } } } } } } }",
    }),
  });
  if (!response.ok) return [];
  const data = await response.json();
  return (data.data?.posts?.edges || []).map((edge) => {
    const node = edge.node || {};
    const topics = (node.topics?.edges || []).map((item) => item.node?.name).filter(Boolean);
    return {
      title: `Product Hunt：${node.name}`,
      source: "Product Hunt",
      keywords: ["Product Hunt", ...topics].slice(0, 8),
      rawContent: node.tagline || "Product Hunt 热门产品。",
      sourceUrl: node.url || "",
    };
  }).filter((item) => item.title !== "Product Hunt：undefined");
}
