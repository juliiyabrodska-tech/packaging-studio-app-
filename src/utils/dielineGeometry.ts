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

export interface PointCm {
  x: number;
  y: number;
}

export interface DielinePolylineCm {
  points: PointCm[];
  closed: boolean;
  layer: 'CUT' | 'CREASE' | 'PERFORATION' | 'BLEED';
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
    blankHeightCm: number;
    polylines: DielinePolylineCm[];
    lines: { x1: number; y1: number; x2: number; y2: number; layer: 'CUT' | 'CREASE' | 'PERFORATION' | 'BLEED' }[];
    circles: { cx: number; cy: number; r: number; layer: 'CUT' | 'CAN_FOOTPRINT' }[];
  };
}

/**
 * Samples an elliptical corner arc (quarter-turn) into smooth points in cm space.
 * Starts at (x1, y1), ends at (x2, y2), curving through center (cx, cy).
 */
function sampleCornerArcCm(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  startRad: number,
  endRad: number,
  steps = 8
): PointCm[] {
  const pts: PointCm[] = [];
  for (let i = 1; i <= steps; i++) {
    const t = startRad + ((endRad - startRad) * i) / steps;
    pts.push({
      x: cx + rx * Math.cos(t),
      y: cy + ry * Math.sin(t),
    });
  }
  return pts;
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
  const dxfPolylines: DielinePolylineCm[] = [];
  const dxfLines: DielineGeometry['dxfEntitiesCm']['lines'] = [];
  const dxfCircles: DielineGeometry['dxfEntitiesCm']['circles'] = [];

  if (packagingType === 'closed_box_2x2') {
    const flapDepthCm = Math.max(1.8, Math.min(L, W) * 0.68);
    const tuckTapCm = Math.min(0.8, L * 0.06);
    const arcRx = Math.min(1.0, L * 0.07);
    const arcRy = Math.min(0.7, flapDepthCm * 0.25);
    const fullFlapCm = flapDepthCm + arcRy;
    const dustTapCm = Math.min(0.9, W * 0.08);
    const dustDepthCm = flapDepthCm * 0.72;

    const totalWidthCm = G + L + W + L + W;
    const blankHeightCm = H + fullFlapCm * 2;
    const totalHeightCm = blankHeightCm;
    const scale = Math.min(600 / totalWidthCm, 330 / (totalHeightCm + 1.4));

    const startX = 400 - (totalWidthCm * scale) / 2;
    const startY = 248 - (H * scale) / 2;

    const x0Cm = 0;
    const x1Cm = G;
    const x2Cm = G + L;
    const x3Cm = G + L + W;
    const x4Cm = G + L * 2 + W;
    const xEndCm = totalWidthCm;

    const yTCm = fullFlapCm;
    const yBCm = fullFlapCm + H;

    const toPxX = (cm: number) => startX + cm * scale;
    const toPxY = (cm: number) => startY + (cm - yTCm) * scale;

    const gPx = G * scale;
    const lPx = L * scale;
    const wPx = W * scale;
    const hPx = H * scale;
    const flapPx = flapDepthCm * scale;
    const fullFlapPx = fullFlapCm * scale;

    const x0 = toPxX(x0Cm);
    const x1 = toPxX(x1Cm);
    const x2 = toPxX(x2Cm);
    const x3 = toPxX(x3Cm);
    const x4 = toPxX(x4Cm);
    const xEnd = toPxX(xEndCm);
    const yT = toPxY(yTCm);
    const yB = toPxY(yBCm);

    // Crease lines (shared between SVG, PDF Page 2, and DXF)
    const creaseCmList: [number, number, number, number][] = [
      [x1Cm, yTCm, xEndCm, yTCm],
      [x1Cm, yBCm, xEndCm, yBCm],
      [x1Cm, yTCm, x1Cm, yBCm],
      [x2Cm, yTCm, x2Cm, yBCm],
      [x3Cm, yTCm, x3Cm, yBCm],
      [x4Cm, yTCm, x4Cm, yBCm],
    ];
    creaseCmList.forEach(([ax, ay, bx, by]) => {
      lines.push({ x1: toPxX(ax), y1: toPxY(ay), x2: toPxX(bx), y2: toPxY(by), layer: 'CREASE' });
      dxfLines.push({ x1: ax, y1: ay, x2: bx, y2: by, layer: 'CREASE' });
    });

    // Optional tear perforation strip
    if (tearPerforation) {
      const perfYCm = yTCm + H * 0.22;
      lines.push({
        x1: x1 + 4,
        y1: toPxY(perfYCm),
        x2: xEnd - 4,
        y2: toPxY(perfYCm),
        layer: 'PERFORATION',
      });
      dxfLines.push({
        x1: x1Cm,
        y1: perfYCm,
        x2: xEndCm,
        y2: perfYCm,
        layer: 'PERFORATION',
      });
    }

    // Helper to build top tuck flap on [panelX1, panelX2] in cm + SVG path
    const addTopTuckFlap = (px1: number, px2: number) => {
      const yBase = yTCm;
      const yShoulder = yBase - flapDepthCm;
      const yTip = yBase - fullFlapCm;
      const pts: PointCm[] = [
        { x: px1, y: yBase },
        { x: px1 + tuckTapCm, y: yShoulder },
        ...sampleCornerArcCm(px1 + tuckTapCm + arcRx, yShoulder, arcRx, arcRy, Math.PI, Math.PI * 1.5),
        { x: px2 - tuckTapCm - arcRx, y: yTip },
        ...sampleCornerArcCm(px2 - tuckTapCm - arcRx, yShoulder, arcRx, arcRy, Math.PI * 1.5, Math.PI * 2),
        { x: px2, y: yBase },
      ];
      dxfPolylines.push({ points: pts, closed: false, layer: 'CUT' });
      paths.push({
        d: `M ${toPxX(px1)},${toPxY(yBase)} L ${toPxX(px1 + tuckTapCm)},${toPxY(yShoulder)} A ${arcRx * scale},${arcRy * scale} 0 0,1 ${toPxX(px1 + tuckTapCm + arcRx)},${toPxY(yTip)} L ${toPxX(px2 - tuckTapCm - arcRx)},${toPxY(yTip)} A ${arcRx * scale},${arcRy * scale} 0 0,1 ${toPxX(px2 - tuckTapCm)},${toPxY(yShoulder)} L ${toPxX(px2)},${toPxY(yBase)}`,
        layer: 'CUT',
      });
    };

    // Helper to build bottom tuck flap on [panelX1, panelX2]
    const addBottomTuckFlap = (px1: number, px2: number) => {
      const yBase = yBCm;
      const yShoulder = yBase + flapDepthCm;
      const yTip = yBase + fullFlapCm;
      const pts: PointCm[] = [
        { x: px1, y: yBase },
        { x: px1 + tuckTapCm, y: yShoulder },
        ...sampleCornerArcCm(px1 + tuckTapCm + arcRx, yShoulder, arcRx, arcRy, Math.PI, Math.PI * 0.5),
        { x: px2 - tuckTapCm - arcRx, y: yTip },
        ...sampleCornerArcCm(px2 - tuckTapCm - arcRx, yShoulder, arcRx, arcRy, Math.PI * 0.5, 0),
        { x: px2, y: yBase },
      ];
      dxfPolylines.push({ points: pts, closed: false, layer: 'CUT' });
      paths.push({
        d: `M ${toPxX(px1)},${toPxY(yBase)} L ${toPxX(px1 + tuckTapCm)},${toPxY(yShoulder)} A ${arcRx * scale},${arcRy * scale} 0 0,0 ${toPxX(px1 + tuckTapCm + arcRx)},${toPxY(yTip)} L ${toPxX(px2 - tuckTapCm - arcRx)},${toPxY(yTip)} A ${arcRx * scale},${arcRy * scale} 0 0,0 ${toPxX(px2 - tuckTapCm)},${toPxY(yShoulder)} L ${toPxX(px2)},${toPxY(yBase)}`,
        layer: 'CUT',
      });
    };

    // Helper to build trapezoidal dust flap on [panelX1, panelX2]
    const addDustFlap = (px1: number, px2: number, isTop: boolean) => {
      const yBase = isTop ? yTCm : yBCm;
      const yOuter = isTop ? yTCm - dustDepthCm : yBCm + dustDepthCm;
      const pts: PointCm[] = [
        { x: px1, y: yBase },
        { x: px1 + dustTapCm, y: yOuter },
        { x: px2 - dustTapCm, y: yOuter },
        { x: px2, y: yBase },
      ];
      dxfPolylines.push({ points: pts, closed: false, layer: 'CUT' });
      paths.push({
        d: `M ${toPxX(px1)},${toPxY(yBase)} L ${toPxX(px1 + dustTapCm)},${toPxY(yOuter)} L ${toPxX(px2 - dustTapCm)},${toPxY(yOuter)} L ${toPxX(px2)},${toPxY(yBase)}`,
        layer: 'CUT',
      });
    };

    // Glue flap cut edge
    const glueInsetCm = Math.min(1.2, H * 0.12);
    const glueInset = glueInsetCm * scale;
    dxfPolylines.push({
      points: [
        { x: x1Cm, y: yTCm },
        { x: x0Cm, y: yTCm + glueInsetCm },
        { x: x0Cm, y: yBCm - glueInsetCm },
        { x: x1Cm, y: yBCm },
      ],
      closed: false,
      layer: 'CUT',
    });
    paths.push(
      { d: `M ${x0},${yT + glueInset} L ${x1},${yT}`, layer: 'CUT' },
      { d: `M ${x0},${yT + glueInset} L ${x0},${yB - glueInset} L ${x1},${yB}`, layer: 'CUT' }
    );

    // Flaps on ALL 4 panels (top & bottom) + far-right vertical cut edge
    addTopTuckFlap(x1Cm, x2Cm);
    addBottomTuckFlap(x1Cm, x2Cm);
    addDustFlap(x2Cm, x3Cm, true);
    addDustFlap(x2Cm, x3Cm, false);
    addTopTuckFlap(x3Cm, x4Cm);
    addBottomTuckFlap(x3Cm, x4Cm);
    addDustFlap(x4Cm, xEndCm, true);
    addDustFlap(x4Cm, xEndCm, false);

    // Right-most cut edge
    paths.push({ d: `M ${xEnd},${yT} L ${xEnd},${yB}`, layer: 'CUT' });
    dxfLines.push({ x1: xEndCm, y1: yTCm, x2: xEndCm, y2: yBCm, layer: 'CUT' });

    // Can footprints inside Panel 1 & Panel 3 (exact parity across SVG, PDF Page 2, and DXF)
    const rCm = Math.min(canDiameter * 0.47, (L / cols) * 0.44);
    const rPx = rCm * scale;
    for (let c = 0; c < cols; c++) {
      const cxCm1 = G + ((c + 0.5) / cols) * L;
      const cxCm3 = G + L + W + ((c + 0.5) / cols) * L;
      const cxPx1 = toPxX(cxCm1);
      const cxPx3 = toPxX(cxCm3);

      if (rows === 3) {
        // Row 1 (top of Panel 1: C1..C3)
        const cy1Cm = yTCm + H * 0.27;
        circles.push({ cx: cxPx1, cy: toPxY(cy1Cm), r: rPx, layer: 'CAN_FOOTPRINT', label: `C${c + 1}` });
        dxfCircles.push({ cx: cxCm1, cy: cy1Cm, r: rCm, layer: 'CAN_FOOTPRINT' });

        // Row 2 (Panel 3: C4..C6)
        const cy2Cm = yTCm + H * 0.50;
        circles.push({ cx: cxPx3, cy: toPxY(cy2Cm), r: rPx, layer: 'CAN_FOOTPRINT', label: `C${cols + c + 1}` });
        dxfCircles.push({ cx: cxCm3, cy: cy2Cm, r: rCm, layer: 'CAN_FOOTPRINT' });

        // Row 3 (bottom of Panel 1: C7..C9)
        const cy3Cm = yTCm + H * 0.73;
        circles.push({ cx: cxPx1, cy: toPxY(cy3Cm), r: rPx, layer: 'CAN_FOOTPRINT', label: `C${cols * 2 + c + 1}` });
        dxfCircles.push({ cx: cxCm1, cy: cy3Cm, r: rCm, layer: 'CAN_FOOTPRINT' });
      } else {
        // Standard 1-row or 2-row (1x2, 1x3, 2x2, 2x3)
        const cyCm = yTCm + H * 0.55;
        circles.push({ cx: cxPx1, cy: toPxY(cyCm), r: rPx, layer: 'CAN_FOOTPRINT', label: `C${c + 1}` });
        dxfCircles.push({ cx: cxCm1, cy: cyCm, r: rCm, layer: 'CAN_FOOTPRINT' });

        if (rows > 1) {
          circles.push({ cx: cxPx3, cy: toPxY(cyCm), r: rPx, layer: 'CAN_FOOTPRINT', label: `C${cols + c + 1}` });
          dxfCircles.push({ cx: cxCm3, cy: cyCm, r: rCm, layer: 'CAN_FOOTPRINT' });
        }
      }
    }

    // Finger carry holes on top panel 2 if enabled
    if (fingerHoles) {
      const holeRCm = Math.min(1.1, W * 0.14);
      const holeR = holeRCm * scale;
      const hx1Cm = G + L + W * 0.35;
      const hx2Cm = G + L + W * 0.65;
      const hyCm = yTCm + H * 0.5;
      circles.push(
        { cx: toPxX(hx1Cm), cy: toPxY(hyCm), r: holeR, layer: 'CUT' },
        { cx: toPxX(hx2Cm), cy: toPxY(hyCm), r: holeR, layer: 'CUT' }
      );
      dxfCircles.push(
        { cx: hx1Cm, cy: hyCm, r: holeRCm, layer: 'CUT' },
        { cx: hx2Cm, cy: hyCm, r: holeRCm, layer: 'CUT' }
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
      { x1: x0, y1: yT - fullFlapPx - 14, x2: x1, y2: yT - fullFlapPx - 14, label: `G = ${formatNum(G, 1)}` },
      { x1: x1, y1: yT - fullFlapPx - 14, x2: x2, y2: yT - fullFlapPx - 14, label: `L = ${formatNum(L, 2)} cm` },
      { x1: x2, y1: yT - flapPx * 0.72 - 14, x2: x3, y2: yT - flapPx * 0.72 - 14, label: `W = ${formatNum(W, 2)} cm` },
      { x1: x0, y1: yB + fullFlapPx + 18, x2: xEnd, y2: yB + fullFlapPx + 18, label: `Blank W = ${formatNum(totalWidthCm, 2)} cm` }
    );

    const bleedPx = bleedCm * scale;
    const safePx = safeInsetCm * scale;

    return {
      title: `Closed Box ${packLayout} Dieline`,
      totalWidthCm,
      totalHeightCm,
      scale,
      originX: x0,
      originY: yT - fullFlapPx,
      lines,
      paths,
      circles,
      bleedRect: {
        x: x0 - bleedPx,
        y: yT - fullFlapPx - bleedPx,
        width: xEnd - x0 + bleedPx * 2,
        height: hPx + fullFlapPx * 2 + bleedPx * 2,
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
      dxfEntitiesCm: {
        blankHeightCm,
        polylines: dxfPolylines,
        lines: dxfLines,
        circles: dxfCircles,
      },
    };
  }

  if (packagingType === 'basket_handle') {
    const hHalfCm = H * 0.5;
    const wHalfCm = W * 0.48;
    const totalWidthCm = L + H;
    const blankHeightCm = H * 1.6;
    const totalHeightCm = blankHeightCm;
    const scale = Math.min(580 / (L * 1.2 + W * 1.4), 320 / (H * 2.1));

    const lPx = L * scale;
    const wPx = W * scale;
    const hPx = H * scale;
    const hHalfPx = hHalfCm * scale;
    const wHalfPx = wHalfCm * scale;

    const cx = 400;
    const cy = 250;

    // Reference origin in cm: (0,0) = top-left of blank bounding box
    const xLeftCm = 0;
    const xBodyLeftCm = hHalfCm;
    const xBodyRightCm = hHalfCm + L;
    const xRightCm = hHalfCm * 2 + L;

    const yTopCm = 0;
    const yCreaseTopCm = H * 0.8;
    const yCreaseMidCm = H * 0.95;
    const yWingBotCm = H * 0.95 + wHalfCm;
    const yBotCm = H * 1.6;

    const toPxX = (cm: number) => cx - lPx / 2 - hHalfPx + cm * scale;
    const toPxY = (cm: number) => cy - hPx * 0.95 + cm * scale;

    const outerPtsCm: PointCm[] = [
      { x: xBodyLeftCm, y: yTopCm },
      { x: xBodyRightCm, y: yTopCm },
      { x: xBodyRightCm, y: yCreaseTopCm },
      { x: xRightCm, y: yCreaseTopCm },
      { x: xRightCm, y: yWingBotCm },
      { x: xBodyRightCm, y: yWingBotCm },
      { x: xBodyRightCm, y: yBotCm },
      { x: xBodyLeftCm, y: yBotCm },
      { x: xBodyLeftCm, y: yWingBotCm },
      { x: xLeftCm, y: yWingBotCm },
      { x: xLeftCm, y: yCreaseTopCm },
      { x: xBodyLeftCm, y: yCreaseTopCm },
    ];

    dxfPolylines.push({ points: outerPtsCm, closed: true, layer: 'CUT' });
    paths.push({
      d: outerPtsCm.map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${toPxX(pt.x)},${toPxY(pt.y)}`).join(' ') + ' Z',
      layer: 'CUT',
    });

    const creaseCmList: [number, number, number, number][] = [
      [xBodyLeftCm, yCreaseTopCm, xBodyRightCm, yCreaseTopCm],
      [xBodyLeftCm, yWingBotCm, xBodyRightCm, yWingBotCm],
      [xBodyLeftCm, yCreaseMidCm, xBodyRightCm, yCreaseMidCm],
    ];
    creaseCmList.forEach(([ax, ay, bx, by]) => {
      lines.push({ x1: toPxX(ax), y1: toPxY(ay), x2: toPxX(bx), y2: toPxY(by), layer: 'CREASE' });
      dxfLines.push({ x1: ax, y1: ay, x2: bx, y2: by, layer: 'CREASE' });
    });

    if (tearPerforation) {
      const perfYCm = H * 1.25;
      lines.push({ x1: toPxX(xBodyLeftCm), y1: toPxY(perfYCm), x2: toPxX(xBodyRightCm), y2: toPxY(perfYCm), layer: 'PERFORATION' });
      dxfLines.push({ x1: xBodyLeftCm, y1: perfYCm, x2: xBodyRightCm, y2: perfYCm, layer: 'PERFORATION' });
    }

    if (fingerHoles) {
      const slotHalfW = Math.min(3.2, L * 0.25);
      const slotRCm = 1.0;
      const slotCenterX = hHalfCm + L / 2;
      const slotTopY = H * 0.23;
      const slotBotY = slotTopY + slotRCm * 2;
      const slotPtsCm: PointCm[] = [
        { x: slotCenterX - slotHalfW, y: slotTopY },
        { x: slotCenterX + slotHalfW, y: slotTopY },
        ...sampleCornerArcCm(slotCenterX + slotHalfW, slotTopY + slotRCm, slotRCm, slotRCm, -Math.PI / 2, Math.PI / 2, 10),
        { x: slotCenterX - slotHalfW, y: slotBotY },
        ...sampleCornerArcCm(slotCenterX - slotHalfW, slotTopY + slotRCm, slotRCm, slotRCm, Math.PI / 2, Math.PI * 1.5, 10),
      ];
      dxfPolylines.push({ points: slotPtsCm, closed: true, layer: 'CUT' });
      paths.push({
        d: `M ${toPxX(slotCenterX - slotHalfW)},${toPxY(slotTopY)} L ${toPxX(slotCenterX + slotHalfW)},${toPxY(slotTopY)} A ${slotRCm * scale},${slotRCm * scale} 0 0,1 ${toPxX(slotCenterX + slotHalfW)},${toPxY(slotBotY)} L ${toPxX(slotCenterX - slotHalfW)},${toPxY(slotBotY)} A ${slotRCm * scale},${slotRCm * scale} 0 0,1 ${toPxX(slotCenterX - slotHalfW)},${toPxY(slotTopY)} Z`,
        layer: 'CUT',
      });
    }

    const rCm = Math.min(canDiameter * 0.42, (L / cols) * 0.42);
    const rPx = rCm * scale;
    for (let c = 0; c < cols; c++) {
      const cxCm = xBodyLeftCm + ((c + 0.5) / cols) * L;
      const cxSlot = toPxX(cxCm);

      const cy1Cm = yCreaseMidCm - H * 0.08;
      circles.push({ cx: cxSlot, cy: toPxY(cy1Cm), r: rPx, layer: 'CAN_FOOTPRINT', label: `C${c + 1}` });
      dxfCircles.push({ cx: cxCm, cy: cy1Cm, r: rCm, layer: 'CAN_FOOTPRINT' });

      if (rows > 1) {
        const cy2Cm = yCreaseMidCm + wHalfCm * 0.5;
        circles.push({ cx: cxSlot, cy: toPxY(cy2Cm), r: rPx, layer: 'CAN_FOOTPRINT', label: `C${cols + c + 1}` });
        dxfCircles.push({ cx: cxCm, cy: cy2Cm, r: rCm, layer: 'CAN_FOOTPRINT' });
      }
      if (rows > 2) {
        const cy3Cm = yCreaseMidCm + wHalfCm * 0.85;
        circles.push({ cx: cxSlot, cy: toPxY(cy3Cm), r: rPx, layer: 'CAN_FOOTPRINT', label: `C${cols * 2 + c + 1}` });
        dxfCircles.push({ cx: cxCm, cy: cy3Cm, r: rCm, layer: 'CAN_FOOTPRINT' });
      }
    }

    panelLabels.push(
      { x: cx, y: cy - hPx * 0.82, text: 'FRONT HANDLE' },
      { x: cx, y: cy + wHalfPx + 18, text: `BASE (${formatNum(L, 1)} x ${formatNum(W, 1)} cm)` }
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
        label: `Blank H = ${formatNum(blankHeightCm, 2)} cm`,
        vertical: true,
      },
      {
        x1: cx - lPx / 2 - hHalfPx,
        y1: cy - hPx * 0.95 - 16,
        x2: cx + lPx / 2 + hHalfPx,
        y2: cy - hPx * 0.95 - 16,
        label: `Blank W = ${formatNum(totalWidthCm, 2)} cm`,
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
      dxfEntitiesCm: {
        blankHeightCm,
        polylines: dxfPolylines,
        lines: dxfLines,
        circles: dxfCircles,
      },
    };
  }

  // Sleeve Wrap
  const totalWidthCm = L * 2 + H * 2 + G;
  const blankHeightCm = W;
  const totalHeightCm = W * 1.25;
  const scale = Math.min(600 / totalWidthCm, 310 / totalHeightCm);

  const startX = 400 - (totalWidthCm * scale) / 2;
  const startY = 248 - (W * scale) / 2;

  const lPx = L * scale;
  const wPx = W * scale;
  const hPx = H * scale;
  const gPx = G * scale;

  const x0Cm = 0;
  const x1Cm = G;
  const x2Cm = G + L;
  const x3Cm = G + L + H;
  const x4Cm = G + L * 2 + H;
  const xEndCm = totalWidthCm;

  const x0 = startX;
  const x1 = x0 + gPx;
  const x2 = x1 + lPx;
  const x3 = x2 + hPx;
  const x4 = x3 + lPx;
  const xEnd = x4 + hPx;

  const yT = startY;
  const yB = yT + wPx;
  const glueInsetCm = Math.min(1.2, W * 0.14);
  const glueInset = glueInsetCm * scale;

  const sleeveOutlineCm: PointCm[] = [
    { x: x0Cm, y: glueInsetCm },
    { x: x1Cm, y: 0 },
    { x: xEndCm, y: 0 },
    { x: xEndCm, y: W },
    { x: x1Cm, y: W },
    { x: x0Cm, y: W - glueInsetCm },
  ];
  dxfPolylines.push({ points: sleeveOutlineCm, closed: true, layer: 'CUT' });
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
  dxfLines.push(
    { x1: x1Cm, y1: 0, x2: x1Cm, y2: W, layer: 'CREASE' },
    { x1: x2Cm, y1: 0, x2: x2Cm, y2: W, layer: 'CREASE' },
    { x1: x3Cm, y1: 0, x2: x3Cm, y2: W, layer: 'CREASE' },
    { x1: x4Cm, y1: 0, x2: x4Cm, y2: W, layer: 'CREASE' }
  );

  if (tearPerforation) {
    lines.push({ x1: x2 + 4, y1: yT + wPx * 0.15, x2: x3 - 4, y2: yT + wPx * 0.15, layer: 'PERFORATION' });
    dxfLines.push({ x1: x2Cm, y1: W * 0.15, x2: x3Cm, y2: W * 0.15, layer: 'PERFORATION' });
  }

  if (fingerHoles) {
    const holeRCm = Math.min(1.3, W * 0.16);
    const holeR = holeRCm * scale;
    circles.push(
      { cx: x2 + hPx * 0.3, cy: yT + wPx * 0.5, r: holeR, layer: 'CUT' },
      { cx: x2 + hPx * 0.7, cy: yT + wPx * 0.5, r: holeR, layer: 'CUT' }
    );
    dxfCircles.push(
      { cx: x2Cm + H * 0.3, cy: W * 0.5, r: holeRCm, layer: 'CUT' },
      { cx: x2Cm + H * 0.7, cy: W * 0.5, r: holeRCm, layer: 'CUT' }
    );
  }

  const rCm = Math.min(canDiameter * 0.42, (L / cols) * 0.42);
  const rPx = rCm * scale;
  for (let c = 0; c < cols; c++) {
    for (let r = 0; r < rows; r++) {
      const cxCm = G + ((c + 0.5) / cols) * L;
      const cyCm = ((r + 0.5) / rows) * W;
      circles.push({
        cx: x1 + ((c + 0.5) / cols) * lPx,
        cy: yT + ((r + 0.5) / rows) * wPx,
        r: rPx,
        layer: 'CAN_FOOTPRINT',
        label: `C${r * cols + c + 1}`,
      });
      dxfCircles.push({
        cx: cxCm,
        cy: cyCm,
        r: rCm,
        layer: 'CAN_FOOTPRINT',
      });
    }
  }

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
    dxfEntitiesCm: {
      blankHeightCm,
      polylines: dxfPolylines,
      lines: dxfLines,
      circles: dxfCircles,
    },
  };
}
