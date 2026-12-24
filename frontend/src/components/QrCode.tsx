import { useMemo } from 'react';
import { createQrMatrix } from '../utils/qr';

export function QrCode({ value }: { value: string }) {
  const matrix = useMemo(() => createQrMatrix(value), [value]);
  const path = matrix.flatMap((row, y) => row.flatMap((dark, x) => dark ? [`M${x + 2} ${y + 2}h1v1h-1z`] : [])).join('');
  return <svg className="qr-code" viewBox="0 0 41 41" role="img" aria-label="Scan to open the public project board" shapeRendering="crispEdges">
    <title>Scan to open the public project board</title><rect x="0" y="0" width="41" height="41" fill="#fff"/><path d={path} fill="#142d29"/>
  </svg>;
}
