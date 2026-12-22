"use client";

import { useT } from "@/lib/i18n";

import { useEffect, useRef, useState } from "react";
import { Cat } from "./Cat";
import { Icon } from "./Icon";

/** Full-screen live camera. The cat sleeps until the camera is on, then opens its eyes. */
export function CameraView({
  onShot,
  onClose,
  onFile,
}: {
  onShot: (dataUrl: string) => void;
  onClose: () => void;
  onFile: (file: File | undefined) => void;
}) {
  const t = useT();
  const video = useRef<HTMLVideoElement>(null);
  const [state, setState] = useState<"starting" | "live" | "error">("starting");
  const [flash, setFlash] = useState(false);

  useEffect(() => {
    let stream: MediaStream | null = null;
    let dead = false;
    (async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error("no camera api");
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1440 } },
          audio: false,
        });
        if (dead) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        const v = video.current;
        if (!v) return;
        v.srcObject = stream;
        await v.play();
        setState("live");
      } catch {
        if (!dead) setState("error");
      }
    })();
    return () => {
      dead = true;
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  function shoot() {
    const v = video.current;
    if (!v || !v.videoWidth) return;
    const sc = Math.min(1, 1280 / Math.max(v.videoWidth, v.videoHeight));
    const c = document.createElement("canvas");
    c.width = Math.round(v.videoWidth * sc);
    c.height = Math.round(v.videoHeight * sc);
    c.getContext("2d")?.drawImage(v, 0, 0, c.width, c.height);
    setFlash(true);
    const url = c.toDataURL("image/jpeg", 0.78);
    setTimeout(() => onShot(url), 140);
  }

  return (
    <div className="cam">
      <video ref={video} className="camvideo" playsInline muted autoPlay />
      {flash && <div className="camflash" />}
      <div className="camtop">
        <button className="camicon" onClick={onClose} aria-label={t("Close camera")}>
          <Icon name="x" />
        </button>
        <div className={`camcat ${state === "live" ? "awake" : ""}`}>
          <Cat mood={state === "live" ? "happy" : "sleepy"} className="bob" />
        </div>
        <span className="camicon ghosty" />
      </div>
      {state === "live" && <div className="camguide" aria-hidden="true" />}
      {state === "error" && (
        <div className="camerr">
          <p>{t("I can't open the camera here. You can still take a photo with your phone's camera app.")}</p>
          <label className="btn big">
            <Icon name="camera" /> {t("Take a photo")}
            <input className="hidden" type="file" accept="image/*" capture="environment" onChange={(e) => onFile(e.target.files?.[0])} />
          </label>
        </div>
      )}
      <div className="cambar">
        <label className="camicon" aria-label={t("Choose from gallery")}>
          <Icon name="image" />
          <input className="hidden" type="file" accept="image/*" onChange={(e) => onFile(e.target.files?.[0])} />
        </label>
        <button className="shutter" onClick={shoot} disabled={state !== "live"} aria-label={t("Take photo")} />
        <span className="camicon ghosty" />
      </div>
      <p className="camhint">{state === "live" ? t("Fit the whole receipt in the frame") : state === "starting" ? t("Waking the cat…") : ""}</p>
    </div>
  );
}
