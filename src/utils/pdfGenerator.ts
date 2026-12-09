import { jsPDF } from 'jspdf';
import { getLocalApprovalSummaryLabel, LAYOUT_CONFIG, PackagingSpecs } from '../types';
import { calculateCostBreakdown, formatCurrency } from './costCalculator';
import { buildDielineGeometry } from './dielineGeometry';
import { formatNum, validatePackagingSpecs } from './validation';

const CYRILLIC_TO_LATIN: Record<string, string> = {
  а: 'a', б: 'b', в: 'v', г: 'h', ґ: 'g', д: 'd', е: 'e', є: 'ye', ж: 'zh', з: 'z',
  и: 'y', і: 'i', ї: 'yi', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p',
  р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'kh', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'shch',
  ь: '', ю: 'yu', я: 'ya',
  А: 'A', Б: 'B', В: 'V', Г: 'H', Ґ: 'G', Д: 'D', Е: 'E', Є: 'Ye', Ж: 'Zh', З: 'Z',
  И: 'Y', І: 'I', Ї: 'Yi', Й: 'Y', К: 'K', Л: 'L', М: 'M', Н: 'N', О: 'O', П: 'P',
  Р: 'R', С: 'S', Т: 'T', У: 'U', Ф: 'F', Х: 'Kh', Ц: 'Ts', Ч: 'Ch', Ш: 'Sh', Щ: 'Shch',
  Ь: '', Ю: 'Yu', Я: 'Ya',
  '’': "'", '‘': "'", '“': '"', '”': '"', '²': '2', '³': '3', '×': 'x',
  '—': '-', '–': '-', '−': '-', '·': '·', '•': '-', '…': '...', '°': ' deg', '±': '+/-',
};

/**
 * Ensures every string rendered with standard Helvetica uses WinAnsi-safe ASCII characters
 * and native WinAnsi glyphs (like middle dot \u00B7) without unsupported Unicode glyphs
 * that trigger font missing warnings or ArialUnicode fallbacks.
 */
export const toPdfSafeText = (text: string): string => {
  if (!text) return '';
  let out = '';
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (CYRILLIC_TO_LATIN[ch] !== undefined) {
      out += CYRILLIC_TO_LATIN[ch];
    } else {
      const code = ch.charCodeAt(0);
      if ((code >= 0x20 && code <= 0x7e) || code === 0xb7) {
        out += ch;
      } else if (ch === '\n' || ch === '\t') {
        out += ' ';
      }
    }
  }
  return out.replace(/\s+/g, ' ').trim();
};

const fitTextToWidth = (doc: jsPDF, rawText: string, maxWidthMm: number): string => {
  const clean = toPdfSafeText(rawText);
  if (!clean || doc.getTextWidth(clean) <= maxWidthMm) return clean;
  let trimmed = clean;
  while (trimmed.length > 1 && doc.getTextWidth(`${trimmed}...`) > maxWidthMm) {
    trimmed = trimmed.slice(0, -1);
  }
  return `${trimmed.trimEnd()}...`;
};

const safeText = (
  doc: jsPDF,
  text: string | string[],
  x: number,
  y: number,
  options?: Parameters<jsPDF['text']>[3]
) => {
  if (Array.isArray(text)) {
    doc.text(text.map((line) => toPdfSafeText(line)), x, y, options);
  } else {
    doc.text(toPdfSafeText(text), x, y, options);
  }
};

interface Point2D {
  x: number;
  y: number;
}

function vectorAngle(ux: number, uy: number, vx: number, vy: number): number {
  const dot = ux * vx + uy * vy;
  const len = Math.sqrt(ux * ux + uy * uy) * Math.sqrt(vx * vx + vy * vy);
  const ratio = len === 0 ? 1 : Math.max(-1, Math.min(1, dot / len));
  const sign = ux * vy - uy * vx < 0 ? -1 : 1;
  return sign * Math.acos(ratio);
}

function sampleSvgArc(
  x1: number,
  y1: number,
  rxIn: number,
  ryIn: number,
  phiDeg: number,
  largeArc: number,
  sweep: number,
  x2: number,
  y2: number
): Point2D[] {
  if (x1 === x2 && y1 === y2) return [];
  if (rxIn === 0 || ryIn === 0) return [{ x: x2, y: y2 }];

  let rx = Math.abs(rxIn);
  let ry = Math.abs(ryIn);
  const phi = (phiDeg * Math.PI) / 180;
  const cosPhi = Math.cos(phi);
  const sinPhi = Math.sin(phi);

  const dx2 = (x1 - x2) / 2;
  const dy2 = (y1 - y2) / 2;
  const x1p = cosPhi * dx2 + sinPhi * dy2;
  const y1p = -sinPhi * dx2 + cosPhi * dy2;

  const lambda = (x1p * x1p) / (rx * rx) + (y1p * y1p) / (ry * ry);
  if (lambda > 1) {
    const s = Math.sqrt(lambda);
    rx *= s;
    ry *= s;
  }

  const rx2 = rx * rx;
  const ry2 = ry * ry;
  const x1p2 = x1p * x1p;
  const y1p2 = y1p * y1p;
  const num = Math.max(0, rx2 * ry2 - rx2 * y1p2 - ry2 * x1p2);
  const den = rx2 * y1p2 + ry2 * x1p2;
  const coef = (largeArc === sweep ? -1 : 1) * Math.sqrt(den === 0 ? 0 : num / den);
  const cxp = coef * ((rx * y1p) / ry);
  const cyp = coef * (-(ry * x1p) / rx);

  const cx = cosPhi * cxp - sinPhi * cyp + (x1 + x2) / 2;
  const cy = sinPhi * cxp + cosPhi * cyp + (y1 + y2) / 2;

  const ux = (x1p - cxp) / rx;
  const uy = (y1p - cyp) / ry;
  const vx = (-x1p - cxp) / rx;
  const vy = (-y1p - cyp) / ry;

  const theta1 = vectorAngle(1, 0, ux, uy);
  let dTheta = vectorAngle(ux, uy, vx, vy);
  if (!sweep && dTheta > 0) dTheta -= 2 * Math.PI;
  if (sweep && dTheta < 0) dTheta += 2 * Math.PI;

  const steps = 10;
  const pts: Point2D[] = [];
  for (let i = 1; i <= steps; i++) {
    const t = theta1 + (dTheta * i) / steps;
    const px = rx * Math.cos(t);
    const py = ry * Math.sin(t);
    pts.push({
      x: cosPhi * px - sinPhi * py + cx,
      y: sinPhi * px + cosPhi * py + cy,
    });
  }
  return pts;
}

/**
 * Parses SVG dieline path commands (M, L, H, V, h, v, A, Z) into polyline subpaths.
 */
