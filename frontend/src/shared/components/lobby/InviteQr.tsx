import { useMemo } from 'react';
import qrcode from 'qrcode-generator';

/**
 * Trace a QR code's dark modules as one SVG path, a 1×1 square per module.
 * @param url The link to encode.
 * @returns The path and the number of modules along each side.
 */
export function qrPath(url: string): { d: string; size: number } {
  const qr = qrcode(0, 'M');
  qr.addData(url);
  qr.make();
  const size = qr.getModuleCount();
  let d = '';
  for (let row = 0; row < size; row++) {
    for (let col = 0; col < size; col++) {
      if (qr.isDark(row, col)) d += `M${col} ${row}h1v1h-1z`;
    }
  }
  return { d, size };
}

/**
 * A QR code for a link, drawn as SVG with a quiet zone around it.
 * @param props The link to encode.
 * @returns QR code element.
 */
export function InviteQr({ url }: { url: string }) {
  const { d, size } = useMemo(() => qrPath(url), [url]);
  return (
    <svg className="invite-qr" viewBox={`-2 -2 ${size + 4} ${size + 4}`} role="img" aria-label="QR code for the join link" shapeRendering="crispEdges">
      <rect x={-2} y={-2} width={size + 4} height={size + 4} fill="#fff" />
      <path d={d} fill="#0f172a" />
    </svg>
  );
}
