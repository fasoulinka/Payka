import type { ReactNode } from "react";
import { Cat } from "./Cat";
import { APP_NAME } from "@/lib/config";

export type Tone = "lime" | "blue" | "coral" | "lav" | "peach";

/** Coloured top area with a big title, and a white rounded sheet underneath. */
export function Screen({
  tone,
  title,
  kicker,
  onBack,
  children,
}: {
  tone: Tone;
  title: ReactNode;
  kicker?: string;
  onBack?: () => void;
  children: ReactNode;
}) {
  return (
    <div className={`bg tone-${tone}`}>
      <main className="screen">
        <header className="top">
          <div className="brandrow">
            {onBack ? (
              <button className="back" onClick={onBack} aria-label="Back">
                ←
              </button>
            ) : (
              <span className="brand">
                <Cat mood="happy" className="mini" /> {APP_NAME}
              </span>
            )}
            {kicker && <span className="kicker">{kicker}</span>}
          </div>
          <h1 className="title">{title}</h1>
        </header>
        <section className="sheet">{children}</section>
      </main>
    </div>
  );
}
