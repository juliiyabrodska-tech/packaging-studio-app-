import React, { useEffect, useRef, useState } from 'react';
import { CanVariant, LAYOUT_CONFIG, PackLayout } from '../types';
import { formatNum, validateNumericInput } from '../utils/validation';
import {
  Plus,
  Trash2,
  Copy,
  GripVertical,
  Upload,
  ArrowUp,
  ArrowDown,
  Image as ImageIcon,
  Check,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';

interface VariantsManagerProps {
  packLayout: PackLayout;
  variants: CanVariant[];
  focusedVariantId?: string | null;
  onChangeLayout: (layout: PackLayout) => void;
  onChangeVariants: (variants: CanVariant[]) => void;
  onJumpToArtwork: (variantId?: string) => void;
  onNumericErrorsChange?: (errors: Record<string, string>) => void;
}

const COLOR_PRESETS = [
  { hex: '#9E4756', label: 'Muted Berry Red' },
  { hex: '#3F7D6A', label: 'Calm Lime Teal' },
  { hex: '#4E4B7A', label: 'Deep Berry Violet' },
  { hex: '#B97A3D', label: 'Warm Amber Orange' },
  { hex: '#3C6E78', label: 'Steel Teal' },
  { hex: '#6E5A4F', label: 'Roasted Bronze' },
  { hex: '#5A7247', label: 'Botanical Olive' },
  { hex: '#4B647D', label: 'Slate Cobalt' },
];

export const VariantsManager: React.FC<VariantsManagerProps> = ({
  packLayout,
  variants,
  focusedVariantId,
  onChangeLayout,
  onChangeVariants,
  onJumpToArtwork,
  onNumericErrorsChange,
}) => {
  const { count } = LAYOUT_CONFIG[packLayout] || LAYOUT_CONFIG['2x2'];
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkVolume, setBulkVolume] = useState<string>('0.5');
  const [bulkVolumeError, setBulkVolumeError] = useState<string | null>(null);
  const [volumeDrafts, setVolumeDrafts] = useState<Record<string, string>>({});
  const [volumeErrors, setVolumeErrors] = useState<Record<string, string>>({});
  const [bulkColor, setBulkColor] = useState<string>('#3C6E78');
  const [csvFeedback, setCsvFeedback] = useState<string | null>(null);
  const csvInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const activeIds = new Set(variants.map((v) => v.id));
    setVolumeDrafts((prev) => {
      const next: Record<string, string> = {};
      variants.forEach((v) => {
        next[v.id] = prev[v.id] !== undefined ? prev[v.id] : String(v.volumeLiters);
      });
      return next;
    });
    setVolumeErrors((prev) => {
      const next: Record<string, string> = {};
      Object.keys(prev).forEach((id) => {
        const msg = prev[id];
        if (activeIds.has(id) && msg) next[id] = msg;
      });
      return next;
    });
  }, [variants]);

  useEffect(() => {
    if (!onNumericErrorsChange) return;
    const namedErrors: Record<string, string> = {};
    if (bulkVolumeError) {
      namedErrors['Bulk Volume'] = bulkVolumeError;
    }
    variants.forEach((v, idx) => {
      if (volumeErrors[v.id]) {
        namedErrors[`Can #${idx + 1} Volume`] = volumeErrors[v.id];
      }
    });
    onNumericErrorsChange(namedErrors);
  }, [bulkVolumeError, volumeErrors, variants, onNumericErrorsChange]);

  const updateVariant = (id: string, patch: Partial<CanVariant>) => {
    onChangeVariants(variants.map((v) => (v.id === id ? { ...v, ...patch } : v)));
  };

  const handleVolumeChange = (id: string, raw: string) => {
    setVolumeDrafts((prev) => ({ ...prev, [id]: raw }));
    const err = validateNumericInput('volumeLiters', raw);
    setVolumeErrors((prev) => {
      const next = { ...prev };
      if (err) next[id] = err;
      else delete next[id];
      return next;
    });
    if (!err) {
      updateVariant(id, { volumeLiters: parseFloat(raw) });
    }
  };

  const addVariant = () => {
    const nextIdx = variants.length + 1;
    const presetColor = COLOR_PRESETS[(nextIdx - 1) % COLOR_PRESETS.length].hex;
    const newVar: CanVariant = {
      id: `var-${Date.now()}-${nextIdx}`,
      name: '',
      colorHex: presetColor,
      volumeLiters: 0.5,
      sku: `SKU-0${nextIdx}`,
      artwork: null,
    };
    onChangeVariants([...variants, newVar]);
  };

  const duplicateVariant = (v: CanVariant) => {
    const copy: CanVariant = {
      ...v,
      id: `var-${Date.now()}`,
      name: v.name ? `${v.name} (Copy)` : '',
      sku: `${v.sku}-COPY`,
    };
    onChangeVariants([...variants, copy]);
  };

  const deleteVariant = (id: string) => {
    onChangeVariants(variants.filter((v) => v.id !== id));
    setSelectedIds((prev) => prev.filter((x) => x !== id));
  };

  const moveVariant = (from: number, to: number) => {
    if (to < 0 || to >= variants.length || from === to) return;
    const copy = [...variants];
    const [moved] = copy.splice(from, 1);
    copy.splice(to, 0, moved);
    onChangeVariants(copy);
  };

  const handleCsvUpload = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result || '');
      const lines = text
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);

      if (lines.length === 0) {
        setCsvFeedback('CSV file is empty.');
        return;
      }

      const imported: CanVariant[] = [];
      lines.forEach((line, idx) => {
        const parts = line.split(/[;,]/).map((p) => p.trim());
        if (idx === 0 && parts[0].toLowerCase() === 'name') return;
        const name = parts[0] || '';
        const colorHex = /^#[0-9a-fA-F]{6}$/.test(parts[1] || '')
          ? parts[1]
          : COLOR_PRESETS[idx % COLOR_PRESETS.length].hex;
        const vol = parseFloat(parts[2] || '0.5');
        const sku = parts[3] || `SKU-${imported.length + 1}`;
        imported.push({
          id: `var-csv-${Date.now()}-${idx}`,
          name,
          colorHex,
          volumeLiters: Number.isFinite(vol) && vol > 0 ? vol : 0.5,
          sku,
          artwork: null,
        });
      });

      if (imported.length > 0) {
        onChangeVariants(imported);
        setCsvFeedback(`Imported ${imported.length} variants from CSV.`);
      } else {
        setCsvFeedback('No valid variant rows found in CSV.');
      }
    };
    reader.readAsText(file);
  };

  const toggleSelected = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const applyBulkEdit = () => {
    const err = validateNumericInput('volumeLiters', bulkVolume);
    if (err) {
      setBulkVolumeError(err);
      return;
    }
    setBulkVolumeError(null);
    const targetIds = selectedIds.length > 0 ? selectedIds : variants.map((v) => v.id);
    const parsedVol = parseFloat(bulkVolume);
    setVolumeDrafts((prev) => {
      const next = { ...prev };
      targetIds.forEach((id) => {
        next[id] = bulkVolume;
      });
      return next;
    });
    setVolumeErrors((prev) => {
      const next = { ...prev };
      targetIds.forEach((id) => {
        delete next[id];
      });
      return next;
    });
    onChangeVariants(
      variants.map((v) =>
        targetIds.includes(v.id)
          ? {
              ...v,
              colorHex: bulkColor,
              volumeLiters: parsedVol,
            }
          : v
      )
    );
  };

  return (
    <div className="space-y-4">
      {/* Layout Matrix Selector */}
      <div className="space-y-1.5">
        <span className="block text-xs font-medium text-[#1E3340] dark:text-[#E2DED6]">
          Pack Matrix Layout
        </span>
        <div className="grid grid-cols-5 gap-1.5" role="group" aria-label="Pack layout matrix">
          {(Object.keys(LAYOUT_CONFIG) as PackLayout[]).map((layout) => {
            const isSelected = packLayout === layout;
            return (
              <button
                key={layout}
                type="button"
                onClick={() => onChangeLayout(layout)}
                aria-pressed={isSelected}
                className={`py-1.5 px-1.5 rounded-sm text-xs font-mono transition-colors cursor-pointer border inline-flex items-center justify-center gap-1 ${
                  isSelected
                    ? 'bg-[#0E5B66] dark:bg-[#1A393F] border-[#0E5B66] dark:border-[#4EA3AD] text-[#FAF8F4] font-semibold'
                    : 'bg-[#F8F6F1] dark:bg-[#252E33] border-[#B6C4C5] dark:border-[#334045] text-[#1E3340] dark:text-[#E2DED6] hover:border-[#0E5B66] dark:hover:border-[#4EA3AD]'
                }`}
              >
                {isSelected && <Check className="w-3 h-3 shrink-0" aria-hidden="true" />}
                <span>{layout}</span>
              </button>
            );
          })}
        </div>
        <p className="text-[11px] text-[#5D6E76] dark:text-[#9AA4A9]">
          Active grid uses <span className="font-mono font-medium text-[#4E7083] dark:text-[#89ACBF]">{count}</span> canister positions. Empty slots stay unassigned until named.
        </p>
      </div>

      {/* Action Toolbar: Add & CSV Import */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#B6C4C5] dark:border-[#334045]">
        <button
          type="button"
          onClick={addVariant}
          className="px-3.5 py-2 rounded-sm text-xs font-semibold bg-[#0E5B66] hover:bg-[#176D78] border border-[#09434B] text-[#FAF8F4] flex items-center gap-1.5 cursor-pointer transition-colors"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Add Variant</span>
        </button>

        <div className="flex items-center gap-2">
          <input
            ref={csvInputRef}
            type="file"
            accept=".csv,text/csv"
            className="sr-only"
            id="variants-csv-input"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) handleCsvUpload(file);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            onClick={() => csvInputRef.current?.click()}
            className="px-3 py-2 rounded-sm text-xs font-medium bg-[#F8F6F1] dark:bg-[#252E33] border border-[#B6C4C5] dark:border-[#334045] text-[#1E3340] dark:text-[#E2DED6] hover:border-[#0E5B66] dark:hover:border-[#4EA3AD] flex items-center gap-1.5 cursor-pointer transition-colors"
            title="CSV format: Name,ColorHex,VolumeLiters,SKU"
          >
            <Upload className="w-3.5 h-3.5 text-[#0E5B66] dark:text-[#4EA3AD]" />
            <span>Import CSV</span>
          </button>
        </div>
      </div>

      {csvFeedback && (
        <p className="text-[11px] text-[#235747] dark:text-[#6EB59E] bg-[#DCECE6] dark:bg-[#2E6F5B]/15 border border-[#2E6F5B]/45 rounded-sm px-3 py-2">
          {csvFeedback}
        </p>
      )}

      {/* Bulk Edit Strip */}
      {variants.length > 0 && (
        <div className="p-3 rounded-sm bg-[#E4DED3] dark:bg-[#151A1D] border border-[#B6C4C5] dark:border-[#334045] flex flex-wrap items-end gap-2.5 text-xs">
          <div className="flex-1 min-w-[110px]">
            <label htmlFor="bulk-volume" className="block text-[11px] text-[#465760] dark:text-[#9AA4A9] mb-1">
              Bulk Volume (L, 0.1–2)
            </label>
            <input
              id="bulk-volume"
              type="text"
              inputMode="decimal"
              aria-invalid={Boolean(bulkVolumeError)}
              value={bulkVolume}
              onChange={(e) => {
                const raw = e.target.value;
                setBulkVolume(raw);
                setBulkVolumeError(validateNumericInput('volumeLiters', raw));
              }}
              className={`w-full bg-[#F8F6F1] dark:bg-[#252E33] border text-[#1E3340] dark:text-[#E2DED6] rounded-sm px-2.5 py-1.5 text-xs font-mono ${
                bulkVolumeError ? 'border-[#B94A3B]' : 'border-[#B6C4C5] dark:border-[#334045]'
              }`}
            />
            {bulkVolumeError && (
              <p role="alert" className="mt-1 text-[11px] text-[#8F372B] dark:text-[#E5A79C]">
                {bulkVolumeError}
              </p>
            )}
          </div>
          <div>
            <label htmlFor="bulk-color" className="block text-[11px] text-[#465760] dark:text-[#9AA4A9] mb-1">
              Ink Swatch
            </label>
            <input
              id="bulk-color"
              type="color"
              value={bulkColor}
              onChange={(e) => setBulkColor(e.target.value)}
              className="h-8 w-10 bg-[#F8F6F1] dark:bg-[#252E33] border border-[#B6C4C5] dark:border-[#334045] rounded-sm cursor-pointer"
            />
          </div>
          <button
            type="button"
            onClick={applyBulkEdit}
            className="px-3 py-1.5 rounded-sm text-xs font-medium bg-[#F8F6F1] dark:bg-[#252E33] border border-[#B6C4C5] dark:border-[#334045] text-[#1E3340] dark:text-[#E2DED6] hover:border-[#0E5B66] dark:hover:border-[#4EA3AD] cursor-pointer transition-colors"
          >
            {selectedIds.length > 0 ? `Apply to ${selectedIds.length} Selected` : 'Apply to All'}
          </button>
        </div>
      )}

      {/* Variant Slots List (hairline-divided workbench rows) */}
      {variants.length === 0 ? (
        <div className="p-5 rounded-sm border border-dashed border-[#B6C4C5] dark:border-[#334045] bg-[#E4DED3] dark:bg-[#151A1D] text-center space-y-2">
          <p className="text-xs font-semibold text-[#1E3340] dark:text-[#E2DED6]">No variants configured</p>
          <p className="text-[11px] text-[#465760] dark:text-[#9AA4A9]">
            Add a canister variant or import a CSV list to populate pack slots.
          </p>
          <button
            type="button"
            onClick={addVariant}
            className="px-3.5 py-2 rounded-sm text-xs font-semibold bg-[#0E5B66] hover:bg-[#176D78] border border-[#09434B] text-[#FAF8F4] cursor-pointer transition-colors"
          >
            Add First Variant
          </button>
        </div>
      ) : (
        <div className="border border-[#B6C4C5] dark:border-[#334045] rounded-sm divide-y divide-[#B6C4C5] dark:divide-[#334045] max-h-[380px] overflow-y-auto bg-[#F8F6F1] dark:bg-[#252E33]">
          {variants.map((variant, idx) => {
            const isInActivePack = idx < count;
            const isAssigned = variant.name.trim().length > 0;
            const isFocused = focusedVariantId === variant.id;
            return (
              <div
                key={variant.id}
                draggable
                onDragStart={() => setDragIndex(idx)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => {
                  if (dragIndex !== null) moveVariant(dragIndex, idx);
                  setDragIndex(null);
                }}
                className={`p-3 transition-colors space-y-2 ${
                  isFocused
                    ? 'bg-[#DCEAEA]/80 dark:bg-[#1A393F]/65'
                    : isInActivePack
                    ? isAssigned
                      ? 'bg-[#F8F6F1] dark:bg-[#252E33]'
                      : 'bg-[#EFE3D2]/60 dark:bg-[#24211D]'
                    : 'bg-[#EAE4D9] dark:bg-[#192024] opacity-85'
                }`}
              >
                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={selectedIds.includes(variant.id)}
                    onChange={() => toggleSelected(variant.id)}
                    aria-label={`Select canister ${idx + 1} for bulk edit`}
                    className="accent-[#0E5B66] dark:accent-[#4EA3AD] cursor-pointer"
                  />
                  <span
                    className="text-[#5D6E76] dark:text-[#9AA4A9] cursor-grab"
                    title="Drag to reorder"
                    aria-hidden="true"
                  >
                    <GripVertical className="w-4 h-4" />
                  </span>
                  <span className="text-[11px] font-mono font-semibold text-[#1E3340] dark:text-[#E2DED6] tabular-nums">
                    Can #{idx + 1}
                  </span>
                  {/* Non-color-alone status mark */}
                  <span
                    className={`ml-auto text-[11px] font-mono inline-flex items-center gap-1 ${
                      !isInActivePack
                        ? 'text-[#5D6E76] dark:text-[#9AA4A9]'
                        : isAssigned
                        ? 'text-[#235747] dark:text-[#6EB59E]'
                        : 'text-[#8F372B] dark:text-[#E5A79C] font-medium'
                    }`}
                  >
                    {isInActivePack && isAssigned && <CheckCircle2 className="w-3 h-3" aria-hidden="true" />}
                    {isInActivePack && !isAssigned && <AlertTriangle className="w-3 h-3" aria-hidden="true" />}
                    <span>
                      {!isInActivePack
                        ? 'Outside layout'
                        : isAssigned
                        ? 'Assigned'
                        : 'Unassigned'}
                    </span>
                  </span>
                  <div className="flex items-center gap-0.5">
                    <button
                      type="button"
                      onClick={() => moveVariant(idx, idx - 1)}
                      disabled={idx === 0}
                      className="p-1 text-[#5D6E76] dark:text-[#9AA4A9] hover:text-[#1E3340] dark:hover:text-[#E2DED6] disabled:opacity-30 cursor-pointer"
                      aria-label={`Move variant ${idx + 1} up`}
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveVariant(idx, idx + 1)}
                      disabled={idx === variants.length - 1}
                      className="p-1 text-[#5D6E76] dark:text-[#9AA4A9] hover:text-[#1E3340] dark:hover:text-[#E2DED6] disabled:opacity-30 cursor-pointer"
                      aria-label={`Move variant ${idx + 1} down`}
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => duplicateVariant(variant)}
                      className="p-1 text-[#5D6E76] dark:text-[#9AA4A9] hover:text-[#1E3340] dark:hover:text-[#E2DED6] cursor-pointer"
                      aria-label={`Duplicate variant ${idx + 1}`}
                      title="Duplicate variant"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteVariant(variant.id)}
                      className="p-1 text-[#5D6E76] dark:text-[#9AA4A9] hover:text-[#B94A3B] cursor-pointer"
                      aria-label={`Delete variant ${idx + 1}`}
                      title="Delete variant"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-12 gap-2 items-center">
                  <div className="col-span-6">
                    <label htmlFor={`var-name-${variant.id}`} className="sr-only">
                      Variant {idx + 1} name
                    </label>
                    <input
                      id={`var-name-${variant.id}`}
                      type="text"
                      value={variant.name}
                      onChange={(e) => updateVariant(variant.id, { name: e.target.value })}
                      placeholder="Enter variant name..."
                      className="w-full bg-[#F1EEE7] dark:bg-[#1E2529] border border-[#B6C4C5] dark:border-[#334045] text-[#1E3340] dark:text-[#E2DED6] text-xs rounded-sm px-2.5 py-1.5 focus:border-[#0E5B66] dark:focus:border-[#4EA3AD]"
                    />
                  </div>
                  <div className="col-span-3">
                    <label htmlFor={`var-vol-${variant.id}`} className="sr-only">
                      Variant {idx + 1} volume in liters
                    </label>
                    <input
                      id={`var-vol-${variant.id}`}
                      type="text"
                      inputMode="decimal"
                      aria-invalid={Boolean(volumeErrors[variant.id])}
                      value={volumeDrafts[variant.id] ?? String(variant.volumeLiters)}
                      onChange={(e) => handleVolumeChange(variant.id, e.target.value)}
                      className={`w-full bg-[#F1EEE7] dark:bg-[#1E2529] border text-[#1E3340] dark:text-[#E2DED6] text-xs font-mono tabular-nums rounded-sm px-2 py-1.5 focus:border-[#0B2545] ${
                        volumeErrors[variant.id]
                          ? 'border-[#B94A3B]'
                          : 'border-[#B6C4C5] dark:border-[#334045]'
                      }`}
                    />
                  </div>
                  <div className="col-span-3 flex items-center gap-1.5">
                    <label htmlFor={`var-color-${variant.id}`} className="sr-only">
                      Variant {idx + 1} color
                    </label>
                    <input
                      id={`var-color-${variant.id}`}
                      type="color"
                      value={variant.colorHex}
                      onChange={(e) => updateVariant(variant.id, { colorHex: e.target.value })}
                      className="h-7 w-8 bg-[#F1EEE7] dark:bg-[#1E2529] border border-[#B6C4C5] dark:border-[#334045] rounded-sm cursor-pointer shrink-0"
                    />
                    <button
                      type="button"
                      onClick={() => onJumpToArtwork(variant.id)}
                      className="flex-1 py-1 px-1.5 rounded-sm text-[10px] border border-[#B6C4C5] dark:border-[#334045] bg-[#F1EEE7] dark:bg-[#1E2529] text-[#1E3340] dark:text-[#E2DED6] hover:border-[#0E5B66] dark:hover:border-[#4EA3AD] flex items-center justify-center gap-1 cursor-pointer truncate transition-colors"
                      title={variant.artwork ? `Artwork: ${variant.artwork.fileName}` : 'Assign artwork in Artwork step'}
                    >
                      <ImageIcon className="w-3 h-3 shrink-0 text-[#0E5B66] dark:text-[#4EA3AD]" />
                      <span className="truncate">{variant.artwork ? 'Art ✓' : 'Artwork'}</span>
                    </button>
                  </div>
                </div>
                {volumeErrors[variant.id] && (
                  <p role="alert" className="text-[11px] text-[#8F372B] dark:text-[#E5A79C] font-medium">
                    {volumeErrors[variant.id]}
                  </p>
                )}

                {isInActivePack && !isAssigned && (
                  <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-dashed border-[#B6C4C5] dark:border-[#334045] text-[11px]">
                    <span className="text-[#8F372B] dark:text-[#E5A79C] font-medium inline-flex items-center gap-1">
                      <AlertTriangle className="w-3 h-3 shrink-0" aria-hidden="true" />
                      <span>Variant not assigned</span>
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => document.getElementById(`var-name-${variant.id}`)?.focus()}
                        className="text-[#0E5B66] dark:text-[#4EA3AD] hover:underline font-medium cursor-pointer bg-transparent border-0"
                      >
                        Complete variant
                      </button>
                      <span className="text-[#B6C4C5] dark:text-[#334045]" aria-hidden="true">·</span>
                      <button
                        type="button"
                        onClick={() => onJumpToArtwork(variant.id)}
                        className="text-[#1E3340] dark:text-[#E2DED6] hover:text-[#0E5B66] dark:hover:text-[#4EA3AD] hover:underline cursor-pointer bg-transparent border-0"
                      >
                        Assign artwork
                      </button>
                    </div>
                  </div>
                )}

                <div className="flex items-center justify-between text-[10px] text-[#5D6E76] dark:text-[#9AA4A9]">
                  <div className="flex items-center gap-1.5">
                    {COLOR_PRESETS.map((preset) => (
                      <button
                        key={preset.hex}
                        type="button"
                        onClick={() => updateVariant(variant.id, { colorHex: preset.hex })}
                        className="w-3.5 h-3.5 rounded-[2px] border border-[#1E3340]/30 dark:border-white/25 cursor-pointer"
                        style={{ backgroundColor: preset.hex }}
                        aria-label={`Set color to ${preset.label}`}
                        title={preset.label}
                      />
                    ))}
                  </div>
                  <span className="font-mono tabular-nums text-[#4E7083] dark:text-[#89ACBF]">
                    {variant.sku} · {formatNum(variant.volumeLiters, 2)} L
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
