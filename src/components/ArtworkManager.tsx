import React, { useEffect, useRef, useState } from 'react';
import { ArtworkAsset, LAYOUT_CONFIG, PackagingSpecs } from '../types';
import { computeArtworkDpi, formatNum, isArtworkExceedingSafeZone } from '../utils/validation';
import { Upload, Trash2, RotateCcw, AlertTriangle, CheckCircle2, Image as ImageIcon, Info } from 'lucide-react';

interface ArtworkManagerProps {
  specs: PackagingSpecs;
  initialTargetId?: string;
  onUpdateBoxArtwork: (art: ArtworkAsset | null) => void;
  onUpdateVariantArtwork: (variantId: string, art: ArtworkAsset | null) => void;
}

const ACCEPTED_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml'];
const MAX_SIZE_BYTES = 15 * 1024 * 1024;

export const ArtworkManager: React.FC<ArtworkManagerProps> = ({
  specs,
  initialTargetId,
  onUpdateBoxArtwork,
  onUpdateVariantArtwork,
}) => {
  const { count } = LAYOUT_CONFIG[specs.packLayout] || LAYOUT_CONFIG['2x2'];
  const activeVariants = specs.variants.slice(0, count);

  const [selectedTarget, setSelectedTarget] = useState<string>(initialTargetId || 'box');
  const [isDragging, setIsDragging] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (initialTargetId) {
      setSelectedTarget(initialTargetId);
    }
  }, [initialTargetId]);

  const currentAsset: ArtworkAsset | null =
    selectedTarget === 'box'
      ? specs.boxArtwork
      : activeVariants.find((v) => v.id === selectedTarget)?.artwork ?? null;

  const setCurrentAsset = (asset: ArtworkAsset | null) => {
    if (selectedTarget === 'box') {
      onUpdateBoxArtwork(asset);
    } else {
      onUpdateVariantArtwork(selectedTarget, asset);
    }
  };

  const targetWidthCm =
    selectedTarget === 'box' ? specs.cartonLength : specs.canDiameter * Math.PI;
  const targetHeightCm =
    selectedTarget === 'box' ? specs.cartonHeight : specs.canHeight;

  const inspectImageFile = (file: File) => {
    setErrorMsg(null);
    if (!ACCEPTED_TYPES.includes(file.type)) {
      setErrorMsg('Unsupported file type. Please upload PNG, JPG, WebP, or SVG artwork.');
      return;
    }
    if (file.size > MAX_SIZE_BYTES) {
      setErrorMsg('File exceeds 15 MB limit. Please compress or resize before uploading.');
      return;
    }

    setIsLoading(true);
    const reader = new FileReader();
    reader.onerror = () => {
      setIsLoading(false);
      setErrorMsg('Failed to read the selected file.');
    };
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const img = new Image();
      img.onerror = () => {
        setIsLoading(false);
        setErrorMsg('The file could not be decoded as a valid image.');
      };
      img.onload = () => {
        let hasTransparency = file.type === 'image/svg+xml';
        if (!hasTransparency && img.naturalWidth > 0 && img.naturalHeight > 0) {
          try {
            const canvas = document.createElement('canvas');
            const sampleW = Math.min(128, img.naturalWidth);
            const sampleH = Math.min(128, img.naturalHeight);
            canvas.width = sampleW;
            canvas.height = sampleH;
            const ctx = canvas.getContext('2d');
            if (ctx) {
              ctx.drawImage(img, 0, 0, sampleW, sampleH);
              const pixels = ctx.getImageData(0, 0, sampleW, sampleH).data;
              for (let i = 3; i < pixels.length; i += 16) {
                if (pixels[i] < 250) {
                  hasTransparency = true;
                  break;
                }
              }
            }
          } catch {
            // Canvas inspection skipped
          }
        }

        const newAsset: ArtworkAsset = {
          id: `art-${Date.now()}`,
          fileName: file.name,
          fileSizeBytes: file.size,
          mimeType: file.type,
          dataUrl,
          naturalWidth: img.naturalWidth || 1200,
          naturalHeight: img.naturalHeight || 1200,
          hasTransparency,
          scale: 100,
          rotation: 0,
          offsetX: 0,
          offsetY: 0,
          cropX: 0,
          cropY: 0,
          cropWidth: 100,
          cropHeight: 100,
          showSafeZone: true,
          showBleed: true,
        };
        setCurrentAsset(newAsset);
        setIsLoading(false);
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) inspectImageFile(file);
  };

  const updateField = <K extends keyof ArtworkAsset>(key: K, value: ArtworkAsset[K]) => {
    if (!currentAsset) return;
    setCurrentAsset({ ...currentAsset, [key]: value });
  };

  const resetTransforms = () => {
    if (!currentAsset) return;
    setCurrentAsset({
      ...currentAsset,
      scale: 100,
      rotation: 0,
      offsetX: 0,
      offsetY: 0,
      cropX: 0,
      cropY: 0,
      cropWidth: 100,
      cropHeight: 100,
    });
  };

  const effectiveDpi = currentAsset
    ? computeArtworkDpi(currentAsset, targetWidthCm, targetHeightCm)
    : 0;
  const exceedsSafeZone = currentAsset ? isArtworkExceedingSafeZone(currentAsset) : false;

  return (
    <div className="space-y-4">
      {/* Target Surface Selector */}
      <div className="space-y-1.5">
        <label htmlFor="artwork-target-select" className="block text-xs font-medium text-[#1E3340] dark:text-[#E2DED6]">
          Print Surface Target
        </label>
        <select
          id="artwork-target-select"
          value={selectedTarget}
          onChange={(e) => {
            setSelectedTarget(e.target.value);
            setErrorMsg(null);
          }}
          className="w-full bg-[#F8F6F1] dark:bg-[#252E33] border border-[#B6C4C5] dark:border-[#334045] text-[#1E3340] dark:text-[#E2DED6] text-xs rounded-sm px-2.5 py-2 focus:border-[#0E5B66] dark:focus:border-[#4EA3AD]"
        >
          <option value="box">
            Outer Carton Wrap ({formatNum(specs.cartonLength)} × {formatNum(specs.cartonHeight)} cm){' '}
            {specs.boxArtwork ? '· Uploaded' : ''}
          </option>
          {activeVariants.map((v, idx) => (
            <option key={v.id} value={v.id}>
              Can #{idx + 1}: {v.name?.trim() || 'Variant not assigned'}{' '}
              {v.artwork ? `· ${v.artwork.fileName}` : '· No artwork'}
            </option>
          ))}
        </select>
      </div>

      {/* Drop Zone & Upload */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        className={`rounded-sm border border-dashed p-5 text-center transition-colors ${
          isDragging
            ? 'border-[#0E5B66] bg-[#DCEAEA] dark:border-[#4EA3AD] dark:bg-[#1A393F]'
            : 'border-[#8A9EA0] dark:border-[#334045] bg-[#E4DED3] dark:bg-[#151A1D] hover:border-[#0E5B66] dark:hover:border-[#4EA3AD]'
        }`}
      >
        <input
          ref={fileInputRef}
          id="artwork-file-input"
          type="file"
          accept=".png,.jpg,.jpeg,.webp,.svg,image/png,image/jpeg,image/webp,image/svg+xml"
          className="sr-only"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) inspectImageFile(file);
            e.target.value = '';
          }}
        />
        <Upload className="w-5 h-5 text-[#0E5B66] dark:text-[#4EA3AD] mx-auto mb-1.5" />
        <p className="text-xs text-[#1E3340] dark:text-[#E2DED6] font-medium">
          Drag and drop print artwork here, or{' '}
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="text-[#0E5B66] dark:text-[#4EA3AD] underline hover:text-[#176D78] cursor-pointer"
          >
            browse file
          </button>
        </p>
        <p className="text-[11px] text-[#465760] dark:text-[#9AA4A9] mt-1">
          PNG, JPG, WebP, SVG (max 15 MB) · Print area:{' '}
          <span className="font-mono tabular-nums text-[#0E5B66] dark:text-[#4EA3AD] font-medium">
            {formatNum(targetWidthCm, 1)} × {formatNum(targetHeightCm, 1)} cm
          </span>
        </p>
      </div>

      {isLoading && (
        <div className="p-3 rounded-sm bg-[#E4DED3] dark:bg-[#151A1D] border border-[#B6C4C5] dark:border-[#334045] text-xs text-[#465760] dark:text-[#9AA4A9]">
          Inspecting image dimensions, DPI, and alpha channel...
        </div>
      )}

      {errorMsg && (
        <div role="alert" className="p-3 rounded-sm bg-[#F4E3DF] dark:bg-[#B94A3B]/15 border border-[#B94A3B]/60 text-xs text-[#8F372B] dark:text-[#E5A79C] flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 text-[#B94A3B] shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Empty State */}
      {!currentAsset && !isLoading && (
        <div className="p-5 rounded-sm bg-[#E4DED3] dark:bg-[#151A1D] border border-[#B6C4C5] dark:border-[#334045] text-center space-y-1">
          <ImageIcon className="w-5 h-5 text-[#4E7083] dark:text-[#89ACBF] mx-auto" />
          <p className="text-xs text-[#1E3340] dark:text-[#E2DED6] font-medium">
            No artwork uploaded for this surface
          </p>
          <p className="text-[11px] text-[#465760] dark:text-[#9AA4A9]">
            Upload a file above to inspect bleed, safe zone, DPI, and wrap placement.
          </p>
        </div>
      )}

      {/* Active Artwork Editor & Preflight */}
      {currentAsset && (
        <div className="space-y-4 pt-2 border-t border-[#B6C4C5] dark:border-[#334045]">
          {/* Interactive Safe-Zone & Bleed Visual Preview */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-[#1E3340] dark:text-[#E2DED6] truncate max-w-[200px]" title={currentAsset.fileName}>
                {currentAsset.fileName}
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={resetTransforms}
                  className="px-2 py-1 rounded-sm text-[11px] bg-[#F8F6F1] dark:bg-[#252E33] border border-[#B6C4C5] dark:border-[#334045] text-[#5D6E76] dark:text-[#9AA4A9] hover:text-[#1E3340] dark:hover:text-[#E2DED6] flex items-center gap-1 cursor-pointer transition-colors"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Reset</span>
                </button>
                <button
                  type="button"
                  onClick={() => setCurrentAsset(null)}
                  className="px-2 py-1 rounded-sm text-[11px] border border-[#B94A3B]/55 text-[#8F372B] dark:text-[#E5A79C] hover:bg-[#F4E3DF] dark:hover:bg-[#B94A3B]/15 flex items-center gap-1 cursor-pointer transition-colors"
                >
                  <Trash2 className="w-3 h-3" />
                  <span>Remove</span>
                </button>
              </div>
            </div>

            <div className="relative h-44 w-full bg-[#D5DFDF] dark:bg-[#11171A] rounded-sm border border-[#B6C4C5] dark:border-[#334045] overflow-hidden flex items-center justify-center">
              <div
                className="relative overflow-hidden w-48 h-32 border border-[#1E3340]/35 dark:border-[#E2DED6]/35 bg-[#F8F6F1] dark:bg-[#1E2529]"
                style={{
                  clipPath: `inset(${currentAsset.cropY / 4}% ${Math.max(0, 100 - currentAsset.cropWidth) / 2}% ${Math.max(0, 100 - currentAsset.cropHeight) / 2}% ${currentAsset.cropX / 4}%)`,
                }}
              >
                <img
                  src={currentAsset.dataUrl}
                  alt={`Preview of ${currentAsset.fileName}`}
                  className="w-full h-full object-cover transition-transform duration-100"
                  style={{
                    transform: `scale(${currentAsset.scale / 100}) rotate(${currentAsset.rotation}deg) translate(${currentAsset.offsetX}%, ${currentAsset.offsetY}%)`,
                  }}
                />
              </div>

              {/* Bleed Area Overlay */}
              {currentAsset.showBleed && (
                <div
                  className="absolute inset-3 border border-dashed border-[#B9824A] pointer-events-none"
                  aria-hidden="true"
                >
                  <span className="absolute top-0.5 left-1 text-[9px] font-mono text-[#754D22] dark:text-[#D9A46C] bg-[#F8F6F1]/95 dark:bg-[#1E2529]/90 px-1">
                    Bleed +{formatNum(specs.bleedMm, 1)} mm
                  </span>
                </div>
              )}

              {/* Safe Zone Overlay */}
              {currentAsset.showSafeZone && (
                <div
                  className="absolute inset-7 border border-dashed border-[#2E6F5B] pointer-events-none"
                  aria-hidden="true"
                >
                  <span className="absolute bottom-0.5 right-1 text-[9px] font-mono text-[#235747] dark:text-[#6EB59E] bg-[#F8F6F1]/95 dark:bg-[#1E2529]/90 px-1">
                    Safe Zone
                  </span>
                </div>
              )}
            </div>

            {/* Guide Overlay Toggles */}
            <div className="flex items-center gap-4 text-xs">
              <label className="flex items-center gap-1.5 text-[#1E3340] dark:text-[#E2DED6] cursor-pointer">
                <input
                  type="checkbox"
                  checked={currentAsset.showSafeZone}
                  onChange={(e) => updateField('showSafeZone', e.target.checked)}
                  className="accent-[#2E6F5B]"
                />
                <span>Show safe zone</span>
              </label>
              <label className="flex items-center gap-1.5 text-[#1E3340] dark:text-[#E2DED6] cursor-pointer">
                <input
                  type="checkbox"
                  checked={currentAsset.showBleed}
                  onChange={(e) => updateField('showBleed', e.target.checked)}
                  className="accent-[#B9824A]"
                />
                <span>Show bleed ({formatNum(specs.bleedMm, 1)} mm)</span>
              </label>
            </div>
          </div>

          {/* Transform & Crop Sliders */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-[#B6C4C5] dark:border-[#334045] text-xs">
            <div>
              <label htmlFor="art-scale" className="flex justify-between text-[11px] text-[#5D6E76] dark:text-[#9AA4A9] mb-1">
                <span>Scale</span>
                <span className="font-mono tabular-nums text-[#1E3340] dark:text-[#E2DED6]">{currentAsset.scale}%</span>
              </label>
              <input
                id="art-scale"
                type="range"
                min="50"
                max="200"
                value={currentAsset.scale}
                onChange={(e) => updateField('scale', parseInt(e.target.value, 10))}
                className="w-full accent-[#0E5B66] dark:accent-[#4EA3AD]"
              />
            </div>

            <div>
              <label htmlFor="art-rotate" className="flex justify-between text-[11px] text-[#5D6E76] dark:text-[#9AA4A9] mb-1">
                <span>Rotate</span>
                <span className="font-mono tabular-nums text-[#1E3340] dark:text-[#E2DED6]">{currentAsset.rotation}°</span>
              </label>
              <input
                id="art-rotate"
                type="range"
                min="-180"
                max="180"
                value={currentAsset.rotation}
                onChange={(e) => updateField('rotation', parseInt(e.target.value, 10))}
                className="w-full accent-[#0E5B66] dark:accent-[#4EA3AD]"
              />
            </div>

            <div>
              <label htmlFor="art-crop-w" className="flex justify-between text-[11px] text-[#5D6E76] dark:text-[#9AA4A9] mb-1">
                <span>Crop Width</span>
                <span className="font-mono tabular-nums text-[#1E3340] dark:text-[#E2DED6]">{currentAsset.cropWidth}%</span>
              </label>
              <input
                id="art-crop-w"
                type="range"
                min="30"
                max="100"
                value={currentAsset.cropWidth}
                onChange={(e) => updateField('cropWidth', parseInt(e.target.value, 10))}
                className="w-full accent-[#0E5B66] dark:accent-[#4EA3AD]"
              />
            </div>

            <div>
              <label htmlFor="art-crop-h" className="flex justify-between text-[11px] text-[#5D6E76] dark:text-[#9AA4A9] mb-1">
                <span>Crop Height</span>
                <span className="font-mono tabular-nums text-[#1E3340] dark:text-[#E2DED6]">{currentAsset.cropHeight}%</span>
              </label>
              <input
                id="art-crop-h"
                type="range"
                min="30"
                max="100"
                value={currentAsset.cropHeight}
                onChange={(e) => updateField('cropHeight', parseInt(e.target.value, 10))}
                className="w-full accent-[#0E5B66] dark:accent-[#4EA3AD]"
              />
            </div>

            <div>
              <label htmlFor="art-off-x" className="flex justify-between text-[11px] text-[#5D6E76] dark:text-[#9AA4A9] mb-1">
                <span>Horizontal Position</span>
                <span className="font-mono tabular-nums text-[#1E3340] dark:text-[#E2DED6]">{currentAsset.offsetX}%</span>
              </label>
              <input
                id="art-off-x"
                type="range"
                min="-40"
                max="40"
                value={currentAsset.offsetX}
                onChange={(e) => updateField('offsetX', parseInt(e.target.value, 10))}
                className="w-full accent-[#0E5B66] dark:accent-[#4EA3AD]"
              />
            </div>

            <div>
              <label htmlFor="art-off-y" className="flex justify-between text-[11px] text-[#5D6E76] dark:text-[#9AA4A9] mb-1">
                <span>Vertical Position</span>
                <span className="font-mono tabular-nums text-[#1E3340] dark:text-[#E2DED6]">{currentAsset.offsetY}%</span>
              </label>
              <input
                id="art-off-y"
                type="range"
                min="-40"
                max="40"
                value={currentAsset.offsetY}
                onChange={(e) => updateField('offsetY', parseInt(e.target.value, 10))}
                className="w-full accent-[#0E5B66] dark:accent-[#4EA3AD]"
              />
            </div>
          </div>

          {/* Preflight Measurement Strip */}
          <div className="pt-3 border-t border-[#B6C4C5] dark:border-[#334045] space-y-2.5 text-xs">
            <div className="font-semibold text-[#1E3340] dark:text-[#E2DED6]">Preflight Inspection</div>

            <div className="grid grid-cols-2 border border-[#B6C4C5] dark:border-[#334045] divide-x divide-[#B6C4C5] dark:divide-[#334045] bg-[#F8F6F1] dark:bg-[#1E2529] text-[11px]">
              <div className="p-2.5">
                <span className="text-[#5D6E76] dark:text-[#9AA4A9] block">Source Pixels</span>
                <span className="font-mono tabular-nums text-[#1E3340] dark:text-[#E2DED6] font-medium">
                  {currentAsset.naturalWidth} × {currentAsset.naturalHeight} px
                </span>
              </div>

              <div className="p-2.5">
                <span className="text-[#5D6E76] dark:text-[#9AA4A9] block">Effective Print DPI</span>
                <span
                  className={`font-mono tabular-nums font-semibold ${
                    effectiveDpi >= 300 || currentAsset.mimeType === 'image/svg+xml'
                      ? 'text-[#235747] dark:text-[#6EB59E]'
                      : effectiveDpi >= 150
                      ? 'text-[#754D22] dark:text-[#D9A46C]'
                      : 'text-[#8F372B] dark:text-[#E5A79C]'
                  }`}
                >
                  {currentAsset.mimeType === 'image/svg+xml' ? 'Vector (Infinite)' : `${effectiveDpi} DPI`}
                </span>
              </div>
            </div>

            <div className="space-y-1.5 text-[11px] text-[#5D6E76] dark:text-[#9AA4A9]">
              <div className="flex items-start gap-2">
                {effectiveDpi >= 300 || currentAsset.mimeType === 'image/svg+xml' ? (
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#2E6F5B] shrink-0 mt-0.5" />
                ) : (
                  <AlertTriangle className="w-3.5 h-3.5 text-[#B94A3B] shrink-0 mt-0.5" />
                )}
                <span>
                  {currentAsset.mimeType === 'image/svg+xml'
                    ? 'Vector SVG scales cleanly at any print size.'
                    : effectiveDpi >= 300
                    ? 'Resolution meets 300 DPI commercial print standard.'
                    : `Effective DPI is ${effectiveDpi}. Recommend 300 DPI for sharp offset/flexo text.`}
                </span>
              </div>

              <div className="flex items-start gap-2">
                <Info className="w-3.5 h-3.5 text-[#4E7083] dark:text-[#89ACBF] shrink-0 mt-0.5" />
                <span>
                  Color space: Browser raster files are RGB. Exported print files require CMYK / Pantone separation by your print shop before plate making.
                </span>
              </div>

              <div className="flex items-start gap-2">
                {currentAsset.hasTransparency ? (
                  <AlertTriangle className="w-3.5 h-3.5 text-[#B9824A] shrink-0 mt-0.5" />
                ) : (
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#2E6F5B] shrink-0 mt-0.5" />
                )}
                <span>
                  {currentAsset.hasTransparency
                    ? 'Transparency detected: transparent regions will reveal underlying cardboard stock unless a white ink underbase is specified.'
                    : 'Opaque artwork: no alpha transparency detected.'}
                </span>
              </div>

              {exceedsSafeZone && (
                <div className="flex items-start gap-2 text-[#8F372B] dark:text-[#E5A79C]">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <span>
                    Safe area warning: current scale or offset places artwork close to fold/trim lines.
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
