import { CAT_H, CAT_W, catPixels, type Accessory, type Mood } from "@/lib/cat";

const LABELS: Record<Mood, string> = {
  happy: "A happy orange pixel cat",
  thinking: "An orange pixel cat thinking",
  sad: "A sad orange pixel cat with a tear",
  sleepy: "A sleepy orange pixel cat",
  money: "An orange pixel cat with gold coin eyes",
};

export function Cat({ mood, accessory, className = "" }: { mood: Mood; accessory?: Accessory; className?: string }) {
  return (
    <svg
      className={`cat ${className}`}
      viewBox={`0 0 ${CAT_W} ${CAT_H}`}
      shapeRendering="crispEdges"
      role="img"
      aria-label={LABELS[mood]}
    >
      {catPixels(mood, accessory).map((p) => (
        <rect key={`${p.x}-${p.y}`} x={p.x} y={p.y} width={1.02} height={1.02} fill={p.fill} />
      ))}
    </svg>
  );
}

/** The mascot, floating on its own (no box). `tone` is kept so call sites stay simple. */
export function MascotFrame({ mood }: { mood: Mood; tone?: "blue" | "lime" | "coral" | "lav" | "peach" }) {
  return (
    <div className="frame">
      <Cat mood={mood} className="bob" />
    </div>
  );
}
