import JSZip from 'jszip';
import { LAYOUT_CONFIG, PackagingSpecs } from '../types';
import { buildDielineGeometry } from './dielineGeometry';
import { buildBOMCsvString, generateSpecsPDFBlob } from './pdfGenerator';
import { formatNum } from './validation';

function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function buildDielineSVGString(specs: PackagingSpecs): string {
  const geom = buildDielineGeometry(specs);
  const {
    includeCropMarks = true,
    includeBleed = true,
    includeRegistrationMarks = true,
  } = specs.exportOptions || {};
  const { blankHeightCm, polylines, lines, circles } = geom.dxfEntitiesCm;

  // Export SVG in 1:1 metric millimeters directly from the same dxfEntitiesCm source as DXF
  const marginMm = 28;
  const blankWidthMm = geom.totalWidthCm * 10;
  const blankHeightMm = blankHeightCm * 10;
  const svgWidthMm = blankWidthMm + marginMm * 2;
  const svgHeightMm = blankHeightMm + marginMm * 2;
  const bleedMm = specs.bleedMm || 3;

  const toSvgX = (xCm: number) => formatNum(marginMm + xCm * 10, 2);
  const toSvgY = (yCm: number) => formatNum(marginMm + yCm * 10, 2);

  const polylinesXml = polylines
    .map((poly) => {
      if (poly.layer === 'CUT' && !specs.showCutLines) return '';
      if (poly.layer === 'CREASE' && !specs.showCreaseLines) return '';
      if (poly.layer === 'PERFORATION' && !specs.tearPerforation) return '';
      if (poly.points.length < 2) return '';
      const stroke =
        poly.layer === 'CREASE' ? '#9BA7B0' : poly.layer === 'PERFORATION' ? '#C28A45' : '#4FA3A5';
      const strokeW = poly.layer === 'CUT' ? '0.6' : '0.45';
      const dash =
        poly.layer === 'CREASE'
          ? 'stroke-dasharray="3 2"'
          : poly.layer === 'PERFORATION'
          ? `stroke-dasharray="${formatNum(specs.perforationPitchMm, 2)} ${formatNum(specs.perforationPitchMm, 2)}"`
          : '';
      const d =
        poly.points
          .map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${toSvgX(pt.x)},${toSvgY(pt.y)}`)
          .join(' ') + (poly.closed ? ' Z' : '');
      return `<path d="${d}" stroke="${stroke}" stroke-width="${strokeW}" fill="none" ${dash} />`;
    })
    .filter(Boolean)
    .join('\n  ');

  const linesXml = lines
    .map((l) => {
      if (l.layer === 'CUT' && !specs.showCutLines) return '';
      if (l.layer === 'CREASE' && !specs.showCreaseLines) return '';
      if (l.layer === 'PERFORATION' && !specs.tearPerforation) return '';
      const stroke = l.layer === 'CREASE' ? '#9BA7B0' : l.layer === 'PERFORATION' ? '#C28A45' : '#4FA3A5';
      const strokeW = l.layer === 'CUT' ? '0.6' : '0.45';
      const dash =
        l.layer === 'CREASE'
          ? '3 2'
          : l.layer === 'PERFORATION'
          ? `${formatNum(specs.perforationPitchMm, 2)} ${formatNum(specs.perforationPitchMm, 2)}`
          : '';
      return `<line x1="${toSvgX(l.x1)}" y1="${toSvgY(l.y1)}" x2="${toSvgX(l.x2)}" y2="${toSvgY(l.y2)}" stroke="${stroke}" stroke-width="${strokeW}" ${dash ? `stroke-dasharray="${dash}"` : ''} />`;
    })
    .filter(Boolean)
    .join('\n  ');

  const circlesXml = circles
    .map((c) => {
      if (c.layer === 'CUT' && !specs.showCutLines) return '';
      const stroke = c.layer === 'CUT' ? '#4FA3A5' : '#9BA7B0';
      const strokeW = c.layer === 'CUT' ? '0.6' : '0.38';
      const dash = c.layer === 'CAN_FOOTPRINT' ? '2 2' : '';
      return `<circle cx="${toSvgX(c.cx)}" cy="${toSvgY(c.cy)}" r="${formatNum(c.r * 10, 2)}" stroke="${stroke}" stroke-width="${strokeW}" fill="none" ${dash ? `stroke-dasharray="${dash}"` : ''} />`;
    })
    .filter(Boolean)
    .join('\n  ');

  const bleedXml = includeBleed
    ? `<rect x="${formatNum(marginMm - bleedMm, 2)}" y="${formatNum(marginMm - bleedMm, 2)}" width="${formatNum(blankWidthMm + bleedMm * 2, 2)}" height="${formatNum(blankHeightMm + bleedMm * 2, 2)}" fill="none" stroke="#C28A45" stroke-width="0.35" stroke-dasharray="2.5 1.5" />`
    : '';

  const regOffset = 10;
  const regXml = includeRegistrationMarks
    ? `<g stroke="#9BA7B0" stroke-width="0.3" fill="none">
        <circle cx="${regOffset}" cy="${regOffset}" r="3.5" /><line x1="${regOffset}" y1="${regOffset - 5}" x2="${regOffset}" y2="${regOffset + 5}" /><line x1="${regOffset - 5}" y1="${regOffset}" x2="${regOffset + 5}" y2="${regOffset}" />
        <circle cx="${formatNum(svgWidthMm - regOffset, 2)}" cy="${regOffset}" r="3.5" /><line x1="${formatNum(svgWidthMm - regOffset, 2)}" y1="${regOffset - 5}" x2="${formatNum(svgWidthMm - regOffset, 2)}" y2="${regOffset + 5}" /><line x1="${formatNum(svgWidthMm - regOffset - 5, 2)}" y1="${regOffset}" x2="${formatNum(svgWidthMm - regOffset + 5, 2)}" y2="${regOffset}" />
        <circle cx="${regOffset}" cy="${formatNum(svgHeightMm - regOffset, 2)}" r="3.5" /><line x1="${regOffset}" y1="${formatNum(svgHeightMm - regOffset - 5, 2)}" x2="${regOffset}" y2="${formatNum(svgHeightMm - regOffset + 5, 2)}" /><line x1="${regOffset - 5}" y1="${formatNum(svgHeightMm - regOffset, 2)}" x2="${regOffset + 5}" y2="${formatNum(svgHeightMm - regOffset, 2)}" />
        <circle cx="${formatNum(svgWidthMm - regOffset, 2)}" cy="${formatNum(svgHeightMm - regOffset, 2)}" r="3.5" /><line x1="${formatNum(svgWidthMm - regOffset, 2)}" y1="${formatNum(svgHeightMm - regOffset - 5, 2)}" x2="${formatNum(svgWidthMm - regOffset, 2)}" y2="${formatNum(svgHeightMm - regOffset + 5, 2)}" /><line x1="${formatNum(svgWidthMm - regOffset - 5, 2)}" y1="${formatNum(svgHeightMm - regOffset, 2)}" x2="${formatNum(svgWidthMm - regOffset + 5, 2)}" y2="${formatNum(svgHeightMm - regOffset, 2)}" />
      </g>`
    : '';

  const cropXml = includeCropMarks
    ? `<g stroke="#D7DDE2" stroke-width="0.35">
        <line x1="4" y1="6" x2="9" y2="6" /><line x1="6" y1="4" x2="6" y2="9" />
        <line x1="${formatNum(svgWidthMm - 9, 2)}" y1="6" x2="${formatNum(svgWidthMm - 4, 2)}" y2="6" /><line x1="${formatNum(svgWidthMm - 6, 2)}" y1="4" x2="${formatNum(svgWidthMm - 6, 2)}" y2="9" />
        <line x1="4" y1="${formatNum(svgHeightMm - 6, 2)}" x2="9" y2="${formatNum(svgHeightMm - 6, 2)}" /><line x1="6" y1="${formatNum(svgHeightMm - 9, 2)}" x2="6" y2="${formatNum(svgHeightMm - 4, 2)}" />
        <line x1="${formatNum(svgWidthMm - 9, 2)}" y1="${formatNum(svgHeightMm - 6, 2)}" x2="${formatNum(svgWidthMm - 4, 2)}" y2="${formatNum(svgHeightMm - 6, 2)}" /><line x1="${formatNum(svgWidthMm - 6, 2)}" y1="${formatNum(svgHeightMm - 9, 2)}" x2="${formatNum(svgWidthMm - 6, 2)}" y2="${formatNum(svgHeightMm - 4, 2)}" />
      </g>`
    : '';

  const headerTitle = escapeXml(`${geom.title} - ${specs.projectName} (${specs.configVersion}) | 1:1 mm`);

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${formatNum(svgWidthMm, 2)}mm" height="${formatNum(svgHeightMm, 2)}mm" viewBox="0 0 ${formatNum(svgWidthMm, 2)} ${formatNum(svgHeightMm, 2)}" preserveAspectRatio="xMidYMid meet">
  <rect width="${formatNum(svgWidthMm, 2)}" height="${formatNum(svgHeightMm, 2)}" fill="#11161C" />
  <text x="${marginMm}" y="14" fill="#D7DDE2" font-family="sans-serif" font-size="6.5" font-weight="600">${headerTitle}</text>
  ${regXml}
  ${cropXml}
  ${bleedXml}
  ${linesXml}
  ${polylinesXml}
  ${circlesXml}
</svg>`;
}

export function exportDielineSVG(specs: PackagingSpecs) {
  const svg = buildDielineSVGString(specs);
  const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
  triggerBlobDownload(blob, `packcraft-dieline-${specs.projectId || specs.packagingType}.svg`);
}

export function buildDielineDXFString(specs: PackagingSpecs): string {
  const geom = buildDielineGeometry(specs);
  const entities: string[] = [];
  const { blankHeightCm, polylines, lines, circles } = geom.dxfEntitiesCm;
  const toDxfY = (yCm: number) => (blankHeightCm - yCm) * 10;

  // 1. Cut / outline polylines (includes rounded tuck flap arcs, dust flaps, handle slots)
  polylines.forEach((poly) => {
    if (poly.layer === 'CUT' && !specs.showCutLines) return;
    if (poly.layer === 'CREASE' && !specs.showCreaseLines) return;
    if (poly.layer === 'PERFORATION' && !specs.tearPerforation) return;
    if (poly.points.length < 2) return;

    entities.push(
      [
        '0',
        'POLYLINE',
        '8',
        poly.layer,
        '66',
        '1',
        '10',
        '0.0',
        '20',
        '0.0',
        '30',
        '0.0',
        '70',
        poly.closed ? '1' : '0',
      ].join('\n')
    );

    poly.points.forEach((pt) => {
      entities.push(
        [
          '0',
          'VERTEX',
          '8',
          poly.layer,
          '10',
          formatNum(pt.x * 10, 2),
          '20',
          formatNum(toDxfY(pt.y), 2),
          '30',
          '0.0',
        ].join('\n')
      );
    });

    entities.push(['0', 'SEQEND', '8', poly.layer].join('\n'));
  });

  // 2. Straight lines (creases, perforations, standalone cut edges)
  lines.forEach((l) => {
    if (l.layer === 'CUT' && !specs.showCutLines) return;
    if (l.layer === 'CREASE' && !specs.showCreaseLines) return;
    if (l.layer === 'PERFORATION' && !specs.tearPerforation) return;

    entities.push(
      [
        '0',
        'LINE',
        '8',
        l.layer,
        '10',
        formatNum(l.x1 * 10, 2),
        '20',
        formatNum(toDxfY(l.y1), 2),
        '30',
        '0.0',
        '11',
        formatNum(l.x2 * 10, 2),
        '21',
        formatNum(toDxfY(l.y2), 2),
        '31',
        '0.0',
      ].join('\n')
    );
  });

  // 3. Circles (finger cut holes & all canister footprint grids including 3x3)
  circles.forEach((c) => {
    if (c.layer === 'CUT' && !specs.showCutLines) return;
    entities.push(
      [
        '0',
        'CIRCLE',
        '8',
        c.layer,
        '10',
        formatNum(c.cx * 10, 2),
        '20',
        formatNum(toDxfY(c.cy), 2),
        '30',
        '0.0',
        '40',
        formatNum(c.r * 10, 2),
      ].join('\n')
    );
  });

  return [
    '0',
    'SECTION',
    '2',
    'HEADER',
    '9',
    '$INSUNITS',
    '70',
    '4', // millimeters
    '0',
    'ENDSEC',
    '0',
    'SECTION',
    '2',
    'ENTITIES',
    ...entities,
    '0',
    'ENDSEC',
    '0',
    'EOF',
  ].join('\n');
}

export function exportDielineDXF(specs: PackagingSpecs) {
  const dxf = buildDielineDXFString(specs);
  const blob = new Blob([dxf], { type: 'application/dxf;charset=utf-8' });
  triggerBlobDownload(blob, `packcraft-dieline-${specs.projectId || specs.packagingType}.dxf`);
}

export async function renderPreviewImageBlob(
  specs: PackagingSpecs,
  format: 'png' | 'jpeg' = 'png'
): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = 1400;
  canvas.height = 880;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable');

  // Neutral workbench studio background
  ctx.fillStyle = '#D5DFDF';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Blueprint grid
  ctx.strokeStyle = 'rgba(78, 112, 131, 0.16)';
  ctx.lineWidth = 1;
  for (let x = 0; x <= canvas.width; x += 40) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, canvas.height);
    ctx.stroke();
  }
  for (let y = 0; y <= canvas.height; y += 40) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(canvas.width, y);
    ctx.stroke();
  }

  // Title block
  ctx.fillStyle = '#F8F6F1';
  ctx.fillRect(40, 32, 1320, 76);
  ctx.strokeStyle = '#B6C4C5';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(40, 32, 1320, 76);

  ctx.fillStyle = '#0E5B66';
  ctx.fillRect(40, 32, 6, 76);

  ctx.fillStyle = '#1E3340';
  ctx.font = 'bold 24px sans-serif';
  ctx.fillText(`PackCraft Studio — ${specs.projectName}`, 64, 66);

  ctx.fillStyle = '#5D6E76';
  ctx.font = '15px monospace';
  ctx.fillText(
    `${specs.packagingType.toUpperCase()} · ${specs.packLayout} · ${formatNum(specs.cartonLength)}×${formatNum(specs.cartonWidth)}×${formatNum(specs.cartonHeight)} cm · ${specs.outerMaterial}`,
    64,
    92
  );

  // Outer carton tray & recessed bay
  const { cols, rows, count } = LAYOUT_CONFIG[specs.packLayout] || LAYOUT_CONFIG['2x2'];
  const activeVariants = specs.variants.slice(0, count);
  const cardX = 140;
  const cardY = 148;
  const cardW = 1120;
  const cardH = 610;

  ctx.fillStyle = '#F8F6F1';
  ctx.strokeStyle = '#9EB0B2';
  ctx.lineWidth = 2;
  ctx.fillRect(cardX, cardY, cardW, cardH);
  ctx.strokeRect(cardX, cardY, cardW, cardH);

  ctx.fillStyle = '#EAE4D9';
  ctx.strokeStyle = '#B6C4C5';
  ctx.lineWidth = 1.5;
  ctx.fillRect(cardX + 28, cardY + 28, cardW - 56, cardH - 56);
  ctx.strokeRect(cardX + 28, cardY + 28, cardW - 56, cardH - 56);

  const cellW = (cardW - 120) / cols;
  const cellH = (cardH - 110) / rows;
  const canW = Math.min(156, cellW * 0.66);
  const canH = Math.min(240, cellH * 0.78);

  const wrapTwoLines = (text: string, maxW: number): string[] => {
    const words = text.split(/\s+/).filter(Boolean);
    if (words.length <= 1) return [text];
    const lines: string[] = [];
    let current = words[0];
    for (let i = 1; i < words.length; i++) {
      const candidate = `${current} ${words[i]}`;
      if (ctx.measureText(candidate).width <= maxW) {
        current = candidate;
      } else {
        lines.push(current);
        current = words[i];
      }
    }
    lines.push(current);
    if (lines.length <= 2) return lines;
    return [lines[0], lines.slice(1).join(' ')];
  };

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const idx = r * cols + c;
      const variant = activeVariants[idx];
      const cx = cardX + 60 + c * cellW + cellW / 2;
      const cy = cardY + 55 + r * cellH + cellH / 2;
      const x = cx - canW / 2;
      const y = cy - canH / 2;
      const displayName = variant?.name?.trim() || '';

      if (!displayName) {
        // Unassigned wireframe bay
        ctx.save();
        ctx.setLineDash([6, 4]);
        ctx.fillStyle = 'rgba(228, 222, 211, 0.55)';
        ctx.strokeStyle = '#8EA1A8';
        ctx.lineWidth = 2;
        ctx.fillRect(x, y, canW, canH);
        ctx.strokeRect(x, y, canW, canH);
        ctx.restore();

        ctx.textAlign = 'center';
        ctx.fillStyle = '#5D6E76';
        ctx.font = '11px monospace';
        ctx.fillText(`Slot #${idx + 1}`, cx, y + 22);

        ctx.fillStyle = '#465760';
        ctx.font = 'bold 12px sans-serif';
        ctx.fillText('Variant not', cx, cy - 2);
        ctx.fillText('assigned', cx, cy + 14);
        continue;
      }

      // Soft contact shadow
      ctx.fillStyle = 'rgba(30, 51, 64, 0.18)';
      ctx.beginPath();
      ctx.ellipse(cx, y + canH + 5, canW * 0.42, 5, 0, 0, Math.PI * 2);
      ctx.fill();

      // Brushed aluminum lid shoulder
      ctx.fillStyle = '#C4CED1';
      ctx.strokeStyle = '#4B5B63';
      ctx.lineWidth = 1.2;
      ctx.fillRect(x + canW * 0.08, y - 7, canW * 0.84, 7);
      ctx.strokeRect(x + canW * 0.08, y - 7, canW * 0.84, 7);

      // Can body
      const bodyColor = variant?.colorHex || '#3C6E78';
      ctx.fillStyle = bodyColor;
      ctx.fillRect(x, y, canW, canH);

      // Controlled satin shading
      const grad = ctx.createLinearGradient(x, y, x + canW, y);
      grad.addColorStop(0, 'rgba(17, 29, 38, 0.22)');
      grad.addColorStop(0.15, 'rgba(17, 29, 38, 0.05)');
      grad.addColorStop(0.34, 'rgba(250, 248, 244, 0.08)');
      grad.addColorStop(0.65, 'rgba(17, 29, 38, 0)');
      grad.addColorStop(1, 'rgba(17, 29, 38, 0.22)');
      ctx.fillStyle = grad;
      ctx.fillRect(x, y, canW, canH);

      // Crisp silhouette border
      ctx.strokeStyle = '#263842';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(x, y, canW, canH);

      // Front-facing high-contrast label plate
      const labelH = Math.round(canH * 0.46);
      const labelY = cy - labelH / 2;
      ctx.fillStyle = '#F8F6F1';
      ctx.fillRect(x + 3, labelY, canW - 6, labelH);
      ctx.fillStyle = bodyColor;
      ctx.fillRect(x + 3, labelY, canW - 6, 4);
      ctx.fillRect(x + 3, labelY + labelH - 3, canW - 6, 3);

      // Product name (max 2 lines, dark navy on light label)
      ctx.textAlign = 'center';
      ctx.fillStyle = '#111D26';
      ctx.font = displayName.length > 20 ? 'bold 12px sans-serif' : 'bold 13px sans-serif';
      const lines = wrapTwoLines(displayName, canW - 18);
      if (lines.length === 1) {
        ctx.fillText(lines[0], cx, cy);
      } else {
        ctx.fillText(lines[0], cx, cy - 7);
        ctx.fillText(lines[1], cx, cy + 9);
      }

      // Secondary volume & index
      ctx.fillStyle = '#465760';
      ctx.font = '10px monospace';
      ctx.fillText(`#${idx + 1} · ${formatNum(variant?.volumeLiters ?? 0.5, 2)}L`, cx, labelY + labelH - 10);
    }
  }

  ctx.textAlign = 'left';
  ctx.fillStyle = '#465760';
  ctx.font = '13px monospace';
  ctx.fillText(
    `Sample Preview Export · ${new Date().toLocaleDateString('en-US')} · Planning & Visualization Only`,
    40,
    840
  );

  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('Failed to encode preview image'));
      },
      format === 'jpeg' ? 'image/jpeg' : 'image/png',
      0.92
    );
  });
}

