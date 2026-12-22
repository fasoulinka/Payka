import type { ReactNode } from "react";
import { Cat } from "./Cat";
import { Icon } from "./Icon";
import { APP_NAME } from "@/lib/config";

export type Tone = "lime" | "blue" | "coral" | "lav" | "peach";

/** Coloured top area with a big title, and a white rounded sheet underneath. */
export function Screen({
  tone,
  title,
  kicker,
  sub,
  onBack,
  children,
}: {
  tone: Tone;
  title: ReactNode;
  kicker?: string;
  sub?: string;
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
                <Icon name="back" />
              </button>
            ) : (
              <span className="brand">
                <Cat mood="happy" className="mini" /> {APP_NAME}
              </span>
            )}
            {kicker && <span className="kicker">{kicker}</span>}
          </div>
          <h1 className="title">{title}</h1>
          {sub && <p className="sub">{sub}</p>}
        </header>
        <section className="sheet">{children}</section>
      </main>
    </div>
  );
}
