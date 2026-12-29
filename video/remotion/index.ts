import React from "react";
import { Composition, registerRoot } from "remotion";
import type { VideoProject } from "../../lib/schemas";
import {
  VideoComposition,
  type VideoCompositionProps,
} from "./VideoComposition";

const timestamp = "2026-07-30T00:00:00.000Z";
const defaultProject: VideoProject = {
  id: "preview-video",
  articleSlug: "preview-article",
  articleTitle: "MediFlow 视频预览",
  title: "MediFlow 视频预览",
  aspectRatio: "9:16",
  width: 1080,
  height: 1920,
  fps: 30,
  status: "storyboard",
  styleDirection: "温暖、克制的纪实电影感",
  scenes: Array.from({ length: 6 }, (_, index) => ({
    id: `scene-${index + 1}`,
    order: index + 1,
    caption: `第 ${index + 1} 幕`,
    narration: "",
    imagePrompt: `第 ${index + 1} 幕竖屏画面`,
    imageFile: `scene-${index + 1}.jpg`,
    durationFrames: 150,
    shotRecipe: "slow-push-in",
    motion: "push-in",
  })),
  narrationFile: "",
  bgmFile: "",
  outputFile: "",
  error: "",
  createdAt: timestamp,
  updatedAt: timestamp,
};

type RootCompositionProps = {
  id: string;
  component: React.ComponentType<VideoCompositionProps>;
  width: number;
  height: number;
  fps: number;
  durationInFrames: number;
  defaultProps: VideoCompositionProps;
  calculateMetadata: (options: { props: VideoCompositionProps }) => {
    durationInFrames: number;
    width: number;
    height: number;
    fps: number;
  };
};

const TypedComposition = Composition as unknown as React.ComponentType<RootCompositionProps>;

function RemotionRoot() {
  return React.createElement(TypedComposition, {
    id: "MediFlowVideo",
    component: VideoComposition,
    width: 1080,
    height: 1920,
    fps: 30,
    durationInFrames: 900,
    defaultProps: { project: defaultProject },
    calculateMetadata: ({ props }: { props: VideoCompositionProps }) => ({
        durationInFrames: props.project.scenes.reduce(
          (total, scene) => total + scene.durationFrames,
          0,
        ),
        width: props.project.width,
        height: props.project.height,
        fps: props.project.fps,
      }),
  });
}

registerRoot(RemotionRoot);