export async function exportPreviewImage(specs: PackagingSpecs, format: 'png' | 'jpeg' = 'png') {
  const blob = await renderPreviewImageBlob(specs, format);
  triggerBlobDownload(blob, `packcraft-preview-${specs.projectId || specs.packagingType}.${format === 'jpeg' ? 'jpg' : 'png'}`);
}

export function exportProjectJSON(specs: PackagingSpecs) {
  const json = JSON.stringify(specs, null, 2);
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
  triggerBlobDownload(blob, `packcraft-project-${specs.projectId || 'spec'}.json`);
}

export async function exportProjectZip(specs: PackagingSpecs) {
  const zip = new JSZip();
  const baseName = `packcraft-${specs.projectId || specs.packagingType}`;

  zip.file(`${baseName}-dieline.svg`, buildDielineSVGString(specs));
  zip.file(`${baseName}-dieline.dxf`, buildDielineDXFString(specs));
  zip.file(`${baseName}-bom.csv`, buildBOMCsvString(specs));
  zip.file(`${baseName}-project.json`, JSON.stringify(specs, null, 2));
  zip.file(`${baseName}-spec-sheet.pdf`, generateSpecsPDFBlob(specs));

  const pngBlob = await renderPreviewImageBlob(specs, 'png');
  zip.file(`${baseName}-preview.png`, pngBlob);

  const humanType =
    specs.packagingType === 'closed_box_2x2'
      ? 'Closed Box Carton'
      : specs.packagingType === 'basket_handle'
      ? 'Basket Carrier with Handle'
      : 'Tension Sleeve Wrap';

  zip.file(
    'README.txt',
    [
      `PackCraft Studio Export Bundle`,
      `Project: ${specs.projectName} (${specs.projectId})`,
      `Version: ${specs.configVersion}`,
      `Structure: ${humanType} / ${specs.packLayout}`,
      `Exported: ${new Date().toISOString()}`,
      ``,
      `Note: PDF specification sheet and cost figures are planning/demonstration outputs.`,
      `Verify final dieline tolerances and CMYK separations with your converter before tooling.`,
    ].join('\n')
  );

  const zipBlob = await zip.generateAsync({ type: 'blob' });
  triggerBlobDownload(zipBlob, `${baseName}-bundle.zip`);
}
