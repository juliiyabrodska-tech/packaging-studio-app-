import { LAYOUT_CONFIG, PackagingSpecs } from '../types';
import { formatNum } from './validation';

export interface DielineLine {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  layer: 'CUT' | 'CREASE' | 'PERFORATION' | 'BLEED';
}

export interface DielinePath {
  d: string;
  layer: 'CUT' | 'CREASE' | 'PERFORATION' | 'BLEED';
}

export interface DielineCircle {
  cx: number;
  cy: number;
  r: number;
  layer: 'CUT' | 'CAN_FOOTPRINT';
  label?: string;
}

export interface DielineGeometry {
  title: string;
  totalWidthCm: number;
  totalHeightCm: number;
  scale: number;
  originX: number;
  originY: number;
  lines: DielineLine[];
  paths: DielinePath[];
  circles: DielineCircle[];
  bleedRect: { x: number; y: number; width: number; height: number };
  safeRect: { x: number; y: number; width: number; height: number };
  gluePolygonPoints: string;
  panelLabels: { x: number; y: number; text: string }[];
  dimensions: {
    x1: number;
    y1: number;
    x2: number;
    y2: number;
    label: string;
    vertical?: boolean;
  }[];
  /** Coordinates in real centimeters (for accurate DXF output) */
  dxfEntitiesCm: {
    lines: { x1: number; y1: number; x2: number; y2: number; layer: 'CUT' | 'CREASE' | 'PERFORATION' | 'BLEED' }[];
    circles: { cx: number; cy: number; r: number; layer: 'CUT' | 'CAN_FOOTPRINT' }[];
  };
}

