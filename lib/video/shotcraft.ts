import type { VideoMotion } from "../schemas";

export type ShotRecipeSelection = {
  recipe: string;
  motion: VideoMotion;
  reference: string;
};

const FALLBACK_RECIPES: readonly ShotRecipeSelection[] = [
  {
    recipe: "slow-push-in",
    motion: "push-in",
    reference: "video-shotcraft:cinematic-slow-zoom",
  },
  {
    recipe: "gentle-pan-left",
    motion: "pan-left",
    reference: "video-shotcraft:detail-pan",
  },
  {
    recipe: "gentle-pan-right",
    motion: "pan-right",
    reference: "video-shotcraft:detail-pan",
  },
  {
    recipe: "editorial-float",
    motion: "float",
    reference: "video-shotcraft:editorial-float",
  },
];

export function selectShotRecipe(
  scene: Pick<{ caption: string; narration: string }, "caption" | "narration">,
  index: number,
): ShotRecipeSelection {
  const intent = `${scene.caption} ${scene.narration}`.toLowerCase();
  if (/(首页|主界面|核心功能|亮相|揭晓|聚焦)/u.test(intent)) {
    return {
      recipe: "hero-push-in",
      motion: "push-in",
      reference: "video-shotcraft:hero-product-reveal",
    };
  }
  if (/(对比|差异|左右|之前|之后)/u.test(intent)) {
    return {
      recipe: "comparison-pan",
      motion: "pan-right",
      reference: "video-shotcraft:split-screen-comparison",
    };
  }
  const normalizedIndex = ((Math.trunc(index) % FALLBACK_RECIPES.length) + FALLBACK_RECIPES.length)
    % FALLBACK_RECIPES.length;
  return { ...FALLBACK_RECIPES[normalizedIndex] };
}
