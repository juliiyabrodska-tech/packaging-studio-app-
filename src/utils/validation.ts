import { ArtworkAsset, LAYOUT_CONFIG, PackagingSpecs } from '../types';

export interface ManufacturingWarning {
  id: string;
  severity: 'error' | 'warning';
  category: 'fit' | 'flap' | 'thickness' | 'fold' | 'artwork' | 'dimensions';
  title: string;
  message: string;
}

/**
 * Cleanly round floating-point numbers for display and screen readers.
 * Eliminates artifacts like 6.630000114440918.
 */
export function roundNum(value: number, decimals = 2): number {
  if (!Number.isFinite(value)) return 0;
  const factor = Math.pow(10, decimals);
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

export function formatNum(value: number, decimals = 2): string {
  return roundNum(value, decimals).toFixed(decimals);
}

export function computeAutoDimensions(specs: Pick<PackagingSpecs, 'packLayout' | 'canDiameter' | 'canHeight' | 'toleranceMm' | 'thicknessMm'>) {
  const { cols, rows } = LAYOUT_CONFIG[specs.packLayout] || LAYOUT_CONFIG['2x2'];
  const toleranceCm = (specs.toleranceMm ?? 2) / 10;
  const wallAllowanceCm = ((specs.thicknessMm ?? 0.58) * 2) / 10;

  return {
    cartonLength: roundNum(cols * specs.canDiameter + toleranceCm + wallAllowanceCm, 2),
    cartonWidth: roundNum(rows * specs.canDiameter + toleranceCm + wallAllowanceCm, 2),
    cartonHeight: roundNum(specs.canHeight + toleranceCm, 2),
  };
}

export function computeArtworkDpi(asset: ArtworkAsset, targetWidthCm: number, targetHeightCm: number): number {
  if (!asset || targetWidthCm <= 0 || targetHeightCm <= 0) return 0;
  const targetWidthIn = (targetWidthCm * (asset.cropWidth / 100)) / 2.54;
  const targetHeightIn = (targetHeightCm * (asset.cropHeight / 100)) / 2.54;
  const effectiveScale = asset.scale / 100;
  const dpiX = asset.naturalWidth / (targetWidthIn * effectiveScale);
  const dpiY = asset.naturalHeight / (targetHeightIn * effectiveScale);
  return Math.round(Math.min(dpiX, dpiY));
}

export function isArtworkExceedingSafeZone(asset: ArtworkAsset): boolean {
  const maxOffset = 15;
  return (
    Math.abs(asset.offsetX) > maxOffset ||
    Math.abs(asset.offsetY) > maxOffset ||
    asset.scale > 135
  );
}

export function validatePackagingSpecs(specs: PackagingSpecs): ManufacturingWarning[] {
  const warnings: ManufacturingWarning[] = [];
  const { cols, rows, count } = LAYOUT_CONFIG[specs.packLayout] || LAYOUT_CONFIG['2x2'];

  const minLengthRequired = roundNum(cols * specs.canDiameter, 2);
  const minWidthRequired = roundNum(rows * specs.canDiameter, 2);
  const minHeightRequired = roundNum(specs.canHeight, 2);

  // 1. Physical inconsistency checks
  if (
    specs.canDiameter <= 0 ||
    specs.canHeight <= 0 ||
    specs.cartonLength <= 0 ||
    specs.cartonWidth <= 0 ||
    specs.cartonHeight <= 0
  ) {
    warnings.push({
      id: 'invalid-positive-dims',
      severity: 'error',
      category: 'dimensions',
      title: 'Physically inconsistent dimensions',
      message: 'All canister and carton dimensions must be positive values greater than 0 cm.',
    });
  }

  // 2. Can does not fit checks
  if (specs.cartonLength < minLengthRequired) {
    warnings.push({
      id: 'can-fit-length',
      severity: 'error',
      category: 'fit',
      title: 'Canisters do not fit along length (L)',
      message: `${cols} canisters × ${formatNum(specs.canDiameter)} cm requires at least ${formatNum(minLengthRequired)} cm, but carton length is ${formatNum(specs.cartonLength)} cm.`,
    });
  }

  if (specs.cartonWidth < minWidthRequired) {
    warnings.push({
      id: 'can-fit-width',
      severity: 'error',
      category: 'fit',
      title: 'Canisters do not fit along width (W)',
      message: `${rows} canisters × ${formatNum(specs.canDiameter)} cm requires at least ${formatNum(minWidthRequired)} cm, but carton width is ${formatNum(specs.cartonWidth)} cm.`,
    });
  }

  if (specs.cartonHeight < minHeightRequired) {
    warnings.push({
      id: 'can-fit-height',
      severity: 'error',
      category: 'fit',
      title: 'Canister height exceeds carton height (H)',
      message: `Canister height (${formatNum(specs.canHeight)} cm) exceeds carton height (${formatNum(specs.cartonHeight)} cm).`,
    });
  }

  // Excessive slack warning
  if (specs.cartonLength > minLengthRequired + 2.5 || specs.cartonWidth > minWidthRequired + 2.5) {
    warnings.push({
      id: 'excessive-clearance',
      severity: 'warning',
      category: 'dimensions',
      title: 'Excessive internal clearance',
      message: 'Carton interior has more than 2.5 cm of slack. Consider adding dividers or tightening dimensions to prevent canister rattle.',
    });
  }

  // 3. Glue flap & closure flap checks
  if (specs.glueFlapWidth < 1.0) {
    warnings.push({
      id: 'glue-flap-narrow',
      severity: 'error',
      category: 'flap',
      title: 'Glue flap is too narrow',
      message: `Glue flap width (${formatNum(specs.glueFlapWidth)} cm) is below the 1.0 cm minimum required for reliable adhesive bonding.`,
    });
  } else if (specs.glueFlapWidth > specs.cartonLength * 0.65) {
    warnings.push({
      id: 'glue-flap-wide',
      severity: 'warning',
      category: 'flap',
      title: 'Glue flap overlaps adjacent panel',
      message: `Glue flap (${formatNum(specs.glueFlapWidth)} cm) exceeds 65% of panel length and may interfere with folding.`,
    });
  }

  if (specs.packagingType === 'closed_box_2x2') {
    const closureFlapDepth = Math.min(specs.cartonLength, specs.cartonWidth) * 0.72;
    if (closureFlapDepth < 2.2) {
      warnings.push({
        id: 'tuck-flap-narrow',
        severity: 'warning',
        category: 'flap',
        title: 'Closure tuck flap too narrow',
        message: 'Top and bottom closure flaps are shallower than 2.2 cm and may pop open under 4-pack weight.',
      });
    }
  }

  // 4. Cardboard thickness conflicts
  if (specs.thicknessMm > 0.75 && specs.packagingType === 'sleeve_pack') {
    warnings.push({
      id: 'thickness-sleeve-conflict',
      severity: 'warning',
      category: 'thickness',
      title: 'Board thickness conflict for sleeve wrap',
      message: `Board caliper (${formatNum(specs.thicknessMm)} mm) is too rigid for a tight tension sleeve wrap; cracking along tight fold radii is likely.`,
    });
  }

  if (specs.thicknessMm > 0.65 && specs.toleranceMm < 2.0) {
    warnings.push({
      id: 'thickness-tolerance-conflict',
      severity: 'warning',
      category: 'thickness',
      title: 'Insufficient tolerance for thick board',
      message: `With ${formatNum(specs.thicknessMm)} mm board caliper, production tolerance should be at least 2.0 mm to avoid binding during folding.`,
    });
  }

  if (specs.thicknessMm < 0.35 && count >= 6) {
    warnings.push({
      id: 'thickness-heavy-pack',
      severity: 'warning',
      category: 'thickness',
      title: 'Board caliper too thin for multi-pack load',
      message: `${specs.packLayout} carries ${count} canisters. Increase board caliper above 0.45 mm or enable double-reinforced base.`,
    });
  }

  // 5. Folding structure checks
  if (specs.cartonWidth < 4.5 || specs.cartonLength < 4.5) {
    warnings.push({
      id: 'fold-minimum-panel',
      severity: 'error',
      category: 'fold',
      title: 'Structure may not fold correctly',
      message: 'Panels narrower than 4.5 cm cannot be reliably folded on standard automated cartoners.',
    });
  }

  if (specs.bleedMm < 2 && specs.printingMethod !== 'digital') {
    warnings.push({
      id: 'bleed-too-small',
      severity: 'warning',
      category: 'fold',
      title: 'Bleed margin below offset/flexo standard',
      message: `Current bleed is ${formatNum(specs.bleedMm, 1)} mm. Recommend at least 3.0 mm bleed for die-cutting registration tolerance.`,
    });
  }

  // 6. Artwork safe zone & DPI checks
  if (specs.boxArtwork) {
    if (isArtworkExceedingSafeZone(specs.boxArtwork)) {
      warnings.push({
        id: 'box-artwork-safezone',
        severity: 'warning',
        category: 'artwork',
        title: 'Carton artwork exceeds safe area',
        message: `"${specs.boxArtwork.fileName}" extends close to trim/crease lines. Center offsets or reduce scale below 135% to keep critical elements inside the safe zone.`,
      });
    }
    const dpi = computeArtworkDpi(specs.boxArtwork, specs.cartonLength, specs.cartonHeight);
    if (dpi > 0 && dpi < 150) {
      warnings.push({
        id: 'box-artwork-dpi',
        severity: 'warning',
        category: 'artwork',
        title: 'Low carton artwork resolution',
        message: `Effective print resolution for "${specs.boxArtwork.fileName}" is ~${dpi} DPI (recommended 300 DPI for crisp packaging print).`,
      });
    }
  }

  specs.variants.slice(0, count).forEach((variant, idx) => {
    if (variant.artwork) {
      if (isArtworkExceedingSafeZone(variant.artwork)) {
        warnings.push({
          id: `variant-art-safe-${variant.id}`,
          severity: 'warning',
          category: 'artwork',
          title: `Can #${idx + 1} artwork near trim boundary`,
          message: `Artwork on Can #${idx + 1} (${variant.name || 'Variant not assigned'}) may clip outside the safe zone.`,
        });
      }
      const dpi = computeArtworkDpi(variant.artwork, specs.canDiameter * Math.PI, specs.canHeight);
      if (dpi > 0 && dpi < 150) {
        warnings.push({
          id: `variant-art-dpi-${variant.id}`,
          severity: 'warning',
          category: 'artwork',
          title: `Low artwork resolution on Can ${idx + 1}`,
          message: `Effective resolution is ~${dpi} DPI; 300 DPI is recommended for aluminum sleeve or label print.`,
        });
      }
    }
  });

  return warnings;
}

export interface NumericFieldRule {
  min: number;
  max: number;
  allowZero?: boolean;
  integerOnly?: boolean;
  label: string;
  unit: string;
}

export const NUMERIC_FIELD_RULES: Record<string, NumericFieldRule> = {
  canDiameter: { min: 3, max: 15, allowZero: false, label: 'Can Diameter', unit: 'cm' },
  canHeight: { min: 6, max: 30, allowZero: false, label: 'Can Height', unit: 'cm' },
  glueFlapWidth: { min: 0.5, max: 6, allowZero: false, label: 'Glue Flap', unit: 'cm' },
  cartonLength: { min: 3, max: 100, allowZero: false, label: 'Carton Length', unit: 'cm' },
  cartonWidth: { min: 3, max: 100, allowZero: false, label: 'Carton Width', unit: 'cm' },
  cartonHeight: { min: 6, max: 50, allowZero: false, label: 'Carton Height', unit: 'cm' },
  bleedMm: { min: 0, max: 15, allowZero: true, label: 'Bleed', unit: 'mm' },
  toleranceMm: { min: 0, max: 12, allowZero: true, label: 'Tolerance', unit: 'mm' },
  perforationPitchMm: { min: 1, max: 12, allowZero: false, label: 'Perf Pitch', unit: 'mm' },
  thicknessMm: { min: 0.25, max: 1.5, allowZero: false, label: 'Board Caliper', unit: 'mm' },
  orderQuantity: { min: 100, max: 1000000, allowZero: false, integerOnly: true, label: 'Order Quantity', unit: 'units' },
  wastePercent: { min: 0, max: 25, allowZero: true, label: 'Make-Ready Waste', unit: '%' },
  shippingCost: { min: 0, max: 100000, allowZero: true, label: 'Shipping Cost', unit: 'USD' },
  marginPercent: { min: 0, max: 60, allowZero: true, label: 'Target Margin', unit: '%' },
  volumeLiters: { min: 0.1, max: 2.0, allowZero: false, label: 'Variant Volume', unit: 'L' },
};

export function validateNumericInput(fieldName: string, rawValue: string | number): string | null {
  const rule = NUMERIC_FIELD_RULES[fieldName];
  if (!rule) return null;

  if (typeof rawValue === 'string') {
    const trimmed = rawValue.trim();
    if (!trimmed) {
      return `${rule.label} is required.`;
    }
    if (!/^-?\d+(\.\d+)?$/.test(trimmed)) {
      return `${rule.label} must be a valid number.`;
    }
  }

  const num = typeof rawValue === 'number' ? rawValue : parseFloat(rawValue as string);
  if (isNaN(num)) {
    return `${rule.label} must be a valid number.`;
  }

  if (num < 0) {
    return `${rule.label} cannot be negative.`;
  }

  if (!rule.allowZero && num === 0) {
    return `${rule.label} must be greater than 0 ${rule.unit}.`;
  }

  if (rule.integerOnly && !Number.isInteger(num)) {
    return `${rule.label} must be a whole number.`;
  }

  if (num < rule.min) {
    return `${rule.label} must be at least ${rule.min} ${rule.unit}.`;
  }

  if (num > rule.max) {
    return `${rule.label} cannot exceed ${rule.max} ${rule.unit}.`;
  }

  return null;
}