function svgPathToSubpaths(d: string): Point2D[][] {
  const tokens = d.match(/[a-zA-Z]|[-+]?(?:\d*\.\d+|\d+)(?:[eE][-+]?\d+)?/g);
  if (!tokens) return [];

  const subpaths: Point2D[][] = [];
  let current: Point2D[] = [];
  let cx = 0;
  let cy = 0;
  let sx = 0;
  let sy = 0;
  let cmd = '';
  let i = 0;

  const nextNum = () => parseFloat(tokens[i++]);

  while (i < tokens.length) {
    if (/^[a-zA-Z]$/.test(tokens[i])) {
      cmd = tokens[i++];
      if (cmd === 'Z' || cmd === 'z') {
        if (current.length > 0) {
          current.push({ x: sx, y: sy });
          subpaths.push(current);
          current = [];
        }
        cx = sx;
        cy = sy;
        continue;
      }
    }

    if (cmd === 'M') {
      if (current.length > 0) subpaths.push(current);
      cx = nextNum();
      cy = nextNum();
      sx = cx;
      sy = cy;
      current = [{ x: cx, y: cy }];
      cmd = 'L';
    } else if (cmd === 'L') {
      cx = nextNum();
      cy = nextNum();
      current.push({ x: cx, y: cy });
    } else if (cmd === 'H') {
      cx = nextNum();
      current.push({ x: cx, y: cy });
    } else if (cmd === 'V') {
      cy = nextNum();
      current.push({ x: cx, y: cy });
    } else if (cmd === 'h') {
      cx += nextNum();
      current.push({ x: cx, y: cy });
    } else if (cmd === 'v') {
      cy += nextNum();
      current.push({ x: cx, y: cy });
    } else if (cmd === 'A' || cmd === 'a') {
      const rx = nextNum();
      const ry = nextNum();
      const rot = nextNum();
      const largeArc = nextNum();
      const sweep = nextNum();
      const nx = cmd === 'a' ? cx + nextNum() : nextNum();
      const ny = cmd === 'a' ? cy + nextNum() : nextNum();
      const arcPts = sampleSvgArc(cx, cy, rx, ry, rot, largeArc, sweep, nx, ny);
      current.push(...arcPts);
      cx = nx;
      cy = ny;
    } else {
      i++;
    }
  }

  if (current.length > 0) {
    subpaths.push(current);
  }
  return subpaths;
}

