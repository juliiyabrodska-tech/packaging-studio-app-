import React, { useRef, useState } from 'react';
import { LAYOUT_CONFIG, PackagingSpecs } from '../types';
import { exportPreviewImage } from '../utils/exporters';
import { formatNum } from '../utils/validation';
import {
  RotateCcw,
  Maximize2,
  Minimize2,
  Camera,
  Eye,
  Sliders,
  Box,
  Move,
  Grid,
  Download,
  Plus,
  Image as ImageIcon,
} from 'lucide-react';

interface PreviewProps {
  specs: PackagingSpecs;
  theme?: 'light' | 'dark';
  onSelectVariants?: (variantId?: string) => void;
  onSelectArtwork?: (variantId?: string) => void;
}

type RenderEnvironment = 'blueprint' | 'studio' | 'production';
type ControlGroup = 'camera' | 'appearance' | 'view';

function parseHexRgb(hex: string): [number, number, number] {
  const clean = (hex || '').replace('#', '');
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return [60, 110, 120];
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

function getRelativeLuminance(hex: string): number {
  const [r, g, b] = parseHexRgb(hex).map((v) => {
    const srgb = v / 255;
    return srgb <= 0.03928 ? srgb / 12.92 : Math.pow((srgb + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function getContrastTextColor(bgHex: string): string {
  return getRelativeLuminance(bgHex) > 0.28 ? '#111D26' : '#FAF8F4';
}

function getAdaptiveLabelSizeClass(name: string, cols: number): string {
  const len = name.trim().length;
  if (cols >= 3) {
    if (len <= 14) return 'text-[11.5px] sm:text-[12px]';
    if (len <= 22) return 'text-[10.5px] sm:text-[11px]';
    if (len <= 30) return 'text-[9.5px] sm:text-[10.5px]';
    return 'text-[9px] sm:text-[9.5px]';
  }
  if (len <= 16) return 'text-[12.5px] sm:text-[13px]';
  if (len <= 24) return 'text-[11.5px] sm:text-[12px]';
  return 'text-[10px] sm:text-[10.5px]';
}

export const CansAssortmentPreview: React.FC<PreviewProps> = ({
  specs,
  theme = 'light',
  onSelectVariants,
  onSelectArtwork,
}) => {
  const {
    packLayout,
    canDiameter,
    canHeight,
    packagingType,
    outerMaterial,
    variants,
    boxArtwork,
  } = specs;

  const { cols, rows, count } = LAYOUT_CONFIG[packLayout] || LAYOUT_CONFIG['2x2'];
  const activeVariants = variants.slice(0, count);

  const stageRef = useRef<HTMLDivElement>(null);

  // Camera state
  const [rotation, setRotation] = useState<number>(-6);
  const [tilt, setTilt] = useState<number>(6);
  const [zoom, setZoom] = useState<number>(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [panMode, setPanMode] = useState<boolean>(false);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);

  // Appearance state (calibrated satin finish by default — controlled metallic sheen)
  const [gloss, setGloss] = useState<number>(25);
  const [env, setEnv] = useState<RenderEnvironment>('studio');
  const [showPanels, setShowPanels] = useState<boolean>(true);

  // View state
  const [exploded, setExploded] = useState<boolean>(false);
  const [isOpen, setIsOpen] = useState<boolean>(false);
  const [showWireframe, setShowWireframe] = useState<boolean>(false);
  const [activeControlGroup, setActiveControlGroup] = useState<ControlGroup>('camera');
  const [exportStatus, setExportStatus] = useState<string | null>(null);

  const dragRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    origRot: number;
    origTilt: number;
    origPanX: number;
    origPanY: number;
    isPan: boolean;
  } | null>(null);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    dragRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      origRot: rotation,
      origTilt: tilt,
      origPanX: pan.x,
      origPanY: pan.y,
      isPan: panMode || e.shiftKey || e.button === 2,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current?.active) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    if (dragRef.current.isPan) {
      setPan({
        x: Math.max(-140, Math.min(140, dragRef.current.origPanX + dx)),
        y: Math.max(-100, Math.min(100, dragRef.current.origPanY + dy)),
      });
    } else {
      setRotation(Math.max(-65, Math.min(65, Math.round(dragRef.current.origRot + dx * 0.35))));
      setTilt(Math.max(-25, Math.min(35, Math.round(dragRef.current.origTilt - dy * 0.25))));
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragRef.current?.active) {
      dragRef.current.active = false;
      try {
        (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
      } catch {
        // Ignore if not captured
      }
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    const delta = e.deltaY > 0 ? -0.08 : 0.08;
    setZoom((z) => Math.max(0.6, Math.min(1.5, +(z + delta).toFixed(2))));
  };

  const resetCamera = () => {
    setRotation(-6);
    setTilt(6);
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setPanMode(false);
  };

  const toggleFullscreen = async () => {
    if (!isFullscreen) {
      try {
        if (stageRef.current?.requestFullscreen) {
          await stageRef.current.requestFullscreen();
        }
      } catch {
        // Fallback to CSS overlay fullscreen
      }
      setIsFullscreen(true);
    } else {
      try {
        if (document.fullscreenElement) {
          await document.exitFullscreen();
        }
      } catch {
        // Ignore
      }
      setIsFullscreen(false);
    }
  };

  const handleSnapshot = async () => {
    try {
      setExportStatus('Rendering PNG...');
      await exportPreviewImage(specs, 'png');
      setExportStatus('PNG saved');
      setTimeout(() => setExportStatus(null), 2000);
    } catch {
      setExportStatus('Export failed');
      setTimeout(() => setExportStatus(null), 2500);
    }
  };

  const isDark = theme === 'dark';

  // Work canvas tone (#D5DFDF) clearly separated from #F8F6F1 cards and #E4DED3 page
  const getStageBackground = () => {
    switch (env) {
      case 'studio':
        return isDark ? 'bg-[#11171A]' : 'bg-[#D5DFDF]';
      case 'production':
        return isDark ? 'bg-[#0D1215]' : 'bg-[#C8D3D4]';
      default:
        return 'blueprint-grid';
    }
  };

  const materialMeta =
    outerMaterial === 'pure_kraft'
      ? { name: 'Pure Kraft', swatch: '#C99B6B', border: '#9E7142' }
      : outerMaterial === 'solid_sulfate'
      ? { name: 'Solid Sulfate', swatch: '#FAF8F4', border: '#B6C4C5' }
      : outerMaterial === 'sbb_kraft'
      ? { name: 'Bleached SUB', swatch: '#EAE4D9', border: '#9EB0B2' }
      : { name: 'Recycled GD2', swatch: '#CFCAC0', border: '#8A9A9C' };

  const assignedVariants = activeVariants.filter((v) => v?.name?.trim().length > 0);
  const totalVolumeLiters = activeVariants.reduce((sum, v) => sum + (v?.volumeLiters ?? 0.5), 0);
  const netWeightKg = totalVolumeLiters * 1.01 + count * 0.015 + 0.14;

  // Sized to keep front-facing product labels large and crisp at 100% zoom across 1x2..3x3
  const canSizeClass =
    cols === 2 && rows === 1
      ? 'w-32 sm:w-36 h-48 sm:h-52'
      : cols >= 3 && rows === 1
      ? 'w-full max-w-[132px] h-44 sm:h-48'
      : cols === 2 && rows === 2
      ? 'w-28 sm:w-32 h-40 sm:h-44'
      : cols >= 3 && rows === 2
      ? 'w-full max-w-[126px] h-36 sm:h-40'
      : 'w-full max-w-[122px] h-36 sm:h-40';

  // Controlled satin cylinder highlight factor (0.0..0.60)
  const satinFactor = Math.max(0, Math.min(0.6, gloss / 100));

  return (
    <div
      ref={stageRef}
      className={`bg-[#F8F6F1] dark:bg-[#1E2529] overflow-hidden flex flex-col justify-between ${
        isFullscreen ? 'fixed inset-0 z-50' : 'w-full h-full'
      }`}
    >
      {/* Header Bar */}
      <div className="min-h-10 bg-[#F8F6F1] dark:bg-[#1E2529] border-b border-[#B6C4C5] dark:border-[#334045] flex flex-wrap items-center justify-between gap-2 px-4 py-1.5 shrink-0">
        <div className="flex items-center gap-2">
          <Box className="w-4 h-4 text-[#0E5B66] dark:text-[#4EA3AD]" />
          <span className="text-xs font-semibold text-[#1E3340] dark:text-[#E2DED6]">3D Assembly Preview</span>
          <span className="text-[11px] font-mono text-[#4E7083] dark:text-[#89ACBF] tabular-nums hidden sm:inline">
            · {packLayout} ({assignedVariants.length}/{count} assigned) · {formatNum(canDiameter)}×
            {formatNum(canHeight)} cm
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          {exportStatus && (
            <span className="text-[11px] font-mono text-[#235747] dark:text-[#6EB59E] mr-1">
              {exportStatus}
            </span>
          )}
          <button
            type="button"
            onClick={resetCamera}
            className="px-2.5 py-1 rounded-sm text-[11px] font-medium bg-[#F1EEE7] dark:bg-[#222B30] border border-[#B6C4C5] dark:border-[#334045] text-[#1E3340] dark:text-[#E2DED6] hover:border-[#0E5B66] dark:hover:border-[#4EA3AD] flex items-center gap-1 cursor-pointer transition-colors"
            title="Reset camera angle, zoom, and pan"
          >
            <RotateCcw className="w-3 h-3" />
            <span className="hidden sm:inline">Reset Camera</span>
          </button>
          <button
            type="button"
            onClick={toggleFullscreen}
            className="px-2 py-1 rounded-sm text-[11px] font-medium bg-[#F1EEE7] dark:bg-[#222B30] border border-[#B6C4C5] dark:border-[#334045] text-[#1E3340] dark:text-[#E2DED6] hover:border-[#0E5B66] dark:hover:border-[#4EA3AD] flex items-center gap-1 cursor-pointer transition-colors"
            aria-label={isFullscreen ? 'Exit fullscreen preview' : 'Enter fullscreen preview'}
            title={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
          >
            {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {/* Organized Control Groups: Camera / Appearance / View */}
      <div className="bg-[#F1EEE7] dark:bg-[#1A2125] border-b border-[#B6C4C5] dark:border-[#334045] px-4 py-2 space-y-2 shrink-0">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div
            className="inline-flex rounded-sm bg-[#E4DED3] dark:bg-[#151A1D] p-0.5 border border-[#B6C4C5] dark:border-[#334045] gap-0.5"
            role="tablist"
            aria-label="3D Preview control groups"
          >
            {(
              [
                { id: 'camera', label: 'Camera', icon: Camera },
                { id: 'appearance', label: 'Appearance', icon: Sliders },
                { id: 'view', label: 'View', icon: Eye },
              ] as const
            ).map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={activeControlGroup === id}
                onClick={() => setActiveControlGroup(id)}
                className={`px-3 py-1 rounded-sm text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                  activeControlGroup === id
                    ? 'bg-[#0E5B66] text-[#FAF8F4] font-semibold'
                    : 'text-[#5D6E76] dark:text-[#9AA4A9] hover:text-[#1E3340] dark:hover:text-[#E2DED6]'
                }`}
              >
                <Icon
                  className={`w-3.5 h-3.5 ${
                    activeControlGroup === id ? 'text-[#FAF8F4]' : 'text-[#0E5B66] dark:text-[#4EA3AD]'
                  }`}
                />
                <span>{label}</span>
              </button>
            ))}
          </div>

          <span className="text-[11px] font-mono text-[#4E7083] dark:text-[#89ACBF] tabular-nums">
            Drag to rotate · Scroll to zoom ({Math.round(zoom * 100)}%)
          </span>
        </div>

        {activeControlGroup === 'camera' && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div className="space-y-1">
              <label htmlFor="preview-yaw" className="flex justify-between text-[11px] text-[#5D6E76] dark:text-[#9AA4A9]">
                <span>Horizontal Rotation</span>
                <span className="font-mono tabular-nums text-[#1E3340] dark:text-[#E2DED6]">{rotation}°</span>
              </label>
              <input
                id="preview-yaw"
                type="range"
                min="-65"
                max="65"
                value={rotation}
                onChange={(e) => setRotation(parseInt(e.target.value, 10))}
                className="w-full accent-[#0E5B66] dark:accent-[#4EA3AD] h-1.5 bg-[#D5DFDF] dark:bg-[#252E33] rounded cursor-pointer"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="preview-pitch" className="flex justify-between text-[11px] text-[#5D6E76] dark:text-[#9AA4A9]">
                <span>Vertical Tilt</span>
                <span className="font-mono tabular-nums text-[#1E3340] dark:text-[#E2DED6]">{tilt}°</span>
              </label>
              <input
                id="preview-pitch"
                type="range"
                min="-25"
                max="35"
                value={tilt}
                onChange={(e) => setTilt(parseInt(e.target.value, 10))}
                className="w-full accent-[#0E5B66] dark:accent-[#4EA3AD] h-1.5 bg-[#D5DFDF] dark:bg-[#252E33] rounded cursor-pointer"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="preview-zoom" className="flex justify-between text-[11px] text-[#5D6E76] dark:text-[#9AA4A9]">
                <span>Zoom</span>
                <span className="font-mono tabular-nums text-[#1E3340] dark:text-[#E2DED6]">
                  {Math.round(zoom * 100)}%
                </span>
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="preview-zoom"
                  type="range"
                  min="60"
                  max="150"
                  value={Math.round(zoom * 100)}
                  onChange={(e) => setZoom(parseInt(e.target.value, 10) / 100)}
                  className="flex-1 accent-[#0E5B66] dark:accent-[#4EA3AD] h-1.5 bg-[#D5DFDF] dark:bg-[#252E33] rounded cursor-pointer"
                />
                <button
                  type="button"
                  onClick={() => setPanMode((p) => !p)}
                  aria-pressed={panMode}
                  className={`px-2 py-1 rounded-sm text-[11px] border flex items-center gap-1 cursor-pointer transition-colors ${
                    panMode
                      ? 'bg-[#0E5B66] border-[#0E5B66] text-[#FAF8F4]'
                      : 'bg-[#F8F6F1] dark:bg-[#252E33] border-[#B6C4C5] dark:border-[#334045] text-[#5D6E76] dark:text-[#9AA4A9] hover:text-[#1E3340] dark:hover:text-[#E2DED6]'
                  }`}
                  title="Toggle drag-to-pan mode (or hold Shift while dragging)"
                >
                  <Move className="w-3 h-3" />
                  <span>Pan</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {activeControlGroup === 'appearance' && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs items-end">
            <div className="space-y-1">
              <label htmlFor="preview-gloss" className="flex justify-between text-[11px] text-[#5D6E76] dark:text-[#9AA4A9]">
                <span>Satin Sheen</span>
                <span className="font-mono tabular-nums text-[#1E3340] dark:text-[#E2DED6]">{gloss}%</span>
              </label>
              <input
                id="preview-gloss"
                type="range"
                min="0"
                max="60"
                value={gloss}
                onChange={(e) => setGloss(parseInt(e.target.value, 10))}
                className="w-full accent-[#0E5B66] dark:accent-[#4EA3AD] h-1.5 bg-[#D5DFDF] dark:bg-[#252E33] rounded cursor-pointer"
              />
            </div>

            <div className="space-y-1">
              <span className="block text-[11px] text-[#5D6E76] dark:text-[#9AA4A9]">Stage Backdrop</span>
              <div className="flex gap-1 bg-[#E4DED3] dark:bg-[#151A1D] p-0.5 rounded-sm border border-[#B6C4C5] dark:border-[#334045]">
                {(['studio', 'blueprint', 'production'] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setEnv(mode)}
                    className={`flex-1 py-1 text-[11px] font-medium rounded-sm cursor-pointer transition-colors ${
                      env === mode
                        ? 'bg-[#0E5B66] text-[#FAF8F4] font-semibold'
                        : 'text-[#5D6E76] dark:text-[#9AA4A9] hover:text-[#1E3340] dark:hover:text-[#E2DED6]'
                    }`}
                  >
                    {mode === 'studio' ? 'Neutral' : mode === 'blueprint' ? 'Grid' : 'Matte'}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <button
                type="button"
                onClick={() => setShowPanels((v) => !v)}
                aria-pressed={showPanels}
                className={`w-full py-1.5 px-3 rounded-sm text-xs font-medium border cursor-pointer transition-colors ${
                  showPanels
                    ? 'bg-[#DCEAEA] dark:bg-[#1A393F] border-[#0E5B66] dark:border-[#4EA3AD] text-[#0E5B66] dark:text-[#E2DED6]'
                    : 'bg-[#F8F6F1] dark:bg-[#252E33] border-[#B6C4C5] dark:border-[#334045] text-[#5D6E76] dark:text-[#9AA4A9] hover:text-[#1E3340] dark:hover:text-[#E2DED6]'
                }`}
              >
                {showPanels ? 'Hide Outer Frame' : 'Show Outer Frame'}
              </button>
            </div>
          </div>
        )}

        {activeControlGroup === 'view' && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
            <button
              type="button"
              onClick={() => setExploded((v) => !v)}
              aria-pressed={exploded}
              className={`py-1.5 px-2.5 rounded-sm text-xs font-medium border cursor-pointer transition-colors ${
                exploded
                  ? 'bg-[#0E5B66] border-[#0E5B66] text-[#FAF8F4]'
                  : 'bg-[#F8F6F1] dark:bg-[#252E33] border-[#B6C4C5] dark:border-[#334045] text-[#1E3340] dark:text-[#E2DED6] hover:border-[#0E5B66]'
              }`}
            >
              {exploded ? 'Collapse View' : 'Exploded View'}
            </button>

            <button
              type="button"
              onClick={() => setIsOpen((v) => !v)}
              aria-pressed={isOpen}
              className={`py-1.5 px-2.5 rounded-sm text-xs font-medium border cursor-pointer transition-colors ${
                isOpen
                  ? 'bg-[#0E5B66] border-[#0E5B66] text-[#FAF8F4]'
                  : 'bg-[#F8F6F1] dark:bg-[#252E33] border-[#B6C4C5] dark:border-[#334045] text-[#1E3340] dark:text-[#E2DED6] hover:border-[#0E5B66]'
              }`}
            >
              {isOpen ? 'Close Box Flaps' : 'Open Box Flaps'}
            </button>

            <button
              type="button"
              onClick={() => setShowWireframe((v) => !v)}
              aria-pressed={showWireframe}
              className={`py-1.5 px-2.5 rounded-sm text-xs font-medium border flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                showWireframe
                  ? 'bg-[#0E5B66] border-[#0E5B66] text-[#FAF8F4]'
                  : 'bg-[#F8F6F1] dark:bg-[#252E33] border-[#B6C4C5] dark:border-[#334045] text-[#1E3340] dark:text-[#E2DED6] hover:border-[#0E5B66]'
              }`}
            >
              <Grid className="w-3.5 h-3.5" />
              <span>CAD Wireframe</span>
            </button>

            <button
              type="button"
              onClick={handleSnapshot}
              className="py-1.5 px-2.5 rounded-sm text-xs font-medium border bg-[#F8F6F1] dark:bg-[#252E33] border-[#B6C4C5] dark:border-[#334045] text-[#1E3340] dark:text-[#E2DED6] hover:border-[#0E5B66] dark:hover:border-[#4EA3AD] flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
            >
              <Download className="w-3.5 h-3.5 text-[#0E5B66] dark:text-[#4EA3AD]" />
              <span>Export PNG</span>
            </button>
          </div>
        )}
      </div>

      {/* Interactive 3D Packaging Assembly Stage */}
      <div
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onWheel={handleWheel}
        onContextMenu={(e) => e.preventDefault()}
        className={`relative flex-1 min-h-[380px] lg:min-h-[460px] flex flex-col items-center justify-center p-3 sm:p-5 overflow-hidden select-none touch-none cursor-grab active:cursor-grabbing ${getStageBackground()}`}
      >
        {/* Subtle Corner Registration Marks on 3D Stage */}
        <span aria-hidden="true" className="absolute top-3 left-3 w-3 h-3 border-t border-l border-[#4E7083]/70 pointer-events-none" />
        <span aria-hidden="true" className="absolute top-3 right-3 w-3 h-3 border-t border-r border-[#4E7083]/70 pointer-events-none" />
        <span aria-hidden="true" className="absolute bottom-3 left-3 w-3 h-3 border-b border-l border-[#4E7083]/70 pointer-events-none" />
        <span aria-hidden="true" className="absolute bottom-3 right-3 w-3 h-3 border-b border-r border-[#4E7083]/70 pointer-events-none" />

        <div
          className={`relative w-full max-w-3xl p-3.5 sm:p-4 rounded-sm border flex flex-col items-center transition-transform duration-150 ${
            showWireframe
              ? 'bg-[#F8F6F1]/96 dark:bg-[#1E2529]/96 border-dashed border-[#0E5B66] dark:border-[#4EA3AD]'
              : 'bg-[#F8F6F1] dark:bg-[#1E2529] border-[#9EB0B2] dark:border-[#3A474E] shadow-[0_6px_16px_rgba(30,51,64,0.10)] dark:shadow-[0_10px_24px_rgba(8,12,14,0.42)]'
          }`}
          style={{
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom}) perspective(1200px) rotateY(${rotation}deg) rotateX(${tilt}deg)`,
            transformStyle: 'preserve-3d',
          }}
        >
          {/* Optional Subtle Carton Artwork Underlay */}
          {showPanels && boxArtwork && (
            <div className="absolute inset-0 rounded-sm overflow-hidden pointer-events-none">
              <img
                src={boxArtwork.dataUrl}
                alt="Outer carton wrap artwork"
                className="w-full h-full object-cover opacity-12"
                style={{
                  transform: `scale(${boxArtwork.scale / 100}) rotate(${boxArtwork.rotation}deg) translate(${boxArtwork.offsetX}%, ${boxArtwork.offsetY}%)`,
                }}
              />
            </div>
          )}

          {/* Crisp Top Structure Frame Bar with Material Paper Swatch */}
          {showPanels && (
            <div
              className="relative z-10 w-full mb-3 px-3 py-1.5 rounded-sm border border-[#B6C4C5] dark:border-[#334045] bg-[#F1EEE7] dark:bg-[#171C1F] flex items-center justify-between text-[11px] font-medium text-[#1E3340] dark:text-[#E2DED6] transition-transform duration-300"
              style={{
                transformOrigin: 'top center',
                transform: isOpen
                  ? 'translateY(-14px) rotateX(40deg)'
                  : exploded
                  ? 'translateY(-10px)'
                  : 'none',
              }}
            >
              <span>
                {packagingType === 'closed_box_2x2'
                  ? isOpen
                    ? 'Top Tuck Flaps: Open'
                    : 'Closed Show-Box Carton'
                  : packagingType === 'basket_handle'
                  ? 'Basket Carrier with Handle'
                  : 'Tension Sleeve Wrap'}
              </span>
              <span className="inline-flex items-center gap-1.5 font-mono text-[10px] text-[#754D22] dark:text-[#D9A46C]">
                <span
                  className="w-3 h-3 rounded-[2px] border shrink-0"
                  style={{ backgroundColor: materialMeta.swatch, borderColor: materialMeta.border }}
                  aria-hidden="true"
                />
                <span>{materialMeta.name}</span>
              </span>
            </div>
          )}

          {/* Recessed Tray Well for Crisp Can Separation */}
          <div
            className="relative z-10 w-full rounded-sm border border-[#B6C4C5] dark:border-[#2F3A40] bg-[#EAE4D9] dark:bg-[#151A1D] px-2.5 sm:px-4 py-3.5 grid justify-items-center transition-all duration-300"
            style={{
              gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
              gap: exploded ? '18px' : '12px',
              transform: exploded ? 'translateZ(18px)' : 'translateZ(6px)',
            }}
          >
            {Array.from({ length: count }).map((_, index) => {
              const variant = activeVariants[index];
              const colorHex = variant?.colorHex || '#3C6E78';
              const displayName = variant?.name?.trim() ? variant.name.trim() : null;
              const art = variant?.artwork;

              // UNASSIGNED BAY — neutral lightweight wireframe bay, clearly distinct from finished cans
              if (!displayName) {
                return (
                  <div
                    key={variant?.id || `empty-${index}`}
                    role="group"
                    aria-label={`Slot ${index + 1}: Variant not assigned`}
                    className="flex flex-col items-center w-full"
                    style={{
                      transform: exploded ? `translateY(${index % 2 === 0 ? -5 : 5}px)` : 'none',
                    }}
                  >
                    <div
                      className={`relative ${canSizeClass} rounded-sm p-2 flex flex-col items-center justify-between border-2 border-dashed border-[#8EA1A8] dark:border-[#495B63] bg-[#E4DED3]/55 dark:bg-[#171D21]/70 text-center`}
                    >
                      <span className="text-[9.5px] font-mono text-[#5D6E76] dark:text-[#89979E] tabular-nums">
                        Slot #{index + 1}
                      </span>

                      <div className="px-0.5 my-auto">
                        <div className="text-[10.5px] font-medium text-[#465760] dark:text-[#9AA4A9] leading-tight">
                          Variant not assigned
                        </div>
                      </div>

                      <div
                        className="w-full flex flex-col gap-1"
                        onPointerDown={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => onSelectVariants?.(variant?.id)}
                          className="w-full py-1 px-1.5 rounded-sm bg-[#0E5B66] hover:bg-[#176D78] text-[10px] font-semibold text-[#FAF8F4] inline-flex items-center justify-center gap-1 cursor-pointer transition-colors"
                        >
                          <Plus className="w-2.5 h-2.5 shrink-0" />
                          <span>Add variant</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onSelectArtwork?.(variant?.id)}
                          className="w-full py-0.5 px-1.5 rounded-sm border border-[#9EB0B2] dark:border-[#3E4E54] bg-transparent hover:bg-[#F8F6F1] dark:hover:bg-[#1E2529] text-[9.5px] font-medium text-[#465760] dark:text-[#9AA4A9] hover:text-[#1E3340] dark:hover:text-[#E2DED6] inline-flex items-center justify-center gap-1 cursor-pointer transition-colors"
                        >
                          <ImageIcon className="w-2.5 h-2.5 shrink-0 text-[#0E5B66] dark:text-[#4EA3AD]" />
                          <span>Assign artwork</span>
                        </button>
                      </div>
                    </div>
                  </div>
                );
              }

              // ASSIGNED CANISTER — sharp cylinder silhouette, controlled satin shading, high-contrast front label
              const adaptiveSizeClass = getAdaptiveLabelSizeClass(displayName, cols);
              const accentTextColor = getContrastTextColor(colorHex);

              return (
                <div
                  key={variant?.id || `can-${index}`}
                  role="group"
                  aria-label={`Can ${index + 1}: ${displayName}, ${formatNum(variant?.volumeLiters ?? 0.5, 2)} liters, SKU ${variant?.sku || index + 1}`}
                  className="flex flex-col items-center w-full transition-transform duration-300"
                  style={{
                    transform: exploded ? `translateY(${index % 2 === 0 ? -5 : 5}px)` : 'none',
                  }}
                >
                  {/* Sharp Brushed Aluminum Top Chime & Neck Shoulder */}
                  <div className={`${canSizeClass} flex flex-col items-center`}>
                    <div
                      aria-hidden="true"
                      className="w-[82%] h-[5px] rounded-t-[3px] border-x border-t border-[#4B5B63] dark:border-[#7B8D96]"
                      style={{
                        background:
                          'linear-gradient(90deg, #98A4A8 0%, #DCE2E4 32%, #BCC6C9 68%, #8F9B9F 100%)',
                      }}
                    />
                    <div
                      aria-hidden="true"
                      className="w-[90%] h-[4px] border-x border-t border-[#4B5B63] dark:border-[#7B8D96]"
                      style={{
                        background:
                          'linear-gradient(90deg, #A4B0B4 0%, #E6ECEE 34%, #C4CED1 72%, #929EA2 100%)',
                      }}
                    />

                    {/* Main Cylindrical Can Body */}
                    <div
                      className={`relative w-full flex-1 rounded-t-[6px] rounded-b-[5px] flex flex-col justify-between overflow-hidden transition-all duration-200 ${
                        showWireframe
                          ? 'border-2 border-dashed border-[#0E5B66] dark:border-[#4EA3AD] bg-[#F8F6F1]/90 dark:bg-[#1E2529]/90'
                          : 'border-[1.5px] border-[#263842]/75 dark:border-[#8FA1AA]/65'
                      }`}
                      style={
                        showWireframe
                          ? undefined
                          : {
                              backgroundColor: colorHex,
                            }
                      }
                    >
                      {/* Optional Uploaded Can Artwork (crisp, unblurred, no muddy overlay) */}
                      {art && !showWireframe && (
                        <img
                          src={art.dataUrl}
                          alt={`${displayName} wrap artwork`}
                          className="absolute inset-0 w-full h-full object-cover pointer-events-none"
                          style={{
                            transform: `scale(${art.scale / 100}) rotate(${art.rotation}deg) translate(${art.offsetX}%, ${art.offsetY}%)`,
                          }}
                        />
                      )}

                      {/* Controlled Matte/Satin Cylindrical Shading (zero harsh reflections over label) */}
                      {!showWireframe && (
                        <div
                          aria-hidden="true"
                          className="absolute inset-0 pointer-events-none"
                          style={{
                            background: `linear-gradient(90deg,
                              rgba(17, 29, 38, 0.24) 0%,
                              rgba(17, 29, 38, 0.06) 14%,
                              rgba(250, 248, 244, ${(0.03 + satinFactor * 0.13).toFixed(3)}) 32%,
                              rgba(250, 248, 244, ${(0.01 + satinFactor * 0.06).toFixed(3)}) 46%,
                              rgba(17, 29, 38, 0.00) 64%,
                              rgba(17, 29, 38, 0.09) 86%,
                              rgba(17, 29, 38, 0.24) 100%)`,
                          }}
                        />
                      )}

                      {/* Top Colored Shoulder Band with Subtle Secondary Index */}
                      <div className="relative z-10 px-2 pt-1.5 flex items-center justify-between">
                        <span
                          className="text-[8.5px] font-mono font-semibold tabular-nums leading-none"
                          style={{
                            color: showWireframe
                              ? isDark
                                ? '#89ACBF'
                                : '#4E7083'
                              : art
                              ? '#111D26'
                              : accentTextColor,
                            backgroundColor: art && !showWireframe ? 'rgba(248,246,241,0.85)' : 'transparent',
                            padding: art && !showWireframe ? '1px 3px' : '0',
                            borderRadius: '2px',
                          }}
                        >
                          #{index + 1}
                        </span>
                        <span
                          className="text-[8.5px] font-mono tabular-nums leading-none opacity-85"
                          style={{
                            color: showWireframe
                              ? isDark
                                ? '#89ACBF'
                                : '#4E7083'
                              : art
                              ? '#111D26'
                              : accentTextColor,
                            backgroundColor: art && !showWireframe ? 'rgba(248,246,241,0.85)' : 'transparent',
                            padding: art && !showWireframe ? '1px 3px' : '0',
                            borderRadius: '2px',
                          }}
                        >
                          {formatNum(variant?.volumeLiters ?? 0.5, 2)}L
                        </span>
                      </div>

                      {/* Large High-Contrast Front-Facing Product Label Plate */}
                      <div className="relative z-10 my-auto px-[2px]">
                        <div
                          title={displayName}
                          className="w-full rounded-[2px] bg-[#F8F6F1]/96 dark:bg-[#F6F3EC]/96 px-1.5 py-2 border-y border-[#1E3340]/25 flex flex-col items-center justify-center text-center shadow-[0_1px_2px_rgba(17,29,38,0.10)]"
                          style={{
                            borderTopWidth: '3px',
                            borderTopColor: colorHex,
                            borderBottomWidth: '2px',
                            borderBottomColor: colorHex,
                          }}
                        >
                          <span
                            className={`${adaptiveSizeClass} font-bold text-[#111D26] leading-[1.16] tracking-[-0.01em] line-clamp-2 break-words`}
                          >
                            {displayName}
                          </span>
                          <span className="mt-1 text-[8.5px] font-mono text-[#465760] tabular-nums leading-none">
                            {variant?.sku || `SKU-${String(index + 1).padStart(2, '0')}`}
                          </span>
                        </div>
                      </div>

                      {/* Bottom Brushed Aluminum Base Chime */}
                      <div
                        aria-hidden="true"
                        className="relative z-10 h-[5px] w-full border-t border-[#3E5059]/45"
                        style={{
                          background:
                            'linear-gradient(90deg, #8F9B9F 0%, #D6DDE0 36%, #B4BFC2 72%, #869296 100%)',
                        }}
                      />
                    </div>

                    {/* Soft Grounded Contact Shadow (no heavy blur/bloom) */}
                    <div
                      aria-hidden="true"
                      className="w-[84%] h-[4px] rounded-full bg-[#1E3340]/22 dark:bg-black/45 mt-0.5"
                    />
                  </div>
                </div>
              );
            })}
          </div>

          {/* Crisp Perimeter Footer Frame */}
          {showPanels && (
            <div className="relative z-10 w-full mt-3 px-3 py-1.5 rounded-sm border border-[#B6C4C5] dark:border-[#334045] bg-[#F1EEE7] dark:bg-[#171C1F] flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-[#1E3340] dark:text-[#E2DED6]">
              <span>
                {packLayout} Envelope · {specs.coatingOption} · {specs.printingMethod}
              </span>
              <span className="tabular-nums text-[#4E7083] dark:text-[#89ACBF] font-medium">
                {formatNum(specs.cartonLength, 1)} × {formatNum(specs.cartonWidth, 1)} ×{' '}
                {formatNum(specs.cartonHeight, 1)} cm
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Bottom Summary Strip */}
      <div className="bg-[#F8F6F1] dark:bg-[#1E2529] border-t border-[#B6C4C5] dark:border-[#334045] px-4 py-2 grid grid-cols-3 gap-2 text-[11px] shrink-0">
        <div>
          <span className="text-[#5D6E76] dark:text-[#9AA4A9] block text-[10px]">Total Liquid Volume</span>
          <span className="font-mono font-semibold text-[#1E3340] dark:text-[#E2DED6] tabular-nums">
            {formatNum(totalVolumeLiters, 2)} L ({count} units)
          </span>
        </div>
        <div className="text-center">
          <span className="text-[#5D6E76] dark:text-[#9AA4A9] block text-[10px]">Outer Envelope</span>
          <span className="font-mono font-semibold text-[#4E7083] dark:text-[#89ACBF] tabular-nums">
            {formatNum(specs.cartonLength, 1)} × {formatNum(specs.cartonWidth, 1)} ×{' '}
            {formatNum(specs.cartonHeight, 1)} cm
          </span>
        </div>
        <div className="text-right">
          <span className="text-[#5D6E76] dark:text-[#9AA4A9] block text-[10px]">Est. Filled Weight</span>
          <span className="font-mono font-semibold text-[#1E3340] dark:text-[#E2DED6] tabular-nums">
            ~ {formatNum(netWeightKg, 2)} kg
          </span>
        </div>
      </div>
    </div>
  );
};
