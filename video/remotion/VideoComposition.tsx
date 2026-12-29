import type { CSSProperties } from "react";
import {
  AbsoluteFill,
  Audio,
  Img,
  Sequence,
  staticFile,
  useCurrentFrame,
} from "remotion";
import type { VideoMotion, VideoProject, VideoScene } from "../../lib/schemas";

export type VideoCompositionProps = {
  project: VideoProject;
};

function clamp(value: number) {
  return Math.min(1, Math.max(0, value));
}

function format(value: number) {
  return String(Number(value.toFixed(4)));
}

export function getSceneOpacity(frame: number, durationInFrames: number) {
  const fadeFrames = Math.min(15, Math.max(1, Math.floor(durationInFrames / 4)));
  return clamp(Math.min(
    frame / fadeFrames,
    (durationInFrames - 1 - frame) / fadeFrames,
  ));
}

export function getSceneTransform(
  motion: VideoMotion,
  frame: number,
  durationInFrames: number,
) {
  const progress = clamp(frame / Math.max(1, durationInFrames - 1));
  let x = 0;
  let y = 0;
  let scale = 1.06;

  switch (motion) {
    case "push-in":
      scale = 1.03 + progress * 0.11;
      break;
    case "pull-out":
      scale = 1.14 - progress * 0.11;
      break;
    case "pan-left":
      x = 4 - progress * 8;
      scale = 1.08;
      break;
    case "pan-right":
      x = -4 + progress * 8;
      scale = 1.08;
      break;
    case "float":
      y = Math.sin(progress * Math.PI * 2) * 1.2;
      scale = 1.07;
      break;
    case "parallax":
      x = -2 + progress * 4;
      y = 1 - progress * 2;
      scale = 1.08 + progress * 0.03;
      break;
    case "hold":
      scale = 1.04;
      break;
  }

  return `translate3d(${format(x)}%, ${format(y)}%, 0) scale(${format(scale)})`;
}

function Scene({ scene }: { scene: VideoScene }) {
  const frame = useCurrentFrame();
  const imageStyle: CSSProperties = {
    width: "100%",
    height: "100%",
    objectFit: "cover",
    transform: getSceneTransform(scene.motion, frame, scene.durationFrames),
  };

  return (
    <AbsoluteFill
      style={{
        backgroundColor: "#171411",
        opacity: getSceneOpacity(frame, scene.durationFrames),
        overflow: "hidden",
      }}
    >
      <Img
        src={staticFile(`images/${scene.imageFile}`)}
        style={imageStyle}
      />
      <AbsoluteFill
        style={{
          background:
            "linear-gradient(180deg, rgba(16,13,10,0.04) 45%, rgba(16,13,10,0.78) 100%)",
        }}
      />
      <div
        style={{
          position: "absolute",
          left: 88,
          right: 88,
          bottom: 138,
          color: "#fffaf2",
          fontFamily: '"PingFang SC", "Noto Sans CJK SC", sans-serif',
          fontSize: 58,
          fontWeight: 650,
          lineHeight: 1.32,
          letterSpacing: "-0.02em",
          textAlign: "center",
          textShadow: "0 3px 18px rgba(0,0,0,0.65)",
          whiteSpace: "pre-wrap",
        }}
      >
        {scene.caption}
      </div>
    </AbsoluteFill>
  );
}

export function VideoComposition({ project }: VideoCompositionProps) {
  const timedScenes = [...project.scenes]
    .sort((a, b) => a.order - b.order)
    .reduce<Array<{ scene: VideoScene; from: number }>>((items, scene) => {
      const previous = items.at(-1);
      const from = previous
        ? previous.from + previous.scene.durationFrames
        : 0;
      return [...items, { scene, from }];
    }, []);

  return (
    <AbsoluteFill style={{ backgroundColor: "#171411" }}>
      {timedScenes
        .map(({ scene, from }) => {
          return (
            <Sequence
              key={scene.id}
              from={from}
              durationInFrames={scene.durationFrames}
              premountFor={project.fps}
            >
              <Scene scene={scene} />
            </Sequence>
          );
        })}
      {project.bgmFile ? (
        <Audio
          src={staticFile(`audio/${project.bgmFile}`)}
          volume={0.12}
          loop
        />
      ) : null}
      {project.narrationFile ? (
        <Audio
          src={staticFile(`audio/${project.narrationFile}`)}
          volume={0.95}
        />
      ) : null}
    </AbsoluteFill>
  );
}
