import qrcode from "qrcode-generator";
import { tokenQrText } from "@junkiri/core";
import s from "./palika.module.css";

// The slip's QR: the token code only (see tokenQrText). Medium error correction
// survives a fold or a smudge. Always dark on light, in night mode too:
// many phone scanners cannot read an inverted code.
export function TokenQr({ code, label, size = 96 }: { code: string; label: string; size?: number }) {
  const qr = qrcode(0, "M");
  qr.addData(tokenQrText(code), "Alphanumeric");
  qr.make();
  const count = qr.getModuleCount();
  const quiet = 4;
  let d = "";
  for (let r = 0; r < count; r++) for (let c = 0; c < count; c++) if (qr.isDark(r, c)) d += `M${c + quiet} ${r + quiet}h1v1h-1z`;
  const box = count + quiet * 2;
  return (
    <svg className={s.qr} role="img" aria-label={label} width={size} height={size} viewBox={`0 0 ${box} ${box}`} shapeRendering="crispEdges">
      <rect width={box} height={box} />
      <path d={d} />
    </svg>
  );
}