export function buildDielineGeometry(specs: PackagingSpecs): DielineGeometry {
  const {
    packagingType,
    packLayout,
    canDiameter,
    cartonLength: L,
    cartonWidth: W,
    cartonHeight: H,
    glueFlapWidth: G,
    bleedMm,
    fingerHoles,
    tearPerforation,
  } = specs;

  const { cols, rows } = LAYOUT_CONFIG[packLayout] || LAYOUT_CONFIG['2x2'];
  const bleedCm = (bleedMm || 3) / 10;
  const safeInsetCm = 0.3;

  const lines: DielineLine[] = [];
  const paths: DielinePath[] = [];
  const circles: DielineCircle[] = [];
  const panelLabels: { x: number; y: number; text: string }[] = [];
  const dimensions: DielineGeometry['dimensions'] = [];
  const dxfLines: DielineGeometry['dxfEntitiesCm']['lines'] = [];
  const dxfCircles: DielineGeometry['dxfEntitiesCm']['circles'] = [];

  if (packagingType === 'closed_box_2x2') {
    const flapDepthCm = Math.max(1.8, Math.min(L, W) * 0.68);
    const totalWidthCm = G + L + W + L + W;
    const totalHeightCm = H + flapDepthCm * 2 + 1.4;
    const scale = Math.min(600 / totalWidthCm, 330 / totalHeightCm);

    const startX = 400 - (totalWidthCm * scale) / 2;
    const startY = 248 - (H * scale) / 2;

    const gPx = G * scale;
    const lPx = L * scale;
    const wPx = W * scale;
    const hPx = H * scale;
    const flapPx = flapDepthCm * scale;

    const x0 = startX;
    const x1 = x0 + gPx;
    const x2 = x1 + lPx;
    const x3 = x2 + wPx;
    const x4 = x3 + lPx;
    const xEnd = x4 + wPx;
    const yT = startY;
    const yB = startY + hPx;

    // Crease lines
    lines.push(
      { x1: x1, y1: yT, x2: xEnd, y2: yT, layer: 'CREASE' },
      { x1: x1, y1: yB, x2: xEnd, y2: yB, layer: 'CREASE' },
      { x1: x1, y1: yT, x2: x1, y2: yB, layer: 'CREASE' },
      { x1: x2, y1: yT, x2: x2, y2: yB, layer: 'CREASE' },
      { x1: x3, y1: yT, x2: x3, y2: yB, layer: 'CREASE' },
      { x1: x4, y1: yT, x2: x4, y2: yB, layer: 'CREASE' }
    );

    dxfLines.push(
      { x1: G, y1: flapDepthCm, x2: totalWidthCm, y2: flapDepthCm, layer: 'CREASE' },
      { x1: G, y1: flapDepthCm + H, x2: totalWidthCm, y2: flapDepthCm + H, layer: 'CREASE' },
      { x1: G, y1: flapDepthCm, x2: G, y2: flapDepthCm + H, layer: 'CREASE' },
      { x1: G + L, y1: flapDepthCm, x2: G + L, y2: flapDepthCm + H, layer: 'CREASE' },
      { x1: G + L + W, y1: flapDepthCm, x2: G + L + W, y2: flapDepthCm + H, layer: 'CREASE' },
      { x1: G + L * 2 + W, y1: flapDepthCm, x2: G + L * 2 + W, y2: flapDepthCm + H, layer: 'CREASE' }
    );

    // Optional tear perforation strip
    if (tearPerforation) {
      lines.push({
        x1: x1 + 4,
        y1: yT + hPx * 0.22,
        x2: xEnd - 4,
        y2: yT + hPx * 0.22,
        layer: 'PERFORATION',
      });
      dxfLines.push({
        x1: G,
        y1: flapDepthCm + H * 0.22,
        x2: totalWidthCm,
        y2: flapDepthCm + H * 0.22,
        layer: 'PERFORATION',
      });
    }

    // Cut outlines
    const glueInset = Math.min(12, hPx * 0.12);
    paths.push(
      { d: `M ${x0},${yT + glueInset} L ${x1},${yT}`, layer: 'CUT' },
      { d: `M ${x0},${yT + glueInset} L ${x0},${yB - glueInset} L ${x1},${yB}`, layer: 'CUT' },
      // Top tuck flap panel 1
      {
        d: `M ${x1},${yT} L ${x1 + 6},${yT - flapPx} A 8,8 0 0,1 ${x1 + 14},${yT - flapPx - 5} L ${x2 - 14},${yT - flapPx - 5} A 8,8 0 0,1 ${x2 - 6},${yT - flapPx} L ${x2},${yT}`,
        layer: 'CUT',
      },
      // Bottom tuck flap panel 1
      {
        d: `M ${x1},${yB} L ${x1 + 6},${yB + flapPx} A 8,8 0 0,0 ${x1 + 14},${yB + flapPx + 5} L ${x2 - 14},${yB + flapPx + 5} A 8,8 0 0,0 ${x2 - 6},${yB + flapPx} L ${x2},${yB}`,
        layer: 'CUT',
      },
      // Dust flaps panel 2
      { d: `M ${x2},${yT} L ${x2 + 8},${yT - flapPx * 0.72} L ${x3 - 8},${yT - flapPx * 0.72} L ${x3},${yT}`, layer: 'CUT' },
      { d: `M ${x2},${yB} L ${x2 + 8},${yB + flapPx * 0.72} L ${x3 - 8},${yB + flapPx * 0.72} L ${x3},${yB}`, layer: 'CUT' },
      // Top & bottom flaps panel 3
      {
        d: `M ${x3},${yT} L ${x3 + 6},${yT - flapPx} A 8,8 0 0,1 ${x3 + 14},${yT - flapPx - 5} L ${x4 - 14},${yT - flapPx - 5} A 8,8 0 0,1 ${x4 - 6},${yT - flapPx} L ${x4},${yT}`,
        layer: 'CUT',
      },
      {
        d: `M ${x3},${yB} L ${x3 + 6},${yB + flapPx} A 8,8 0 0,0 ${x3 + 14},${yB + flapPx + 5} L ${x4 - 14},${yB + flapPx + 5} A 8,8 0 0,0 ${x4 - 6},${yB + flapPx} L ${x4},${yB}`,
        layer: 'CUT',
      },
      // Dust flaps panel 4 + right edge
      { d: `M ${x4},${yT} L ${x4 + 8},${yT - flapPx * 0.72} L ${xEnd - 8},${yT - flapPx * 0.72} L ${xEnd},${yT}`, layer: 'CUT' },
      { d: `M ${xEnd},${yT} L ${xEnd},${yB}`, layer: 'CUT' },
      { d: `M ${x4},${yB} L ${x4 + 8},${yB + flapPx * 0.72} L ${xEnd - 8},${yB + flapPx * 0.72} L ${xEnd},${yB}`, layer: 'CUT' }
    );

    // DXF cut lines
    dxfLines.push(
      { x1: 0, y1: flapDepthCm + 0.8, x2: G, y2: flapDepthCm, layer: 'CUT' },
      { x1: 0, y1: flapDepthCm + 0.8, x2: 0, y2: flapDepthCm + H - 0.8, layer: 'CUT' },
      { x1: 0, y1: flapDepthCm + H - 0.8, x2: G, y2: flapDepthCm + H, layer: 'CUT' },
      { x1: G, y1: flapDepthCm, x2: G, y2: 0, layer: 'CUT' },
      { x1: G, y1: 0, x2: G + L, y2: 0, layer: 'CUT' },
      { x1: G + L, y1: 0, x2: G + L, y2: flapDepthCm, layer: 'CUT' },
      { x1: G + L, y1: flapDepthCm, x2: G + L + W, y2: flapDepthCm * 0.28, layer: 'CUT' },
      { x1: G + L + W, y1: flapDepthCm * 0.28, x2: G + L + W, y2: flapDepthCm, layer: 'CUT' },
      { x1: G + L + W, y1: flapDepthCm, x2: G + L + W, y2: 0, layer: 'CUT' },
      { x1: G + L + W, y1: 0, x2: G + L * 2 + W, y2: 0, layer: 'CUT' },
      { x1: G + L * 2 + W, y1: 0, x2: G + L * 2 + W, y2: flapDepthCm, layer: 'CUT' },
      { x1: totalWidthCm, y1: flapDepthCm, x2: totalWidthCm, y2: flapDepthCm + H, layer: 'CUT' },
      { x1: G, y1: flapDepthCm + H, x2: G, y2: flapDepthCm * 2 + H, layer: 'CUT' },
      { x1: G, y1: flapDepthCm * 2 + H, x2: G + L, y2: flapDepthCm * 2 + H, layer: 'CUT' },
      { x1: G + L, y1: flapDepthCm * 2 + H, x2: G + L, y2: flapDepthCm + H, layer: 'CUT' }
    );

    // Can footprints inside Panel 1 & Panel 3 (and 3x3 grid)
    for (let c = 0; c < cols; c++) {
      const cxPx = x1 + ((c + 0.5) / cols) * lPx;
      const cxPx3 = x3 + ((c + 0.5) / cols) * lPx;
      const rPx = Math.min(canDiameter * 0.48 * scale, (lPx / cols) * 0.45);
      const rCm = canDiameter / 2;
      const cxCm1 = G + ((c + 0.5) / cols) * L;
      const cxCm3 = G + L + W + ((c + 0.5) / cols) * L;

      if (rows === 3) {
        // Row 1 (top of Panel 1: C1..C3)
        circles.push({ cx: cxPx, cy: yT + hPx * 0.35, r: rPx, layer: 'CAN_FOOTPRINT', label: `C${c + 1}` });
        dxfCircles.push({ cx: cxCm1, cy: flapDepthCm + H * 0.35, r: rCm, layer: 'CAN_FOOTPRINT' });

        // Row 2 (Panel 3: C4..C6)
        circles.push({ cx: cxPx3, cy: yT + hPx * 0.50, r: rPx, layer: 'CAN_FOOTPRINT', label: `C${cols + c + 1}` });
        dxfCircles.push({ cx: cxCm3, cy: flapDepthCm + H * 0.50, r: rCm, layer: 'CAN_FOOTPRINT' });

        // Row 3 (bottom of Panel 1: C7..C9)
        circles.push({ cx: cxPx, cy: yT + hPx * 0.68, r: rPx, layer: 'CAN_FOOTPRINT', label: `C${cols * 2 + c + 1}` });
        dxfCircles.push({ cx: cxCm1, cy: flapDepthCm + H * 0.68, r: rCm, layer: 'CAN_FOOTPRINT' });
      } else {
        // Standard 1-row or 2-row (1x2, 1x3, 2x2, 2x3)
        circles.push({ cx: cxPx, cy: yT + hPx * 0.55, r: rPx, layer: 'CAN_FOOTPRINT', label: `C${c + 1}` });
        dxfCircles.push({ cx: cxCm1, cy: flapDepthCm + H * 0.55, r: rCm, layer: 'CAN_FOOTPRINT' });

        if (rows > 1) {
          circles.push({ cx: cxPx3, cy: yT + hPx * 0.55, r: rPx, layer: 'CAN_FOOTPRINT', label: `C${cols + c + 1}` });
          dxfCircles.push({ cx: cxCm3, cy: flapDepthCm + H * 0.55, r: rCm, layer: 'CAN_FOOTPRINT' });
        }
      }
    }

    // Finger carry holes on top panel 2 if enabled
    if (fingerHoles) {
      const holeR = Math.min(11, wPx * 0.14);
      circles.push(
        { cx: x2 + wPx * 0.35, cy: yT + hPx * 0.5, r: holeR, layer: 'CUT' },
        { cx: x2 + wPx * 0.65, cy: yT + hPx * 0.5, r: holeR, layer: 'CUT' }
      );
      dxfCircles.push(
        { cx: G + L + W * 0.35, cy: flapDepthCm + H * 0.5, r: holeR / scale, layer: 'CUT' },
        { cx: G + L + W * 0.65, cy: flapDepthCm + H * 0.5, r: holeR / scale, layer: 'CUT' }
      );
    }

    panelLabels.push(
      { x: x1 + lPx / 2, y: yT + 22, text: `FRONT (${formatNum(L, 1)} cm)` },
      { x: x2 + wPx / 2, y: yT + 22, text: `SIDE (${formatNum(W, 1)} cm)` },
      { x: x3 + lPx / 2, y: yT + 22, text: `BACK (${formatNum(L, 1)} cm)` },
      { x: x4 + wPx / 2, y: yT + 22, text: `SIDE (${formatNum(W, 1)} cm)` }
    );

    dimensions.push(
      { x1: xEnd + 24, y1: yT, x2: xEnd + 24, y2: yB, label: `H = ${formatNum(H, 2)} cm`, vertical: true },
      { x1: x0, y1: yT - flapPx - 18, x2: x1, y2: yT - flapPx - 18, label: `G = ${formatNum(G, 1)}` },
      { x1: x1, y1: yT - flapPx - 18, x2: x2, y2: yT - flapPx - 18, label: `L = ${formatNum(L, 2)} cm` },
      { x1: x2, y1: yT - flapPx * 0.72 - 14, x2: x3, y2: yT - flapPx * 0.72 - 14, label: `W = ${formatNum(W, 2)} cm` },
      { x1: x0, y1: yB + flapPx + 22, x2: xEnd, y2: yB + flapPx + 22, label: `Blank W = ${formatNum(totalWidthCm, 2)} cm` }
    );

    const bleedPx = bleedCm * scale;
    const safePx = safeInsetCm * scale;

    return {
      title: `Closed Box ${packLayout} Dieline`,
      totalWidthCm,
      totalHeightCm,
      scale,
      originX: x0,
      originY: yT - flapPx,
      lines,
      paths,
      circles,
      bleedRect: {
        x: x0 - bleedPx,
        y: yT - flapPx - 5 - bleedPx,
        width: xEnd - x0 + bleedPx * 2,
        height: hPx + flapPx * 2 + 10 + bleedPx * 2,
      },
      safeRect: {
        x: x1 + safePx,
        y: yT + safePx,
        width: lPx - safePx * 2,
        height: hPx - safePx * 2,
      },
      gluePolygonPoints: `${x0},${yT + glueInset} ${x1},${yT} ${x1},${yB} ${x0},${yB - glueInset}`,
      panelLabels,
      dimensions,
      dxfEntitiesCm: { lines: dxfLines, circles: dxfCircles },
    };
  }

  if (packagingType === 'basket_handle') {
    const totalWidthCm = L * 1.2 + W * 1.4;
    const totalHeightCm = H * 2.1;
    const scale = Math.min(580 / totalWidthCm, 320 / totalHeightCm);

    const lPx = L * scale;
    const wPx = W * scale;
    const hPx = H * scale;
    const hHalfPx = hPx * 0.5;
    const wHalfPx = wPx * 0.48;

    const cx = 400;
    const cy = 250;

    paths.push({
      d: `M ${cx - lPx / 2},${cy - hPx * 0.95} L ${cx + lPx / 2},${cy - hPx * 0.95} L ${cx + lPx / 2},${cy - hPx * 0.15} L ${cx + lPx / 2 + hHalfPx},${cy - hPx * 0.15} L ${cx + lPx / 2 + hHalfPx},${cy + wHalfPx} L ${cx + lPx / 2},${cy + wHalfPx} L ${cx + lPx / 2},${cy + hPx * 0.65} L ${cx - lPx / 2},${cy + hPx * 0.65} L ${cx - lPx / 2},${cy + wHalfPx} L ${cx - lPx / 2 - hHalfPx},${cy + wHalfPx} L ${cx - lPx / 2 - hHalfPx},${cy - hPx * 0.15} L ${cx - lPx / 2},${cy - hPx * 0.15} Z`,
      layer: 'CUT',
    });

    lines.push(
      { x1: cx - lPx / 2, y1: cy - hPx * 0.15, x2: cx + lPx / 2, y2: cy - hPx * 0.15, layer: 'CREASE' },
      { x1: cx - lPx / 2, y1: cy + wHalfPx, x2: cx + lPx / 2, y2: cy + wHalfPx, layer: 'CREASE' },
      { x1: cx - lPx / 2, y1: cy, x2: cx + lPx / 2, y2: cy, layer: 'CREASE' }
    );

    if (tearPerforation) {
      lines.push({ x1: cx - lPx / 2, y1: cy + hPx * 0.3, x2: cx + lPx / 2, y2: cy + hPx * 0.3, layer: 'PERFORATION' });
    }

    if (fingerHoles) {
      paths.push({
        d: `M ${cx - 32},${cy - hPx * 0.72} h 64 a 10,10 0 0 1 0,20 h -64 a 10,10 0 0 1 0,-20 z`,
        layer: 'CUT',
      });
    }

    for (let c = 0; c < cols; c++) {
      const cxSlot = cx - lPx / 2 + ((c + 0.5) / cols) * lPx;
      const rPx = Math.min(canDiameter * 0.42 * scale, (lPx / cols) * 0.42);
      const rCm = canDiameter / 2;
      const cxCm = ((c + 0.5) / cols) * L;

      circles.push({ cx: cxSlot, cy: cy - hPx * 0.08, r: rPx, layer: 'CAN_FOOTPRINT', label: `C${c + 1}` });
      dxfCircles.push({ cx: cxCm, cy: H * 0.4, r: rCm, layer: 'CAN_FOOTPRINT' });

      if (rows > 1) {
        circles.push({ cx: cxSlot, cy: cy + wHalfPx * 0.5, r: rPx, layer: 'CAN_FOOTPRINT', label: `C${cols + c + 1}` });
        dxfCircles.push({ cx: cxCm, cy: H * 0.8 + W * 0.25, r: rCm, layer: 'CAN_FOOTPRINT' });
      }
      if (rows > 2) {
        circles.push({ cx: cxSlot, cy: cy + wHalfPx * 0.85, r: rPx, layer: 'CAN_FOOTPRINT', label: `C${cols * 2 + c + 1}` });
        dxfCircles.push({ cx: cxCm, cy: H * 0.8 + W * 0.75, r: rCm, layer: 'CAN_FOOTPRINT' });
      }
    }

    dxfLines.push(
      { x1: 0, y1: 0, x2: L, y2: 0, layer: 'CUT' },
      { x1: L, y1: 0, x2: L, y2: H * 1.6, layer: 'CUT' },
      { x1: L, y1: H * 1.6, x2: 0, y2: H * 1.6, layer: 'CUT' },
      { x1: 0, y1: H * 1.6, x2: 0, y2: 0, layer: 'CUT' },
      { x1: 0, y1: H * 0.8, x2: L, y2: H * 0.8, layer: 'CREASE' }
    );

    panelLabels.push(
      { x: cx, y: cy - hPx * 0.82, text: 'FRONT HANDLE' },
      { x: cx, y: cy + wHalfPx + 18, text: `BASE (${formatNum(L, 1)} × ${formatNum(W, 1)} cm)` }
    );

    dimensions.push(
      {
        x1: cx - lPx / 2,
        y1: cy + hPx * 0.78,
        x2: cx + lPx / 2,
        y2: cy + hPx * 0.78,
        label: `L = ${formatNum(L, 2)} cm`,
      },
      {
        x1: cx + lPx / 2 + hHalfPx + 20,
        y1: cy - hPx * 0.95,
        x2: cx + lPx / 2 + hHalfPx + 20,
        y2: cy + hPx * 0.65,
        label: `Blank H = ${formatNum(H * 1.6, 2)} cm`,
        vertical: true,
      },
      {
        x1: cx - lPx / 2 - hHalfPx,
        y1: cy - hPx * 0.95 - 16,
        x2: cx + lPx / 2 + hHalfPx,
        y2: cy - hPx * 0.95 - 16,
        label: `Blank W = ${formatNum(L + H, 2)} cm`,
      }
    );

    const bleedPx = bleedCm * scale;
    const safePx = safeInsetCm * scale;

    return {
      title: `Basket Carrier ${packLayout} Dieline`,
      totalWidthCm,
      totalHeightCm,
      scale,
      originX: cx - lPx / 2 - hHalfPx,
      originY: cy - hPx * 0.95,
      lines,
      paths,
      circles,
      bleedRect: {
        x: cx - lPx / 2 - hHalfPx - bleedPx,
        y: cy - hPx * 0.95 - bleedPx,
        width: lPx + hHalfPx * 2 + bleedPx * 2,
        height: hPx * 1.6 + bleedPx * 2,
      },
      safeRect: {
        x: cx - lPx / 2 + safePx,
        y: cy - hPx * 0.95 + safePx,
        width: lPx - safePx * 2,
        height: hPx * 0.8 - safePx * 2,
      },
      gluePolygonPoints: '',
      panelLabels,
      dimensions,
      dxfEntitiesCm: { lines: dxfLines, circles: dxfCircles },
    };
  }

  // Sleeve Wrap
  const totalWidthCm = L * 2 + H * 2 + G;
  const totalHeightCm = W * 1.25;
  const scale = Math.min(600 / totalWidthCm, 310 / totalHeightCm);

  const startX = 400 - (totalWidthCm * scale) / 2;
  const startY = 248 - (W * scale) / 2;

  const lPx = L * scale;
  const wPx = W * scale;
  const hPx = H * scale;
  const gPx = G * scale;

  const x0 = startX;
  const x1 = x0 + gPx;
  const x2 = x1 + lPx;
  const x3 = x2 + hPx;
  const x4 = x3 + lPx;
  const xEnd = x4 + hPx;

  const yT = startY;
  const yB = yT + wPx;
  const glueInset = Math.min(12, wPx * 0.14);

  paths.push({
    d: `M ${x0},${yT + glueInset} L ${x1},${yT} L ${xEnd},${yT} L ${xEnd},${yB} L ${x1},${yB} L ${x0},${yB - glueInset} Z`,
    layer: 'CUT',
  });

  lines.push(
    { x1: x1, y1: yT, x2: x1, y2: yB, layer: 'CREASE' },
    { x1: x2, y1: yT, x2: x2, y2: yB, layer: 'CREASE' },
    { x1: x3, y1: yT, x2: x3, y2: yB, layer: 'CREASE' },
    { x1: x4, y1: yT, x2: x4, y2: yB, layer: 'CREASE' }
  );

  if (tearPerforation) {
    lines.push({ x1: x2 + 4, y1: yT + wPx * 0.15, x2: x3 - 4, y2: yT + wPx * 0.15, layer: 'PERFORATION' });
  }

  if (fingerHoles) {
    const holeR = Math.min(13, wPx * 0.16);
    circles.push(
      { cx: x2 + hPx * 0.3, cy: yT + wPx * 0.5, r: holeR, layer: 'CUT' },
      { cx: x2 + hPx * 0.7, cy: yT + wPx * 0.5, r: holeR, layer: 'CUT' }
    );
    dxfCircles.push(
      { cx: G + L + (H * 0.3), cy: W * 0.5, r: holeR / scale, layer: 'CUT' },
      { cx: G + L + (H * 0.7), cy: W * 0.5, r: holeR / scale, layer: 'CUT' }
    );
  }

  for (let c = 0; c < cols; c++) {
    for (let r = 0; r < rows; r++) {
      circles.push({
        cx: x1 + ((c + 0.5) / cols) * lPx,
        cy: yT + ((r + 0.5) / rows) * wPx,
        r: Math.min(canDiameter * 0.42 * scale, (lPx / cols) * 0.42),
        layer: 'CAN_FOOTPRINT',
        label: `C${r * cols + c + 1}`,
      });
      dxfCircles.push({
        cx: G + ((c + 0.5) / cols) * L,
        cy: ((r + 0.5) / rows) * W,
        r: canDiameter / 2,
        layer: 'CAN_FOOTPRINT',
      });
    }
  }

  dxfLines.push(
    { x1: 0, y1: 0.6, x2: G, y2: 0, layer: 'CUT' },
    { x1: G, y1: 0, x2: totalWidthCm, y2: 0, layer: 'CUT' },
    { x1: totalWidthCm, y1: 0, x2: totalWidthCm, y2: W, layer: 'CUT' },
    { x1: totalWidthCm, y1: W, x2: G, y2: W, layer: 'CUT' },
    { x1: G, y1: W, x2: 0, y2: W - 0.6, layer: 'CUT' },
    { x1: 0, y1: W - 0.6, x2: 0, y2: 0.6, layer: 'CUT' },
    { x1: G, y1: 0, x2: G, y2: W, layer: 'CREASE' },
    { x1: G + L, y1: 0, x2: G + L, y2: W, layer: 'CREASE' },
    { x1: G + L + H, y1: 0, x2: G + L + H, y2: W, layer: 'CREASE' },
    { x1: G + L * 2 + H, y1: 0, x2: G + L * 2 + H, y2: W, layer: 'CREASE' }
  );

  panelLabels.push(
    { x: x1 + lPx / 2, y: yB - 10, text: `FRONT/BASE (${formatNum(L, 1)} cm)` },
    { x: x2 + hPx / 2, y: yB - 10, text: `SIDE (${formatNum(H, 1)} cm)` },
    { x: x3 + lPx / 2, y: yB - 10, text: `BACK/TOP (${formatNum(L, 1)} cm)` },
    { x: x4 + hPx / 2, y: yB - 10, text: `SIDE (${formatNum(H, 1)} cm)` }
  );

  dimensions.push(
    { x1: x0, y1: yT - 20, x2: x1, y2: yT - 20, label: `G = ${formatNum(G, 1)}` },
    { x1: x1, y1: yT - 20, x2: x2, y2: yT - 20, label: `L = ${formatNum(L, 2)} cm` },
    { x1: x2, y1: yT - 20, x2: x3, y2: yT - 20, label: `H = ${formatNum(H, 2)} cm` },
    { x1: xEnd + 20, y1: yT, x2: xEnd + 20, y2: yB, label: `W = ${formatNum(W, 2)} cm`, vertical: true },
    { x1: x0, y1: yB + 22, x2: xEnd, y2: yB + 22, label: `Blank W = ${formatNum(totalWidthCm, 2)} cm` }
  );

  const bleedPx = bleedCm * scale;
  const safePx = safeInsetCm * scale;

  return {
    title: `Sleeve Wrap ${packLayout} Dieline`,
    totalWidthCm,
    totalHeightCm,
    scale,
    originX: x0,
    originY: yT,
    lines,
    paths,
    circles,
    bleedRect: {
      x: x0 - bleedPx,
      y: yT - bleedPx,
      width: xEnd - x0 + bleedPx * 2,
      height: wPx + bleedPx * 2,
    },
    safeRect: {
      x: x1 + safePx,
      y: yT + safePx,
      width: lPx - safePx * 2,
      height: wPx - safePx * 2,
    },
    gluePolygonPoints: `${x0},${yT + glueInset} ${x1},${yT} ${x1},${yB} ${x0},${yB - glueInset}`,
    panelLabels,
    dimensions,
    dxfEntitiesCm: { lines: dxfLines, circles: dxfCircles },
  };
}