export function createSpecsPDFDocument(specs: PackagingSpecs): jsPDF {
  const {
    projectId,
    projectName,
    configVersion,
    packagingType,
    packLayout,
    canDiameter,
    canHeight,
    cartonLength,
    cartonWidth,
    cartonHeight,
    glueFlapWidth,
    bleedMm,
    toleranceMm,
    perforationPitchMm,
    outerMaterial,
    materialWeight,
    materialThickness,
    printingMethod,
    colorsCount,
    coatingOption,
    variants,
    reinforcedBottom,
    fingerHoles,
    flavorDividers,
    moistureBarrier,
    tearPerforation,
    approvals,
    exportOptions,
    notes,
    showCutLines,
    showCreaseLines,
  } = specs;

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    putOnlyUsedFonts: true,
  });

  const steelBlue: [number, number, number] = [41, 72, 90];
  const mutedCyan: [number, number, number] = [79, 163, 165];
  const darkSurface: [number, number, number] = [24, 35, 43];
  const kraftAmber: [number, number, number] = [194, 138, 69];
  const sageGreen: [number, number, number] = [46, 111, 91];
  const { count } = LAYOUT_CONFIG[packLayout] || LAYOUT_CONFIG['2x2'];
  const cost = calculateCostBreakdown(specs);
  const warnings = validatePackagingSpecs(specs);
  const errorWarnings = warnings.filter((w) => w.severity === 'error');

  const activeVariants = (variants || []).slice(0, count);
  const assignedCount = activeVariants.filter((v) => v?.name?.trim().length > 0).length;
  const missingVariants = Math.max(0, count - assignedCount);
  const approvedCount = (approvals || []).filter((a) => a.status === 'Approved' && Boolean(a.personName?.trim())).length;
  const isGeometryValid = errorWarnings.length === 0;
  const isProductionReady = isGeometryValid && missingVariants === 0 && approvedCount === 3;

  const formatType = (type: string) => {
    switch (type) {
      case 'closed_box_2x2':
        return 'Closed Box Carton';
      case 'basket_handle':
        return 'Basket Carrier with Handle';
      case 'sleeve_pack':
        return 'Tension Sleeve Wrap';
      default:
        return type;
    }
  };

  const formatMaterial = (mat: string) => {
    switch (mat) {
      case 'pure_kraft':
        return 'Unbleached Kraft Board';
      case 'solid_sulfate':
        return 'Solid Bleached Sulfate (SBB)';
      case 'recyclable_gd2':
        return 'Recycled Board GD2';
      case 'sbb_kraft':
        return 'Bleached SUB Underlay';
      default:
        return mat;
    }
  };

  const drawWatermark = () => {
    const watermarkText = 'SAMPLE / DEMO OUTPUT - NOT A REAL APPROVAL';
    try {
      doc.saveGraphicsState();
      const gStateClass =
        (doc as unknown as { GState?: new (opts: { opacity: number }) => unknown }).GState ||
        (jsPDF as unknown as { GState?: new (opts: { opacity: number }) => unknown }).GState;
      if (gStateClass) {
        (doc as unknown as { setGState: (s: unknown) => void }).setGState(new gStateClass({ opacity: 0.1 }));
        doc.setTextColor(150, 160, 170);
      } else {
        doc.setTextColor(232, 236, 240);
      }
      doc.setFont('Helvetica', 'bold');
      doc.setFontSize(20);
      // Positioned diagonally across the center-body workspace area so it avoids the top banner, approval box, title block, and footer
      doc.text(watermarkText, 105, 138, {
        angle: 35,
        align: 'center',
      });
      doc.restoreGraphicsState();
    } catch {
      doc.setFont('Helvetica', 'bold');
      doc.setFontSize(20);
      doc.setTextColor(232, 236, 240);
      doc.text(watermarkText, 105, 138, {
        angle: 35,
        align: 'center',
      });
    }
  };

  const drawPageFrameAndFooter = (pageNum: number) => {
    // Outer page frame
    doc.setDrawColor(190, 198, 204);
    doc.setLineWidth(0.3);
    doc.rect(8, 8, 194, 281);

    // Registration marks at page corners
    if (exportOptions?.includeRegistrationMarks) {
      const targets: [number, number][] = [
        [8, 8],
        [202, 8],
        [8, 289],
        [202, 289],
      ];
      doc.setDrawColor(...mutedCyan);
      doc.setLineWidth(0.25);
      targets.forEach(([cx, cy]) => {
        doc.circle(cx, cy, 1.5);
        doc.line(cx - 3, cy, cx + 3, cy);
        doc.line(cx, cy - 3, cx, cy + 3);
      });
    }

    // Crop marks at corner bleed trims
    if (exportOptions?.includeCropMarks) {
      doc.setDrawColor(95, 105, 115);
      doc.setLineWidth(0.2);
      doc.line(4, 12, 10, 12);
      doc.line(12, 4, 12, 10);
      doc.line(200, 12, 206, 12);
      doc.line(198, 4, 198, 10);
      doc.line(4, 285, 10, 285);
      doc.line(12, 287, 12, 293);
      doc.line(200, 285, 206, 285);
      doc.line(198, 287, 198, 293);
    }

    // Stable 3-part footer inside margins (x=12..198, y=280.5..286)
    doc.setDrawColor(210, 217, 222);
    doc.setLineWidth(0.2);
    doc.line(12, 280.5, 198, 280.5);

    doc.setFont('Helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(92, 104, 114);

    const leftLabel = fitTextToWidth(doc, `PackCraft Studio - ${projectName}`, 80);
    const centerLabel = fitTextToWidth(doc, `${projectId || 'PC-DRAFT'} / ${configVersion || 'v1.0'}`, 52);
    const rightLabel = `Page ${pageNum} of 2`;

    doc.text(leftLabel, 12, 285.2);
    doc.text(centerLabel, 126, 285.2, { align: 'center' });
    doc.text(rightLabel, 198, 285.2, { align: 'right' });
  };

  // ==========================================
  // PAGE 1: TECHNICAL SPECIFICATION & COST DRAFT
  // ==========================================
  drawWatermark();
  drawPageFrameAndFooter(1);

  // Header Banner
  doc.setFillColor(...darkSurface);
  doc.rect(12, 12, 186, 15.5, 'F');
  doc.setFillColor(...mutedCyan);
  doc.rect(12, 12, 3, 15.5, 'F');

  doc.setFont('Helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(255, 255, 255);
  safeText(doc, 'TECHNICAL PACKAGING SPECIFICATION SHEET', 18, 18.8);

  doc.setFont('Helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(215, 221, 226);
  doc.text(
    fitTextToWidth(doc, `PackCraft Studio | ${projectName} | Version ${configVersion || 'v1.0'}`, 125),
    18,
    24.2
  );

  doc.setFont('Helvetica', 'bold');
  doc.setFontSize(7.2);
  if (isProductionReady) {
    doc.setTextColor(150, 220, 190);
    safeText(doc, 'LOCAL DRAFT', 194, 18.8, { align: 'right' });
  } else {
    doc.setTextColor(232, 184, 116);
    safeText(doc, 'DRAFT OUTPUT', 194, 18.8, { align: 'right' });
  }

  // Metadata bar
  let currentY = 32.5;
  doc.setFontSize(8);
  doc.setTextColor(45, 55, 65);
  doc.setFont('Helvetica', 'bold');
  safeText(doc, 'Project ID:', 12, currentY);
  doc.setFont('Helvetica', 'normal');
  doc.text(fitTextToWidth(doc, projectId || '-', 42), 31, currentY);

  doc.setFont('Helvetica', 'bold');
  safeText(doc, 'Generated:', 78, currentY);
  doc.setFont('Helvetica', 'normal');
  const genStamp =
    new Date().toLocaleDateString('en-US') +
    ' ' +
    new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false });
  safeText(doc, genStamp, 97, currentY);

  doc.setFont('Helvetica', 'bold');
  safeText(doc, 'Pack:', 142, currentY);
  doc.setFont('Helvetica', 'normal');
  safeText(doc, `${packLayout} (${count} units) | ${assignedCount}/${count} assigned`, 152, currentY);

  currentY += 4.8;
  doc.setFont('Helvetica', 'bold');
  doc.setFontSize(7.8);
  doc.setTextColor(45, 55, 65);
  safeText(doc, 'Local Approval Draft:', 12, currentY);

  const hasIncompleteReviewerDetails = (approvals || []).slice(0, 3).some(
    (a) => !a.personName?.trim() || !a.date?.trim() || !a.comment?.trim()
  );

  const approvalSummaryText =
    approvedCount === 3
      ? hasIncompleteReviewerDetails
        ? '3/3 local records saved · reviewer details incomplete'
        : '3/3 local records saved'
      : `${approvedCount}/3 local records saved · reviewer details incomplete`;

  if (approvedCount === 3 && !hasIncompleteReviewerDetails) {
    doc.setTextColor(34, 130, 82);
  } else {
    doc.setTextColor(160, 108, 38);
  }
  safeText(doc, approvalSummaryText, 45, currentY);

  currentY += 3.8;
  doc.setFont('Helvetica', 'normal');
  doc.setFontSize(7.0);
  doc.setTextColor(92, 102, 112);
  safeText(
    doc,
    '(No external identity verification; no legal or contractual approval.)',
    45,
    currentY
  );

  doc.setTextColor(45, 55, 65);
  doc.setDrawColor(215, 222, 228);
  doc.setLineWidth(0.2);
  doc.line(12, 43.8, 198, 43.8);

  // Section 1: Core Design Configuration
  currentY = 48.5;
  doc.setFont('Helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(...steelBlue);
  safeText(doc, '1. CORE DESIGN CONFIGURATION', 12, currentY);

  const tableData1: [string, string, string][] = [
    ['Parameter', 'Configured Value', 'Notes'],
    ['Structure & Layout', `${formatType(packagingType)} (${packLayout})`, `${count} canister positions`],
    ['Canister Dimensions', `${formatNum(canDiameter)} cm x ${formatNum(canHeight)} cm`, 'Diameter x Height'],
    ['Box Exterior (L x W x H)', `${formatNum(cartonLength)} x ${formatNum(cartonWidth)} x ${formatNum(cartonHeight)} cm`, 'Outer folded envelope'],
    ['Glue Flap / Bleed / Tol.', `${formatNum(glueFlapWidth)} cm / ${formatNum(bleedMm, 1)} mm / ${formatNum(toleranceMm, 1)} mm`, 'Production allowance'],
    ['Board Area & Empty Wt.', `${formatNum(cost.areaSqM, 4)} m2 / ${formatNum(cost.emptyBoardWeightKg, 3)} kg`, 'Estimated unfolded blank'],
  ];

  let tableY = currentY + 2;
  doc.setFontSize(8);
  tableData1.forEach((row, rowIndex) => {
    const isHeader = rowIndex === 0;
    const bgY = tableY + rowIndex * 5.2;
    if (isHeader) {
      doc.setFillColor(...steelBlue);
      doc.rect(12, bgY, 186, 5.2, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFont('Helvetica', 'bold');
    } else {
      doc.setTextColor(50, 60, 68);
      doc.setFont('Helvetica', 'normal');
    }
    doc.text(fitTextToWidth(doc, row[0], 44), 14, bgY + 3.7);
    doc.text(fitTextToWidth(doc, row[1], 74), 60, bgY + 3.7);
    doc.text(fitTextToWidth(doc, row[2], 56), 138, bgY + 3.7);
    doc.setDrawColor(218, 224, 229);
    doc.line(12, bgY + 5.2, 198, bgY + 5.2);
  });

  // Section 2: Materials, Printing & Estimated Cost
  currentY = tableY + tableData1.length * 5.2 + 5;
  doc.setFont('Helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(...steelBlue);
  safeText(doc, '2. MATERIALS, PRINTING & ESTIMATED COST', 12, currentY);

  const tableData2: [string, string, string][] = [
    ['Specification', 'Selected Value', 'Cost / Estimate Detail'],
    ['Board Stock', `${formatMaterial(outerMaterial)} (${materialWeight})`, `Caliper: ${materialThickness}`],
    ['Printing & Inks', `${printingMethod.toUpperCase()} (${colorsCount} colors)`, `Coating: ${coatingOption}`],
    [
      'Order Quantity',
      `${(specs.costSettings?.orderQuantity || 1000).toLocaleString()} units`,
      `Waste: ${specs.costSettings?.wastePercent ?? 5}% | Margin: ${specs.costSettings?.marginPercent ?? 15}%`,
    ],
    [
      'Est. Unit / Order Quote',
      `${formatCurrency(cost.quotedPricePerUnitUsd, cost.currency, 3)} / unit`,
      `Total ~ ${formatCurrency(cost.totalOrderQuotedUsd, cost.currency, 0)} (Planning Est.)`,
    ],
  ];

  tableY = currentY + 2;
  doc.setFontSize(8);
  tableData2.forEach((row, rowIndex) => {
    const isHeader = rowIndex === 0;
    const bgY = tableY + rowIndex * 5.2;
    if (isHeader) {
      doc.setFillColor(...darkSurface);
      doc.rect(12, bgY, 186, 5.2, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFont('Helvetica', 'bold');
    } else {
      doc.setTextColor(50, 60, 68);
      doc.setFont('Helvetica', 'normal');
    }
    doc.text(fitTextToWidth(doc, row[0], 44), 14, bgY + 3.7);
    doc.text(fitTextToWidth(doc, row[1], 70), 60, bgY + 3.7);
    doc.text(fitTextToWidth(doc, row[2], 62), 132, bgY + 3.7);
    doc.setDrawColor(218, 224, 229);
    doc.line(12, bgY + 5.2, 198, bgY + 5.2);
  });

  // Section 3: Dynamic Variants Matrix (fits up to 9 slots cleanly in 3x3)
  currentY = tableY + tableData2.length * 5.2 + 5;
  doc.setFont('Helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(...steelBlue);
  safeText(doc, `3. STAGE VARIANTS (${assignedCount}/${count} ASSIGNED FOR ${packLayout})`, 12, currentY);

  const variantRows: [string, string, string][] = [['Slot', 'Variant Name', 'Color / Volume / Artwork']];
  for (let i = 0; i < count; i++) {
    const v = activeVariants[i];
    const isAssigned = Boolean(v?.name?.trim());
    variantRows.push([
      `Can #${i + 1}`,
      isAssigned ? v.name.trim() : 'Variant not assigned',
      v
        ? `${v.colorHex} | ${formatNum(v.volumeLiters, 2)} L | ${v.sku || '-'} | ${v.artwork ? v.artwork.fileName : 'No artwork'}`
        : 'Variant not assigned',
    ]);
  }

  tableY = currentY + 2;
  const variantRowH = 4.3;
  doc.setFontSize(7.5);
  variantRows.forEach((row, rowIndex) => {
    const isHeader = rowIndex === 0;
    const bgY = tableY + rowIndex * variantRowH;
    if (isHeader) {
      doc.setFillColor(...kraftAmber);
      doc.rect(12, bgY, 186, variantRowH, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFont('Helvetica', 'bold');
    } else {
      doc.setTextColor(50, 60, 68);
      doc.setFont('Helvetica', 'normal');
    }
    doc.text(fitTextToWidth(doc, row[0], 20), 14, bgY + 3.1);
    doc.text(fitTextToWidth(doc, row[1], 66), 38, bgY + 3.1);
    doc.text(fitTextToWidth(doc, row[2], 84), 108, bgY + 3.1);
    doc.setDrawColor(222, 227, 232);
    doc.line(12, bgY + variantRowH, 198, bgY + variantRowH);
  });

  // Section 4 & 5: Structural Features & Engineering Notes
  currentY = Math.min(182, tableY + variantRows.length * variantRowH + 5.5);
  doc.setFont('Helvetica', 'bold');
  doc.setFontSize(9.2);
  doc.setTextColor(...steelBlue);
  safeText(doc, '4. STRUCTURAL FEATURES', 12, currentY);
  safeText(doc, '5. ENGINEERING NOTES', 106, currentY);

  doc.setFontSize(7.8);
  doc.setTextColor(55, 65, 75);
  doc.setFont('Helvetica', 'normal');
  const extraY = currentY + 4;
  safeText(doc, `- Reinforced Base: ${reinforcedBottom ? 'Yes' : 'No'}`, 14, extraY);
  safeText(doc, `- Carry Finger Holes: ${fingerHoles ? 'Yes' : 'No'}`, 14, extraY + 3.7);
  safeText(doc, `- Internal Dividers: ${flavorDividers ? 'Yes' : 'No'}`, 14, extraY + 7.4);
  safeText(doc, `- Moisture Barrier: ${moistureBarrier ? 'Yes' : 'No'}`, 14, extraY + 11.1);
  safeText(doc, `- Tear Perforation: ${tearPerforation ? 'Yes' : 'No'}`, 14, extraY + 14.8);

  const safeNotes = toPdfSafeText(notes) || 'No additional engineering notes provided.';
  const splitNotes = doc.splitTextToSize(safeNotes, 88);
  doc.text(splitNotes.slice(0, 4), 106, extraY);

  // Draft readiness indicator above disclaimer when variants or geometry are incomplete
  if (!isProductionReady) {
    doc.setFillColor(250, 244, 234);
    doc.setDrawColor(194, 138, 69);
    doc.setLineWidth(0.25);
    doc.rect(12, 208, 186, 8.5, 'FD');
    doc.setFont('Helvetica', 'bold');
    doc.setFontSize(7.4);
    doc.setTextColor(128, 82, 28);
    const issues: string[] = [];
    if (missingVariants > 0) issues.push(`${missingVariants} variant(s) missing (${assignedCount}/${count} assigned)`);
    if (!isGeometryValid) issues.push(`${errorWarnings.length} blocking geometry error(s)`);
    if (approvedCount < 3) issues.push(`${approvedCount}/3 local approvals recorded`);
    doc.text(
      fitTextToWidth(doc, `DRAFT STATUS: ${issues.join(' | ') || 'Pending pre-press check'}`, 180),
      15,
      213.4
    );
  }

  // Plain demo disclaimer directly above local approval summary box
  doc.setFont('Helvetica', 'normal');
  doc.setFontSize(7.2);
  doc.setTextColor(96, 104, 112);
  const disclaimerLines = doc.splitTextToSize(
    'This is a demo-generated document for portfolio/demonstration purposes only. No real approval, contract, or manufacturing agreement exists.',
    186
  );
  doc.text(disclaimerLines.slice(0, 2), 12, 222);

  // Bottom Local Approval Draft Box (y=231..275, safely above footer y=280.5)
  const signY = 231;
  doc.setLineWidth(0.3);
  doc.setDrawColor(160, 170, 180);
  doc.setFillColor(248, 250, 252);
  doc.rect(12, signY, 186, 44, 'FD');

  doc.setFont('Helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(...darkSurface);
  safeText(doc, 'LOCAL APPROVAL DRAFT & SPECIFICATION REVIEW SUMMARY', 15, signY + 4.8);

  doc.setFont('Helvetica', 'normal');
  doc.setFontSize(7);
  doc.setTextColor(78, 88, 98);
  safeText(
    doc,
    'Local browser-only review log. No external identity verification; no legal or contractual approval.',
    15,
    signY + 8.8
  );

  (approvals || []).slice(0, 3).forEach((entry, idx) => {
    const colX = 15 + idx * 61;
    const statusLabel = getLocalApprovalSummaryLabel(entry);
    doc.setFont('Helvetica', 'bold');
    doc.setFontSize(7.6);
    doc.setTextColor(...darkSurface);
    safeText(doc, entry.role, colX, signY + 14.5);

    const isComplete = Boolean(
      entry.personName?.trim() && entry.date?.trim() && entry.comment?.trim()
    );
    doc.setFontSize(6.4);
    if (entry.status === 'Approved') {
      doc.setTextColor(isComplete ? 34 : 158, isComplete ? 120 : 108, isComplete ? 80 : 36);
    } else if (entry.status === 'Rejected') {
      doc.setTextColor(156, 55, 45);
    } else {
      doc.setTextColor(158, 108, 36);
    }
    doc.text(fitTextToWidth(doc, statusLabel, 58), colX, signY + 18.6);

    doc.setFont('Helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(75, 85, 95);
    const reviewerText = entry.personName?.trim() ? entry.personName.trim() : 'Pending information';
    const dateText = entry.date?.trim() ? entry.date.trim() : 'Pending information';
    const commentText = entry.comment?.trim() ? entry.comment.trim() : 'None';

    doc.text(fitTextToWidth(doc, `Name: ${reviewerText}`, 58), colX, signY + 23);
    doc.text(fitTextToWidth(doc, `Date: ${dateText}`, 58), colX, signY + 26.8);
    doc.text(fitTextToWidth(doc, `Note: ${commentText}`, 58), colX, signY + 30.6);
  });

  doc.setDrawColor(200, 208, 214);
  doc.line(15, signY + 34, 195, signY + 34);
  doc.setFont('Helvetica', 'normal');
  doc.setFontSize(7.2);
  doc.setTextColor(75, 85, 95);
  safeText(doc, 'Vendor Pre-Press Reviewer: ___________________________', 15, signY + 40);
  safeText(doc, 'Date: ____ / ____ / 2026', 142, signY + 40);

  // ==========================================
  // PAGE 2: TECHNICAL CAD DIELINE SHEET
  // ==========================================
  doc.addPage();
  drawWatermark();
  drawPageFrameAndFooter(2);

  const geom = buildDielineGeometry(specs);

  // Page 2 Header Banner
  doc.setFillColor(...darkSurface);
  doc.rect(12, 12, 186, 12, 'F');
  doc.setFillColor(...mutedCyan);
  doc.rect(12, 12, 3, 12, 'F');
  doc.setFont('Helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(255, 255, 255);
  doc.text(
    fitTextToWidth(doc, `CAD DIELINE SHEET 02 - ${formatType(packagingType).toUpperCase()} (${packLayout})`, 140),
    18,
    19.4
  );

  // CAD Sheet Canvas Box & Subtle 10mm Grid
  const sheetX = 12;
  const sheetY = 27;
  const sheetW = 186;
  const sheetH = 169;
  doc.setDrawColor(208, 216, 222);
  doc.setLineWidth(0.25);
  doc.rect(sheetX, sheetY, sheetW, sheetH);

  doc.setDrawColor(237, 241, 244);
  doc.setLineWidth(0.1);
  for (let gx = sheetX + 10; gx < sheetX + sheetW; gx += 10) {
    doc.line(gx, sheetY, gx, sheetY + sheetH);
  }
  for (let gy = sheetY + 10; gy < sheetY + sheetH; gy += 10) {
    doc.line(sheetX, gy, sheetX + sheetW, gy);
  }

  // Compute tight bounding box across all shared geometry elements so Page 2 matches 2D SVG cleanly
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  const expandBounds = (px: number, py: number) => {
    if (!Number.isFinite(px) || !Number.isFinite(py)) return;
    if (px < minX) minX = px;
    if (px > maxX) maxX = px;
    if (py < minY) minY = py;
    if (py > maxY) maxY = py;
  };

  geom.lines.forEach((l) => {
    expandBounds(l.x1, l.y1);
    expandBounds(l.x2, l.y2);
  });
  const parsedPaths = geom.paths.map((p) => svgPathToSubpaths(p.d));
  parsedPaths.forEach((subpaths) =>
    subpaths.forEach((poly) => poly.forEach((pt) => expandBounds(pt.x, pt.y)))
  );
  geom.circles.forEach((c) => {
    expandBounds(c.cx - c.r, c.cy - c.r);
    expandBounds(c.cx + c.r, c.cy + c.r);
  });
  if (exportOptions?.includeBleed) {
    expandBounds(geom.bleedRect.x, geom.bleedRect.y);
    expandBounds(geom.bleedRect.x + geom.bleedRect.width, geom.bleedRect.y + geom.bleedRect.height);
  }
  geom.dimensions.forEach((d) => {
    expandBounds(d.x1 - (d.vertical ? 14 : 0), d.y1 - (d.vertical ? 0 : 12));
    expandBounds(d.x2 + (d.vertical ? 14 : 0), d.y2 + (d.vertical ? 0 : 12));
  });

  if (!Number.isFinite(minX) || maxX <= minX || maxY <= minY) {
    minX = 40;
    minY = 40;
    maxX = 760;
    maxY = 460;
  }

  const targetX = sheetX + 10;
  const targetY = sheetY + 9;
  const targetW = sheetW - 22;
  const targetH = sheetH - 18;
  const k = Math.min(targetW / (maxX - minX), targetH / (maxY - minY));
  const bboxCx = (minX + maxX) / 2;
  const bboxCy = (minY + maxY) / 2;
  const destCx = targetX + targetW / 2;
  const destCy = targetY + targetH / 2;

  const mapX = (sx: number) => destCx + (sx - bboxCx) * k;
  const mapY = (sy: number) => destCy + (sy - bboxCy) * k;

  // Actual drawing scale ratio (1 : realMm / drawnMm)
  const pdfMmPerCm = geom.scale * k;
  const scaleDenom = pdfMmPerCm > 0 ? (10 / pdfMmPerCm).toFixed(1) : '5.0';

  doc.setFont('Helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(215, 221, 226);
  safeText(doc, `SCALE 1:${scaleDenom} | METRIC CM/MM`, 194, 19.4, { align: 'right' });

  // 1. Subtle glue flap tint
  if (geom.gluePolygonPoints) {
    const pts = geom.gluePolygonPoints
      .trim()
      .split(/\s+/)
      .map((pair) => {
        const [px, py] = pair.split(',').map(Number);
        return { x: mapX(px), y: mapY(py) };
      })
      .filter((pt) => Number.isFinite(pt.x) && Number.isFinite(pt.y));
    if (pts.length >= 3) {
      doc.setFillColor(232, 238, 242);
      const deltas = pts.slice(1).map((pt, idx) => [pt.x - pts[idx].x, pt.y - pts[idx].y]);
      // Closed polygon shading
      (doc as unknown as { lines: (lines: number[][], x: number, y: number, scale?: [number, number], style?: string, closed?: boolean) => void }).lines(
        deltas,
        pts[0].x,
        pts[0].y,
        [1, 1],
        'F',
        true
      );
    }
  }

  // 2. Bleed box (Kraft amber dash-dot)
  if (exportOptions?.includeBleed) {
    doc.setDrawColor(...kraftAmber);
    doc.setLineWidth(0.24);
    doc.setLineDashPattern([1.8, 1.0, 0.5, 1.0], 0);
    doc.rect(
      mapX(geom.bleedRect.x),
      mapY(geom.bleedRect.y),
      geom.bleedRect.width * k,
      geom.bleedRect.height * k
    );
    doc.setLineDashPattern([], 0);
  }

  // 3. Safe zone box (Sage green dotted)
  doc.setDrawColor(...sageGreen);
  doc.setLineWidth(0.22);
  doc.setLineDashPattern([0.6, 1.2], 0);
  doc.rect(
    mapX(geom.safeRect.x),
    mapY(geom.safeRect.y),
    geom.safeRect.width * k,
    geom.safeRect.height * k
  );
  doc.setLineDashPattern([], 0);

  // 4. Crease and perforation lines
  geom.lines.forEach((l) => {
    if (l.layer === 'CREASE' && !showCreaseLines) return;
    if (l.layer === 'PERFORATION' && !tearPerforation) return;
    if (l.layer === 'PERFORATION') {
      doc.setDrawColor(...kraftAmber);
      doc.setLineWidth(0.28);
      doc.setLineDashPattern([0.8, 1.0], 0);
    } else {
      doc.setDrawColor(92, 118, 134);
      doc.setLineWidth(0.26);
      doc.setLineDashPattern([1.6, 1.0], 0);
    }
    doc.line(mapX(l.x1), mapY(l.y1), mapX(l.x2), mapY(l.y2));
  });
  doc.setLineDashPattern([], 0);

  // 5. Cut outlines (Crisp solid steel-navy)
  if (showCutLines) {
    doc.setDrawColor(...darkSurface);
    doc.setLineWidth(0.42);
    parsedPaths.forEach((subpaths) => {
      subpaths.forEach((poly) => {
        for (let idx = 1; idx < poly.length; idx++) {
          doc.line(mapX(poly[idx - 1].x), mapY(poly[idx - 1].y), mapX(poly[idx].x), mapY(poly[idx].y));
        }
      });
    });
  }

  // 6. Canister footprints & cut holes
  geom.circles.forEach((c) => {
    const cx = mapX(c.cx);
    const cy = mapY(c.cy);
    const r = c.r * k;
    if (c.layer === 'CUT') {
      doc.setDrawColor(...darkSurface);
      doc.setLineWidth(0.35);
      doc.setLineDashPattern([], 0);
      doc.circle(cx, cy, r);
    } else {
      doc.setDrawColor(115, 136, 148);
      doc.setLineWidth(0.2);
      doc.setLineDashPattern([0.9, 1.1], 0);
      doc.circle(cx, cy, r);
      doc.setLineDashPattern([], 0);
    }
    if (c.label) {
      doc.setFont('Helvetica', 'normal');
      doc.setFontSize(5.5);
      doc.setTextColor(78, 96, 108);
      safeText(doc, c.label, cx, cy + 1, { align: 'center' });
    }
  });

  // 7. Panel Labels (FRONT, SIDE, BACK, SIDE, etc.)
  doc.setFont('Helvetica', 'bold');
  doc.setFontSize(6.3);
  doc.setTextColor(45, 64, 76);
  geom.panelLabels.forEach((lb) => {
    safeText(doc, lb.text, mapX(lb.x), mapY(lb.y), { align: 'center' });
  });

  // 8. Dimension lines with crisp ticks and metric labels
  geom.dimensions.forEach((d) => {
    const x1 = mapX(d.x1);
    const y1 = mapY(d.y1);
    const x2 = mapX(d.x2);
    const y2 = mapY(d.y2);

    doc.setDrawColor(...steelBlue);
    doc.setLineWidth(0.24);
    doc.line(x1, y1, x2, y2);

    // End ticks
    const tick = 1.2;
    if (d.vertical) {
      doc.line(x1 - tick, y1, x1 + tick, y1);
      doc.line(x2 - tick, y2, x2 + tick, y2);
    } else {
      doc.line(x1, y1 - tick, x1, y1 + tick);
      doc.line(x2, y2 - tick, x2, y2 + tick);
    }

    doc.setFont('Helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.setTextColor(...darkSurface);
    const midX = (x1 + x2) / 2;
    const midY = (y1 + y2) / 2;
    if (d.vertical) {
      const span = Math.abs(y2 - y1);
      if (span < 18) {
        safeText(doc, d.label, x1 + 2.2, midY + 1, { align: 'left' });
      } else {
        safeText(doc, d.label, midX + 5.0, midY, { align: 'center', angle: 90 });
      }
    } else {
      const span = Math.abs(x2 - x1);
      if (span < 12) {
        safeText(doc, d.label, x1, midY - 2.0, { align: 'right' });
      } else {
        safeText(doc, d.label, midX, midY - 1.8, { align: 'center' });
      }
    }
  });

  // Compact CAD Legend & Scale/Unit Key (y=199..224)
  const legY = 199;
  doc.setFillColor(246, 248, 250);
  doc.setDrawColor(190, 200, 208);
  doc.setLineWidth(0.25);
  doc.rect(12, legY, 186, 25, 'FD');

  doc.setFont('Helvetica', 'bold');
  doc.setFontSize(7.2);
  doc.setTextColor(...darkSurface);
  safeText(doc, 'DIELINE LEGEND & METRIC PARAMETERS', 15, legY + 4.8);

  doc.setFont('Helvetica', 'normal');
  doc.setFontSize(6.8);
  safeText(doc, `Scale 1:${scaleDenom} | Units: cm (panels) / mm (bleed & tol)`, 195, legY + 4.8, {
    align: 'right',
  });

  // 4-item legend swatches row (y = legY + 11.5)
  const itemY = legY + 11.2;
  // Cut line
  doc.setDrawColor(...darkSurface);
  doc.setLineWidth(0.45);
  doc.setLineDashPattern([], 0);
  doc.line(15, itemY - 0.8, 24, itemY - 0.8);
  doc.setTextColor(45, 58, 68);
  safeText(doc, 'Cut line (solid)', 26, itemY);

  // Crease / Fold line
  doc.setDrawColor(92, 118, 134);
  doc.setLineWidth(0.3);
  doc.setLineDashPattern([1.6, 1.0], 0);
  doc.line(58, itemY - 0.8, 67, itemY - 0.8);
  doc.setLineDashPattern([], 0);
  safeText(doc, 'Crease / Fold line', 69, itemY);

  // Bleed
  doc.setDrawColor(...kraftAmber);
  doc.setLineWidth(0.3);
  doc.setLineDashPattern([1.6, 0.8, 0.5, 0.8], 0);
  doc.line(106, itemY - 0.8, 115, itemY - 0.8);
  doc.setLineDashPattern([], 0);
  safeText(doc, `Bleed (${formatNum(bleedMm, 1)} mm)`, 117, itemY);

  // Safe zone
  doc.setDrawColor(...sageGreen);
  doc.setLineWidth(0.3);
  doc.setLineDashPattern([0.6, 1.2], 0);
  doc.line(151, itemY - 0.8, 160, itemY - 0.8);
  doc.setLineDashPattern([], 0);
  safeText(doc, 'Safe zone (3.0 mm)', 162, itemY);

  // Technical spec row inside legend (y = legY + 17.5 & +22)
  doc.setDrawColor(218, 225, 230);
  doc.line(15, legY + 14, 195, legY + 14);
  doc.setFontSize(6.8);
  doc.setTextColor(70, 82, 92);
  safeText(
    doc,
    `Outer Carton: ${formatNum(cartonLength)} x ${formatNum(cartonWidth)} x ${formatNum(cartonHeight)} cm | Glue Flap: ${formatNum(glueFlapWidth)} cm | Unfolded Blank: ${formatNum(geom.totalWidthCm, 2)} x ${formatNum(geom.totalHeightCm, 2)} cm`,
    15,
    legY + 18.4
  );
  safeText(
    doc,
    `Tolerance: +/- ${formatNum(toleranceMm, 1)} mm | Perforation: ${tearPerforation ? `${formatNum(perforationPitchMm, 1)} mm pitch` : 'Off'} | Bleed Box: ${exportOptions?.includeBleed ? 'Included' : 'Hidden'}`,
    15,
    legY + 22.6
  );

  // Page 2 Engineering Title Block (y=228..274, safely above footer y=280.5)
  const blockY = 228;
  doc.setDrawColor(...darkSurface);
  doc.setLineWidth(0.28);
  doc.rect(12, blockY, 186, 46);
  doc.line(90, blockY, 90, blockY + 46);
  doc.line(156, blockY, 156, blockY + 46);
  doc.line(12, blockY + 20, 90, blockY + 20);

  // Left block
  doc.setFont('Helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(...darkSurface);
  safeText(doc, 'PACKCRAFT STUDIO', 15, blockY + 5.8);
  doc.setFont('Helvetica', 'normal');
  doc.setFontSize(7);
  doc.text(fitTextToWidth(doc, `${projectName} (${packLayout}, ${count} units)`, 72), 15, blockY + 10.8);
  doc.text(fitTextToWidth(doc, `Structure: ${formatType(packagingType)}`, 72), 15, blockY + 15.8);

  doc.text(fitTextToWidth(doc, `Board: ${formatMaterial(outerMaterial)} (${materialWeight})`, 72), 15, blockY + 26.5);
  safeText(doc, `Caliper: ${materialThickness} | Bleed: ${formatNum(bleedMm, 1)} mm`, 15, blockY + 32);
  safeText(doc, `Print: ${printingMethod.toUpperCase()} (${colorsCount} colors, ${coatingOption})`, 15, blockY + 37.5);
  safeText(doc, `Variants: ${assignedCount}/${count} assigned`, 15, blockY + 43);

  // Center block: Local Approval Draft Status (never standalone APPROVED)
  doc.setFont('Helvetica', 'bold');
  doc.setFontSize(7.4);
  doc.setTextColor(...darkSurface);
  safeText(doc, 'LOCAL APPROVAL DRAFT:', 93, blockY + 5.8);
  doc.setFont('Helvetica', 'normal');
  doc.setFontSize(5.0);
  doc.setTextColor(92, 102, 112);
  safeText(doc, 'No external identity verification; no legal or contractual approval.', 93, blockY + 10.2);

  (approvals || []).slice(0, 3).forEach((a, i) => {
    const rowTop = blockY + 16 + i * 10;
    const statusLabel = getLocalApprovalSummaryLabel(a);
    const reviewerLine = `${a.personName?.trim() || 'Pending information'} | ${a.date?.trim() || 'Pending info'}`;

    doc.setFont('Helvetica', 'bold');
    doc.setFontSize(5.5);
    doc.setTextColor(...darkSurface);
    doc.text(fitTextToWidth(doc, `${a.role}: ${statusLabel}`, 62), 93, rowTop);

    doc.setFont('Helvetica', 'normal');
    doc.setFontSize(5.4);
    doc.setTextColor(85, 95, 105);
    doc.text(fitTextToWidth(doc, reviewerLine, 62), 93, rowTop + 4);
  });

  // Right block: Revision & Units metadata
  doc.setFont('Helvetica', 'bold');
  doc.setFontSize(7.8);
  doc.setTextColor(...darkSurface);
  doc.text(fitTextToWidth(doc, `REV ${configVersion || 'v1.0'}`, 38), 159, blockY + 6.5);
  doc.setFont('Helvetica', 'normal');
  doc.setFontSize(6.9);
  doc.text(fitTextToWidth(doc, `ID: ${projectId || '-'}`, 38), 159, blockY + 13);
  safeText(doc, `SCALE: 1:${scaleDenom}`, 159, blockY + 19.5);
  safeText(doc, 'UNITS: CM / MM', 159, blockY + 26);
  safeText(doc, `TOL: ${formatNum(toleranceMm, 1)} MM`, 159, blockY + 32.5);
  safeText(doc, `GLUE: ${formatNum(glueFlapWidth, 1)} CM`, 159, blockY + 39);

  return doc;
}

export const generateSpecsPDFChecklist = (specs: PackagingSpecs): { isDraft: boolean } => {
  const blob = generateSpecsPDFBlob(specs);
  const { count } = LAYOUT_CONFIG[specs.packLayout] || LAYOUT_CONFIG['2x2'];
  const missingVariants = Math.max(
    0,
    count - (specs.variants || []).slice(0, count).filter((v) => v?.name?.trim().length > 0).length
  );
  const hasErrors = validatePackagingSpecs(specs).some((w) => w.severity === 'error');
  const approvedCount = (specs.approvals || []).filter((a) => a.status === 'Approved').length;
  const isDraft = hasErrors || missingVariants > 0 || approvedCount < 3;
  const suffix = isDraft ? '-draft' : '';
  const filename = `packcraft-${specs.projectId || specs.packagingType}-${specs.packLayout}${suffix}.pdf`;

  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);

  return { isDraft };
};

export const generateSpecsPDFBlob = (specs: PackagingSpecs): Blob => {
  const doc = createSpecsPDFDocument(specs);
  return doc.output('blob');
};

export const buildBOMCsvString = (specs: PackagingSpecs): string => {
  const { count } = LAYOUT_CONFIG[specs.packLayout] || LAYOUT_CONFIG['2x2'];
  const cost = calculateCostBreakdown(specs);

  const humanType = specs.packagingType === 'closed_box_2x2' ? 'Closed Box Carton' : specs.packagingType === 'basket_handle' ? 'Basket Carrier with Handle' : 'Tension Sleeve Wrap';
  const humanMaterial = specs.outerMaterial === 'pure_kraft' ? 'Unbleached Kraft Board' : specs.outerMaterial === 'solid_sulfate' ? 'Solid Bleached Sulfate (SBB)' : specs.outerMaterial === 'recyclable_gd2' ? 'Recycled Board GD2' : 'Bleed Underlay';
  const humanPrint = specs.printingMethod === 'offset' ? 'Litho Offset (High Detail)' : specs.printingMethod === 'flexo' ? 'High-Speed Flexography' : 'Digital Latex (Short Run)';
  const humanCoating = specs.coatingOption === 'matte' ? 'Protective Matte Varnish' : specs.coatingOption === 'gloss' ? 'High Gloss Varnish' : specs.coatingOption === 'uv_selective' ? 'Selective Spot UV' : specs.coatingOption === 'soft_touch' ? 'Soft-Touch Lamination' : 'Uncoated Raw Board';

  const rows: string[][] = [
    ['Project Name', specs.projectName, '-', 'PackCraft Studio configuration'],
    ['Project ID', specs.projectId, '-', 'Local project identifier'],
    ['Version', specs.configVersion, '-', 'Configuration revision'],
    ['Structure Type', humanType, '-', 'Primary carton geometry'],
    ['Pack Layout', specs.packLayout, `${count} cans`, 'Multi-pack matrix'],
    ['Can Diameter', formatNum(specs.canDiameter), 'cm', 'Container outer diameter'],
    ['Can Height', formatNum(specs.canHeight), 'cm', 'Container height'],
    ['Carton Length (L)', formatNum(specs.cartonLength), 'cm', 'X-axis box dimension'],
    ['Carton Width (W)', formatNum(specs.cartonWidth), 'cm', 'Y-axis box dimension'],
    ['Carton Height (H)', formatNum(specs.cartonHeight), 'cm', 'Z-axis box dimension'],
    ['Glue Flap Width', formatNum(specs.glueFlapWidth), 'cm', 'Adhesive seam allowance'],
    ['Bleed / Tolerance', `${formatNum(specs.bleedMm, 1)} / ${formatNum(specs.toleranceMm, 1)}`, 'mm', 'Print bleed & folding tolerance'],
    ['Board Stock', humanMaterial, '-', 'Outer carton board grade'],
    ['Board Weight', specs.materialWeight, '-', 'Grammage'],
    ['Board Thickness', specs.materialThickness, '-', 'Caliper'],
    ['Printing Method', humanPrint, '-', 'Ink transfer method'],
    ['Colors Count', String(specs.colorsCount), 'colors', 'Process + spot ink channels'],
    ['Protective Coating', humanCoating, '-', 'Surface finish'],
    ['Board Area / Unit', formatNum(cost.areaSqM, 4), 'm2', 'Estimated unfolded area'],
    ['Order Quantity', String(specs.costSettings.orderQuantity), 'units', 'Planned run size'],
    ['Est. Quoted Price / Unit', formatCurrency(cost.quotedPricePerUnitUsd, cost.currency, 2), cost.currency, 'Approximate planning estimate'],
    ['Est. Total Order Quote', formatCurrency(cost.totalOrderQuotedUsd, cost.currency, 2), cost.currency, 'Approximate planning estimate'],
  ];

  specs.variants.slice(0, count).forEach((v, idx) => {
    rows.push([
      `Can #${idx + 1}`,
      v.name?.trim() || 'Variant not assigned',
      `${formatNum(v.volumeLiters, 2)} L`,
      `Color ${v.colorHex} | SKU ${v.sku || '-'} | Artwork: ${v.artwork?.fileName || 'None'}`,
    ]);
  });

  specs.approvals.forEach((a) => {
    rows.push([
      `Local Approval Draft (${a.role})`,
      getLocalApprovalSummaryLabel(a),
      a.date?.trim() || 'Pending information',
      `Reviewer: ${a.personName?.trim() || 'Pending information'} | ${a.comment || 'No external identity verification'}`,
    ]);
  });

  rows.push(['Notes', specs.notes.replace(/;/g, ',').replace(/\n/g, ' '), '-', 'Engineering annotations']);

  let csv = 'Parameter;Value;Unit;Description\r\n';
  rows.forEach((r) => {
    csv += `${r[0]};${r[1]};${r[2]};${r[3]}\r\n`;
  });
  return csv;
};

export const exportSpecsToCSV = (specs: PackagingSpecs) => {
  const csvContent = 'data:text/csv;charset=utf-8,' + encodeURIComponent(buildBOMCsvString(specs));
  const link = document.createElement('a');
  link.setAttribute('href', csvContent);
  link.setAttribute('download', `packcraft-bom-${specs.projectId || specs.packagingType}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
};
