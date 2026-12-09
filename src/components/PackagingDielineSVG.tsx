import React, { useRef, useState } from 'react';
import { LAYOUT_CONFIG, PackagingSpecs } from '../types';
import { buildDielineGeometry } from '../utils/dielineGeometry';
import { formatNum } from '../utils/validation';
import { ZoomIn, ZoomOut, RotateCcw, Maximize2, Layers, Check } from 'lucide-react';

interface SVGProps {
  specs: PackagingSpecs;
  theme?: 'light' | 'dark';
}

export const PackagingDielineSVG: React.FC<SVGProps> = ({ specs, theme = 'light' }) => {
  const [zoom, setZoom] = useState(1);
  const [showBleedLayer, setShowBleedLayer] = useState(true);
  const [showSafeLayer, setShowSafeLayer] = useState(true);
  const [showArtworkLayer, setShowArtworkLayer] = useState(true);
  const scrollContainerRef = useRef<HTMLDivElement>(null);

  const handleFitToDrawing = () => {
    setZoom(1);
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTo({ left: 0, top: 0, behavior: 'smooth' });
    }
  };

  const geom = buildDielineGeometry(specs);
  const { count } = LAYOUT_CONFIG[specs.packLayout] || LAYOUT_CONFIG['2x2'];
  const approvedCount = specs.approvals.filter(
    (a) => a.status === 'Approved' && Boolean(a.personName?.trim())
  ).length;
  const hasIncompleteReviewerDetails = specs.approvals.some(
    (a) => !a.personName?.trim() || !a.date?.trim() || a.status === 'Pending'
  );
  const dielineApprovalLabel =
    !hasIncompleteReviewerDetails && approvedCount === 3
      ? '3 of 3 recorded locally'
      : hasIncompleteReviewerDetails
      ? `${approvedCount}/3 saved · details incomplete`
      : `${approvedCount} of 3 recorded locally`;

  const isDark = theme === 'dark';
  // Distinct technical stroke hierarchy (cut vs crease vs bleed vs safe zone vs measurements)
  const cutColor = isDark ? '#E2DED6' : '#1E3340';
  const creaseColor = isDark ? '#89ACBF' : '#4E7083';
  const perfColor = isDark ? '#D9A46C' : '#B9824A';
  const bleedColor = isDark ? '#D9A46C' : '#B9824A';
  const safeColor = isDark ? '#6EB59E' : '#2E6F5B';
  const regStroke = isDark ? '#7FA3B8' : '#4E7083';
  const dimColor = isDark ? '#7FA3B8' : '#3B5C6E';
  const dimTextColor = isDark ? '#E8ECEE' : '#162834';
  const panelLabelColor = isDark ? '#D2DCE0' : '#263945';
  const haloColor = isDark ? '#141B1E' : '#D5DFDF';
  const cutHoleFill = isDark ? '#151A1D' : '#E4DED3';
  const footprintStroke = isDark ? '#9EB0B2' : '#4E7083';

  const materialMeta =
    specs.outerMaterial === 'pure_kraft'
      ? { label: 'Unbleached Kraft', swatch: '#C99B6B', border: '#9E7142' }
      : specs.outerMaterial === 'solid_sulfate'
      ? { label: 'Solid Sulfate (SBB)', swatch: '#FAF8F4', border: '#B6C4C5' }
      : specs.outerMaterial === 'sbb_kraft'
      ? { label: 'Bleached SUB', swatch: '#EAE4D9', border: '#9EB0B2' }
      : { label: 'Recycled GD2', swatch: '#CFCAC0', border: '#8A9A9C' };

  return (
    <div className="relative w-full h-full bg-[#F8F6F1] dark:bg-[#1E2529] flex flex-col overflow-hidden">
      {/* Workbench Drawing Header Strip */}
      <div className="min-h-10 bg-[#F8F6F1] dark:bg-[#1E2529] border-b border-[#B6C4C5] dark:border-[#334045] flex flex-wrap items-center justify-between gap-2 px-4 py-1.5 z-10">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-xs font-semibold text-[#1E3340] dark:text-[#E2DED6] truncate">
            {geom.title}
          </span>
          <span className="text-[11px] font-mono text-[#4E7083] dark:text-[#89ACBF] tabular-nums hidden sm:inline">
            · {formatNum(specs.cartonLength)}×{formatNum(specs.cartonWidth)}×{formatNum(specs.cartonHeight)} cm
          </span>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            type="button"
            onClick={() => setShowBleedLayer((v) => !v)}
            className={`px-2.5 py-1 rounded-sm text-[11px] font-medium border transition-colors cursor-pointer inline-flex items-center gap-1 ${
              showBleedLayer
                ? 'bg-[#EFE3D2] dark:bg-[#B9824A]/20 border-[#B9824A] text-[#754D22] dark:text-[#D9A46C]'
                : 'bg-[#F1EEE7] dark:bg-[#222B30] border-[#8FA2A5] dark:border-[#4A5A60] text-[#2E434F] dark:text-[#C8D2D6] hover:border-[#0E5B66] hover:text-[#162834] dark:hover:text-[#E2DED6]'
            }`}
            aria-pressed={showBleedLayer}
          >
            {showBleedLayer && <Check className="w-3 h-3" aria-hidden="true" />}
            <span>Bleed</span>
          </button>
          <button
            type="button"
            onClick={() => setShowSafeLayer((v) => !v)}
            className={`px-2.5 py-1 rounded-sm text-[11px] font-medium border transition-colors cursor-pointer inline-flex items-center gap-1 ${
              showSafeLayer
                ? 'bg-[#DCECE6] dark:bg-[#2E6F5B]/20 border-[#2E6F5B] text-[#235747] dark:text-[#6EB59E]'
                : 'bg-[#F1EEE7] dark:bg-[#222B30] border-[#8FA2A5] dark:border-[#4A5A60] text-[#2E434F] dark:text-[#C8D2D6] hover:border-[#0E5B66] hover:text-[#162834] dark:hover:text-[#E2DED6]'
            }`}
            aria-pressed={showSafeLayer}
          >
            {showSafeLayer && <Check className="w-3 h-3" aria-hidden="true" />}
            <span>Safe Zone</span>
          </button>
          {specs.boxArtwork && (
            <button
              type="button"
              onClick={() => setShowArtworkLayer((v) => !v)}
              className={`px-2.5 py-1 rounded-sm text-[11px] font-medium border transition-colors cursor-pointer inline-flex items-center gap-1 ${
                showArtworkLayer
                  ? 'bg-[#DCEAEA] dark:bg-[#1A393F] border-[#0E5B66] dark:border-[#4EA3AD] text-[#0E5B66] dark:text-[#E2F0F2]'
                  : 'bg-[#F1EEE7] dark:bg-[#222B30] border-[#8FA2A5] dark:border-[#4A5A60] text-[#2E434F] dark:text-[#C8D2D6] hover:border-[#0E5B66] hover:text-[#162834] dark:hover:text-[#E2DED6]'
              }`}
              aria-pressed={showArtworkLayer}
            >
              <Layers className="w-3 h-3" />
              <span>Artwork</span>
            </button>
          )}
          <div className="flex items-center border border-[#8FA2A5] dark:border-[#4A5A60] rounded-sm bg-[#F1EEE7] dark:bg-[#222B30] ml-1">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(0.7, +(z - 0.15).toFixed(2)))}
              className="p-1.5 text-[#2E434F] dark:text-[#C8D2D6] hover:text-[#162834] dark:hover:text-[#E2DED6] cursor-pointer"
              aria-label="Zoom out blueprint"
              title="Zoom out"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <span className="px-1.5 text-[11px] font-mono font-medium tabular-nums text-[#1E3340] dark:text-[#E2DED6]">
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(1.6, +(z + 0.15).toFixed(2)))}
              className="p-1.5 text-[#2E434F] dark:text-[#C8D2D6] hover:text-[#162834] dark:hover:text-[#E2DED6] cursor-pointer"
              aria-label="Zoom in blueprint"
              title="Zoom in"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setZoom(1)}
              className="p-1.5 text-[#2E434F] dark:text-[#C8D2D6] hover:text-[#162834] dark:hover:text-[#E2DED6] border-l border-[#8FA2A5] dark:border-[#4A5A60] cursor-pointer"
              aria-label="Reset blueprint zoom"
              title="Reset zoom (100%)"
            >
              <RotateCcw className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={handleFitToDrawing}
              className="px-2 py-1 text-[11px] font-medium text-[#2E434F] dark:text-[#C8D2D6] hover:text-[#162834] dark:hover:text-[#E2DED6] border-l border-[#8FA2A5] dark:border-[#4A5A60] cursor-pointer inline-flex items-center gap-1"
              aria-label="Fit blueprint to drawing"
              title="Fit to drawing"
            >
              <Maximize2 className="w-3 h-3" />
              <span>Fit</span>
            </button>
          </div>
        </div>
      </div>

      {/* Subtle Technical Ruler Edge */}
      <div
        aria-hidden="true"
        className="h-5 bg-[#EAE4D9] dark:bg-[#192024] border-b border-[#B6C4C5] dark:border-[#334045] workbench-ruler-x px-4 flex items-start justify-between text-[9px] font-mono tabular-nums text-[#465760] dark:text-[#89ACBF] select-none shrink-0"
      >
        <span>0 cm</span>
        <span>10</span>
        <span>20</span>
        <span>30</span>
        <span>40</span>
        <span>50</span>
        <span>Scale 1:{Math.round((1 / zoom) * 10) / 10}</span>
      </div>

      {/* Main SVG Drafting Sheet (#D5DFDF work canvas + #B8C7C8 grid) */}
      <div
        ref={scrollContainerRef}
        className="blueprint-grid flex-1 w-full min-h-[360px] lg:min-h-[450px] flex items-center justify-center overflow-auto p-4 sm:p-6"
      >
        <svg
          id="dieline-pdf-svg"
          viewBox="0 0 800 500"
          preserveAspectRatio="xMidYMid meet"
          role="img"
          aria-label={`2D packaging dieline blueprint for ${geom.title}, ${formatNum(specs.cartonLength)} by ${formatNum(specs.cartonWidth)} by ${formatNum(specs.cartonHeight)} centimeters`}
          className="w-full h-full max-h-[460px] transition-transform duration-150"
          style={{ transform: `scale(${zoom})`, transformOrigin: 'center center' }}
        >
          <defs>
            <pattern id="gluePattern" width="6" height="6" patternTransform="rotate(45 0 0)" patternUnits="userSpaceOnUse">
              <line x1="0" y1="0" x2="0" y2="6" stroke={creaseColor} strokeWidth="1" strokeOpacity="0.55" />
            </pattern>
            <clipPath id="safeArtworkClip">
              <rect
                x={geom.safeRect.x}
                y={geom.safeRect.y}
                width={Math.max(1, geom.safeRect.width)}
                height={Math.max(1, geom.safeRect.height)}
              />
            </clipPath>
          </defs>

          {/* Subtle Blueprint Corner Registration Targets */}
          <g stroke={regStroke} strokeWidth="0.8" strokeOpacity="0.8" fill="none">
            <circle cx="20" cy="20" r="6.5" />
            <line x1="20" y1="9" x2="20" y2="31" />
            <line x1="9" y1="20" x2="31" y2="20" />
            <circle cx="780" cy="20" r="6.5" />
            <line x1="780" y1="9" x2="780" y2="31" />
            <line x1="769" y1="20" x2="791" y2="20" />
            <circle cx="20" cy="480" r="6.5" />
            <line x1="20" y1="469" x2="20" y2="491" />
            <line x1="9" y1="480" x2="31" y2="480" />
            <circle cx="780" cy="480" r="6.5" />
            <line x1="780" y1="469" x2="780" y2="491" />
            <line x1="769" y1="480" x2="791" y2="480" />
          </g>

          {/* Glue flap hatched fill */}
          {geom.gluePolygonPoints && (
            <polygon points={geom.gluePolygonPoints} fill="url(#gluePattern)" fillOpacity="0.5" />
          )}

          {/* Uploaded carton artwork inside main front panel */}
          {showArtworkLayer && specs.boxArtwork && (
            <g clipPath="url(#safeArtworkClip)">
              <image
                href={specs.boxArtwork.dataUrl}
                x={geom.safeRect.x + (specs.boxArtwork.offsetX / 100) * geom.safeRect.width}
                y={geom.safeRect.y + (specs.boxArtwork.offsetY / 100) * geom.safeRect.height}
                width={geom.safeRect.width * (specs.boxArtwork.scale / 100)}
                height={geom.safeRect.height * (specs.boxArtwork.scale / 100)}
                preserveAspectRatio="xMidYMid slice"
                opacity="0.82"
                transform={`rotate(${specs.boxArtwork.rotation}, ${geom.safeRect.x + geom.safeRect.width / 2}, ${geom.safeRect.y + geom.safeRect.height / 2})`}
              />
            </g>
          )}

          {/* Bleed Outline (Kraft Amber dash-dot) */}
          {showBleedLayer && (
            <rect
              x={geom.bleedRect.x}
              y={geom.bleedRect.y}
              width={geom.bleedRect.width}
              height={geom.bleedRect.height}
              fill="none"
              stroke={bleedColor}
              strokeWidth="1.25"
              strokeDasharray="4 2 1.5 2"
              strokeOpacity="0.95"
            />
          )}

          {/* Safe Zone Outline (Botanical Sage fine dots) */}
          {showSafeLayer && (
            <rect
              x={geom.safeRect.x}
              y={geom.safeRect.y}
              width={geom.safeRect.width}
              height={geom.safeRect.height}
              fill="none"
              stroke={safeColor}
              strokeWidth="1.15"
              strokeDasharray="2 3"
              strokeOpacity="0.95"
            />
          )}

          {/* Crease (Blueprint Blue-Gray medium dash) & Perforation (Kraft Amber pitch dash) */}
          {geom.lines.map((l, idx) => {
            if (l.layer === 'CREASE' && !specs.showCreaseLines) return null;
            if (l.layer === 'PERFORATION' && !specs.tearPerforation) return null;
            const stroke = l.layer === 'PERFORATION' ? perfColor : creaseColor;
            const dash =
              l.layer === 'PERFORATION'
                ? `${Math.max(2, specs.perforationPitchMm)} ${Math.max(2, specs.perforationPitchMm)}`
                : '6 3';
            return (
              <line
                key={`line-${idx}`}
                x1={l.x1}
                y1={l.y1}
                x2={l.x2}
                y2={l.y2}
                stroke={stroke}
                strokeWidth="1.25"
                strokeDasharray={dash}
              />
            );
          })}

          {/* Cut Outlines (Crisp Primary Ink solid) */}
          {specs.showCutLines &&
            geom.paths.map((p, idx) => (
              <path key={`path-${idx}`} d={p.d} stroke={cutColor} strokeWidth="1.85" fill="none" />
            ))}

          {/* Canister Footprints & Cut Holes */}
          {geom.circles.map((c, idx) => (
            <g key={`circle-${idx}`}>
              <circle
                cx={c.cx}
                cy={c.cy}
                r={c.r}
                stroke={c.layer === 'CUT' ? cutColor : footprintStroke}
                strokeOpacity={c.layer === 'CUT' ? 0.95 : 0.42}
                strokeDasharray={c.layer === 'CAN_FOOTPRINT' ? '3 4' : undefined}
                strokeWidth={c.layer === 'CUT' ? 1.4 : 1}
                fill={c.layer === 'CUT' ? cutHoleFill : 'none'}
              />
              {c.label && (
                <text
                  x={c.cx}
                  y={c.cy + 3}
                  textAnchor="middle"
                  fill={panelLabelColor}
                  fillOpacity="0.95"
                  fontSize="8"
                  fontFamily="monospace"
                >
                  {c.label}
                </text>
              )}
            </g>
          ))}

          {/* Panel Labels */}
          {geom.panelLabels.map((lb, idx) => (
            <text
              key={`lbl-${idx}`}
              x={lb.x}
              y={lb.y}
              fill={panelLabelColor}
              fillOpacity="0.98"
              stroke={haloColor}
              strokeWidth="3"
              paintOrder="stroke"
              fontSize="10.5"
              fontFamily="monospace"
              fontWeight="600"
              textAnchor="middle"
            >
              {lb.text}
            </text>
          ))}

          {/* Blueprint-Style Dimension Annotations */}
          {geom.dimensions.map((d, idx) => {
            const midX = (d.x1 + d.x2) / 2;
            const midY = (d.y1 + d.y2) / 2;
            const tick = 4;
            const isNarrowHoriz = !d.vertical && Math.abs(d.x2 - d.x1) < 36;
            const isShortVert = Boolean(d.vertical) && Math.abs(d.y2 - d.y1) < 55;
            return (
              <g key={`dim-${idx}`}>
                <line x1={d.x1} y1={d.y1} x2={d.x2} y2={d.y2} stroke={dimColor} strokeWidth="1.15" strokeOpacity="0.95" />
                {d.vertical ? (
                  <>
                    <line x1={d.x1 - tick} y1={d.y1} x2={d.x1 + tick} y2={d.y1} stroke={dimColor} strokeWidth="1.15" />
                    <line x1={d.x2 - tick} y1={d.y2} x2={d.x2 + tick} y2={d.y2} stroke={dimColor} strokeWidth="1.15" />
                  </>
                ) : (
                  <>
                    <line x1={d.x1} y1={d.y1 - tick} x2={d.x1} y2={d.y1 + tick} stroke={dimColor} strokeWidth="1.15" />
                    <line x1={d.x2} y1={d.y2 - tick} x2={d.x2} y2={d.y2 + tick} stroke={dimColor} strokeWidth="1.15" />
                  </>
                )}
                <text
                  x={d.vertical ? (isShortVert ? d.x1 + 8 : midX + 12) : isNarrowHoriz ? d.x1 - 2 : midX}
                  y={d.vertical ? (isShortVert ? midY + 4 : midY) : midY - 6}
                  fill={dimTextColor}
                  stroke={haloColor}
                  strokeWidth="3.5"
                  paintOrder="stroke"
                  fontSize="11"
                  fontFamily="monospace"
                  fontWeight="700"
                  textAnchor={d.vertical ? (isShortVert ? 'start' : 'middle') : isNarrowHoriz ? 'end' : 'middle'}
                  transform={d.vertical && !isShortVert ? `rotate(-90, ${midX + 12}, ${midY})` : undefined}
                >
                  {d.label}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Connected Drawing Ledger Strip */}
      <div className="bg-[#F8F6F1] dark:bg-[#1E2529] border-t border-[#B6C4C5] dark:border-[#334045] px-4 py-2 grid grid-cols-2 sm:grid-cols-4 gap-3 text-[11px] text-[#1E3340] dark:text-[#E2DED6]">
        <div>
          <div className="text-[#5D6E76] dark:text-[#9AA4A9] text-[10px]">Configuration</div>
          <div className="font-mono font-medium tabular-nums truncate">
            {specs.packLayout} ({count}×{formatNum(specs.variants[0]?.volumeLiters || 0.5, 2)} L)
          </div>
        </div>
        <div>
          <div className="text-[#5D6E76] dark:text-[#9AA4A9] text-[10px]">Board Swatch</div>
          <div className="flex items-center gap-1.5 truncate font-medium">
            <span
              className="w-3 h-3 rounded-[2px] border shrink-0"
              style={{ backgroundColor: materialMeta.swatch, borderColor: materialMeta.border }}
              aria-hidden="true"
            />
            <span className="truncate">{materialMeta.label}</span>
            <span className="font-mono text-[#754D22] dark:text-[#D9A46C] shrink-0">{specs.materialWeight}</span>
          </div>
        </div>
        <div>
          <div className="text-[#5D6E76] dark:text-[#9AA4A9] text-[10px]">Approval Draft</div>
          <div className="font-mono tabular-nums">
            <span
              className={
                approvedCount === 3
                  ? 'text-[#235747] dark:text-[#6EB59E] font-semibold'
                  : 'text-[#1E3340] dark:text-[#E2DED6]'
              }
            >
              {dielineApprovalLabel}
            </span>
          </div>
        </div>
        <div>
          <div className="text-[#5D6E76] dark:text-[#9AA4A9] text-[10px]">Drawing Ref</div>
          <div className="font-mono tabular-nums truncate text-[#4E7083] dark:text-[#89ACBF]">
            {specs.projectId} · {specs.configVersion}
          </div>
        </div>
      </div>

      {/* Cut / Crease / Bleed / Safe Zone Key Strip */}
      <div className="bg-[#F1EEE7] dark:bg-[#192024] border-t border-[#B6C4C5] dark:border-[#334045] px-4 py-1.5 flex flex-wrap items-center gap-4 text-[11px] text-[#465760] dark:text-[#9AA4A9]">
        <span className="flex items-center gap-1.5">
          <span className="w-4 h-0.5 bg-[#1E3340] dark:bg-[#E2DED6] inline-block" /> Cut line (solid)
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-4 h-0.5 border-t-[1.5px] border-dashed border-[#4E7083] dark:border-[#89ACBF] inline-block" /> Crease fold (dashed)
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-4 h-0.5 border-t-[1.5px] border-dashed border-[#B9824A] dark:border-[#D9A46C] inline-block" /> Bleed ({formatNum(specs.bleedMm, 1)} mm) / Perf
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-4 h-0.5 border-t-[1.5px] border-dotted border-[#2E6F5B] dark:border-[#6EB59E] inline-block" /> Safe zone (dotted)
        </span>
        <span className="ml-auto font-mono text-[10px] text-[#4E7083] dark:text-[#89ACBF] tabular-nums">
          Glue flap: {formatNum(specs.glueFlapWidth, 1)} cm · Tol: {formatNum(specs.toleranceMm, 1)} mm
        </span>
      </div>
    </div>
  );
};
