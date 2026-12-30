import { useEffect, useRef, useState } from "react";
import { readTokenQr } from "@junkiri/core";
import { useI18n } from "@junkiri/i18n";
import s from "./volunteer.module.css";

// Reads a paper slip's QR with the phone camera, fully offline.
// Frames stay on the phone: nothing is stored, uploaded or logged.

type Read = (video: HTMLVideoElement, canvas: HTMLCanvasElement) => Promise<string | null>;
interface Detector { detect(source: CanvasImageSource): Promise<{ rawValue: string }[]> }
interface DetectorClass { new (o: { formats: string[] }): Detector; getSupportedFormats?: () => Promise<string[]> }

export const cameraSupported = () => typeof navigator !== "undefined" && !!navigator.mediaDevices?.getUserMedia;

// Android Chrome has a built-in QR reader. Elsewhere (iPhone Safari) a small
// decoder is loaded on first use; it is precached like every other chunk.
async function makeReader(): Promise<Read> {
  const Native = (globalThis as { BarcodeDetector?: DetectorClass }).BarcodeDetector;
  if (Native) {
    try {
      const formats = await Native.getSupportedFormats?.();
      if (!formats || formats.includes("qr_code")) {
        const d = new Native({ formats: ["qr_code"] });
        return async (video) => (await d.detect(video))[0]?.rawValue ?? null;
      }
    } catch { /* fall back to the decoder below */ }
  }
  const { default: jsQR } = await import("jsqr");
  return async (video, canvas) => {
    const w = video.videoWidth, h = video.videoHeight;
    if (!w || !h) return null;
    // A smaller frame decodes faster on a cheap phone and a slip fills it anyway.
    const scale = Math.min(1, 640 / Math.max(w, h));
    canvas.width = Math.round(w * scale);
    canvas.height = Math.round(h * scale);
    const g = canvas.getContext("2d", { willReadFrequently: true });
    if (!g) return null;
    g.drawImage(video, 0, 0, canvas.width, canvas.height);
    const img = g.getImageData(0, 0, canvas.width, canvas.height);
    return jsQR(img.data, img.width, img.height, { inversionAttempts: "dontInvert" })?.data ?? null;
  };
}

export function Scanner({ onCode, onClose }: { onCode: (code: string) => void; onClose: () => void }) {
  const { t } = useI18n();
  const video = useRef<HTMLVideoElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [problem, setProblem] = useState<"notOurs" | "noCamera" | null>(null);
  const done = useRef(onCode);
  done.current = onCode;

  useEffect(() => {
    let stopped = false;
    let stream: MediaStream | null = null;
    let timer = 0;
    void (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false });
        if (stopped) return;
        const v = video.current;
        if (!v) return;
        v.srcObject = stream;
        await v.play();
        const read = await makeReader();
        const tick = async () => {
          if (stopped || !video.current || !canvas.current) return;
          const text = await read(video.current, canvas.current).catch(() => null);
          if (stopped) return;
          if (text !== null) {
            const r = readTokenQr(text);
            // A damaged code goes to the form too, which says it has a typo.
            if (r) { done.current(r.ok ? r.code : text.slice(4)); return; }
            setProblem("notOurs");
          }
          timer = window.setTimeout(() => void tick(), 200);
        };
        void tick();
      } catch {
        if (!stopped) setProblem("noCamera");
      }
    })();
    return () => {
      stopped = true;
      window.clearTimeout(timer);
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, []);

  return (
    <div className={s.scanner}>
      <div className={s.scanView}>
        <video ref={video} className={s.scanVideo} playsInline muted aria-hidden="true" />
        <span className={s.scanFrame} aria-hidden="true" />
      </div>
      <canvas ref={canvas} hidden />
      <p className={s.scanHint} role="status">{problem ? t(problem === "notOurs" ? "vol.ho.notOurs" : "vol.ho.noCamera") : t("vol.ho.scanHint")}</p>
      <button type="button" className={s.noticeBtn} onClick={onClose}>{t("vol.ho.scanStop")}</button>
    </div>
  );
}
