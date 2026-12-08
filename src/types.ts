export type PackagingType = 'closed_box_2x2' | 'basket_handle' | 'sleeve_pack';

export type PackLayout = '1x2' | '1x3' | '2x2' | '2x3' | '3x3';

export type CurrencyCode = 'USD' | 'EUR' | 'GBP' | 'UAH';

export type ApprovalStatus = 'Pending' | 'Approved' | 'Rejected';

export type WorkflowStep =
  | 'project'
  | 'structure'
  | 'materials'
  | 'artwork'
  | 'variants'
  | 'preview'
  | 'export';

export interface ArtworkAsset {
  id: string;
  fileName: string;
  fileSizeBytes: number;
  mimeType: string;
  dataUrl: string;
  naturalWidth: number;
  naturalHeight: number;
  hasTransparency: boolean;
  scale: number; // 50 to 200 (%)
  rotation: number; // -180 to 180 (deg)
  offsetX: number; // -50 to 50 (%)
  offsetY: number; // -50 to 50 (%)
  cropX: number; // 0 to 100 (%)
  cropY: number; // 0 to 100 (%)
  cropWidth: number; // 20 to 100 (%)
  cropHeight: number; // 20 to 100 (%)
  showSafeZone: boolean;
  showBleed: boolean;
}

export interface CanVariant {
  id: string;
  name: string;
  colorHex: string;
  volumeLiters: number;
  sku: string;
  artwork: ArtworkAsset | null;
}

export interface ApprovalEntry {
  id: 'bom_manager' | 'finance_lead' | 'marketing_lead';
  role: string;
  personName: string;
  status: ApprovalStatus;
  date: string;
  comment: string;
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  actor: string;
  action: string;
  version: string;
}

export interface CostSettings {
  orderQuantity: number;
  currency: CurrencyCode;
  wastePercent: number;
  shippingCost: number;
  marginPercent: number;
}

export interface ExportOptions {
  includeCropMarks: boolean;
  includeBleed: boolean;
  includeRegistrationMarks: boolean;
}

export interface PackagingSpecs {
  projectId: string;
  projectName: string;
  configVersion: string;
  lastSavedAt: string | null;

  packagingType: PackagingType;
  packLayout: PackLayout;
  canDiameter: number; // in cm
  canHeight: number; // in cm
  cartonLength: number; // in cm (X-axis)
  cartonWidth: number; // in cm (Y-axis)
  cartonHeight: number; // in cm (Z-axis)

  // Advanced CAD tolerances & line settings
  glueFlapWidth: number; // in cm
  bleedMm: number; // in mm
  toleranceMm: number; // in mm
  showCutLines: boolean;
  showCreaseLines: boolean;
  perforationPitchMm: number; // in mm

  containerMaterial: 'aluminium' | 'glass' | 'pet';
  outerMaterial: 'sbb_kraft' | 'solid_sulfate' | 'recyclable_gd2' | 'pure_kraft';
  materialWeight: string; // e.g. "380 g/m²"
  materialThickness: string; // e.g. "0.58 mm"
  thicknessMm: number; // numeric mm value synced with materialThickness
  printingMethod: 'offset' | 'flexo' | 'digital';
  colorsCount: number; // 1-8
  coatingOption: 'matte' | 'gloss' | 'uv_selective' | 'soft_touch' | 'none';

  // Dynamic variants list (supports 1x2, 1x3, 2x2, 2x3, 3x3)
  variants: CanVariant[];

  // Shared outer carton artwork
  boxArtwork: ArtworkAsset | null;

  // Legacy 4 flavor fields kept synchronized for backwards compatibility
  flavor1: string;
  flavor2: string;
  flavor3: string;
  flavor4: string;

  // Additional structural components
  reinforcedBottom: boolean;
  fingerHoles: boolean;
  flavorDividers: boolean;
  moistureBarrier: boolean;
  tearPerforation: boolean;

  // Local Approval Draft entries & audit log
  approvals: ApprovalEntry[];
  auditLog: AuditLogEntry[];

  // Legacy approval booleans kept synchronized
  approvedOleh: boolean;
  approvedSerhiy: boolean;
  approvedMaryna: boolean;

  // Cost & export configuration
  costSettings: CostSettings;
  exportOptions: ExportOptions;

  // Engineering notes
  notes: string;
}

export interface SavedProjectSummary {
  projectId: string;
  projectName: string;
  packagingType: PackagingType;
  packLayout: PackLayout;
  lastSavedAt: string;
  specs: PackagingSpecs;
}

export const LAYOUT_CONFIG: Record<PackLayout, { cols: number; rows: number; count: number; label: string }> = {
  '1x2': { cols: 2, rows: 1, count: 2, label: '1×2 (2 Cans)' },
  '1x3': { cols: 3, rows: 1, count: 3, label: '1×3 (3 Cans)' },
  '2x2': { cols: 2, rows: 2, count: 4, label: '2×2 (4 Cans)' },
  '2x3': { cols: 3, rows: 2, count: 6, label: '2×3 (6 Cans)' },
  '3x3': { cols: 3, rows: 3, count: 9, label: '3×3 (9 Cans)' },
};

export const PACKAGING_TYPE_LABELS: Record<PackagingType, string> = {
  closed_box_2x2: 'Closed Show-Box Carton',
  basket_handle: 'Basket Carrier (Open Handle)',
  sleeve_pack: 'Tension Sleeve Wrap',
};

export const DEFAULT_VARIANTS: CanVariant[] = [
  { id: 'var-1', name: 'Cherry Berry Classic', colorHex: '#9E4756', volumeLiters: 0.5, sku: 'SKU-01', artwork: null },
  { id: 'var-2', name: 'Mad Lime-Mint', colorHex: '#3F7D6A', volumeLiters: 0.5, sku: 'SKU-02', artwork: null },
  { id: 'var-3', name: 'Forest Berries Zero', colorHex: '#4E4B7A', volumeLiters: 0.5, sku: 'SKU-03', artwork: null },
  { id: 'var-4', name: 'Caribbean Spicy Orange', colorHex: '#B97A3D', volumeLiters: 0.5, sku: 'SKU-04', artwork: null },
];

export const DEFAULT_APPROVALS: ApprovalEntry[] = [
  { id: 'bom_manager', role: 'BOM Manager', personName: '', status: 'Pending', date: '', comment: '' },
  { id: 'finance_lead', role: 'Finance Lead', personName: '', status: 'Pending', date: '', comment: '' },
  { id: 'marketing_lead', role: 'Marketing Lead', personName: '', status: 'Pending', date: '', comment: '' },
];

export const INITIAL_SPECS: PackagingSpecs = {
  projectId: 'PC-2026-04A',
  projectName: 'Summer Assortment · 4-Unit Pack',
  configVersion: 'v1.0',
  lastSavedAt: null,

  packagingType: 'closed_box_2x2',
  packLayout: '2x2',
  canDiameter: 6.63,
  canHeight: 16.8,
  cartonLength: 13.46,
  cartonWidth: 13.46,
  cartonHeight: 17.0,

  glueFlapWidth: 1.6,
  bleedMm: 3,
  toleranceMm: 2,
  showCutLines: true,
  showCreaseLines: true,
  perforationPitchMm: 4,

  containerMaterial: 'aluminium',
  outerMaterial: 'pure_kraft',
  materialWeight: '380 g/m²',
  materialThickness: '0.58 mm',
  thicknessMm: 0.58,
  printingMethod: 'offset',
  colorsCount: 5,
  coatingOption: 'matte',

  variants: DEFAULT_VARIANTS,
  boxArtwork: null,

  flavor1: 'Cherry Berry Classic',
  flavor2: 'Mad Lime-Mint',
  flavor3: 'Forest Berries Zero',
  flavor4: 'Caribbean Spicy Orange',

  reinforcedBottom: true,
  fingerHoles: true,
  flavorDividers: true,
  moistureBarrier: false,
  tearPerforation: true,

  approvals: DEFAULT_APPROVALS,
  auditLog: [
    {
      id: 'log-init',
      timestamp: new Date().toISOString(),
      actor: 'System',
      action: 'Initialized baseline 2×2 beverage carrier specification',
      version: 'v1.0',
    },
  ],

  approvedOleh: false,
  approvedSerhiy: false,
  approvedMaryna: false,

  costSettings: {
    orderQuantity: 1000,
    currency: 'USD',
    wastePercent: 5,
    shippingCost: 140,
    marginPercent: 15,
  },

  exportOptions: {
    includeCropMarks: true,
    includeBleed: true,
    includeRegistrationMarks: true,
  },

  notes: 'Experimental promo assortment for summer distribution. Matte board lamination with high-stiffness carrier structure.',
};

/**
 * Ensures default or unit-tagged project titles always reflect the active pack layout count.
 */
export function formatProjectTitleForLayout(projectName: string, packLayout: PackLayout): string {
  const { count } = LAYOUT_CONFIG[packLayout] || LAYOUT_CONFIG['2x2'];
  const trimmed = (projectName || '').trim();
  if (!trimmed || /^summer assortment(\s*·?\s*\d+-unit pack|\s*4-pack)?$/i.test(trimmed)) {
    return `Summer Assortment · ${count}-Unit Pack`;
  }
  return trimmed
    .replace(/\b\d+-Unit Pack\b/gi, `${count}-Unit Pack`)
    .replace(/\b4-Pack\b/gi, `${count}-Unit Pack`);
}

/**
 * Sync legacy flavor1..4 and approvedOleh/Serhiy/Maryna from variants/approvals arrays.
 */
export function syncLegacyFields(specs: PackagingSpecs): PackagingSpecs {
  const v = specs.variants || [];
  const a = specs.approvals || DEFAULT_APPROVALS;
  const bom = a.find((x) => x.id === 'bom_manager');
  const fin = a.find((x) => x.id === 'finance_lead');
  const mkt = a.find((x) => x.id === 'marketing_lead');

  return {
    ...specs,
    projectName: formatProjectTitleForLayout(specs.projectName, specs.packLayout),
    flavor1: v[0]?.name ?? '',
    flavor2: v[1]?.name ?? '',
    flavor3: v[2]?.name ?? '',
    flavor4: v[3]?.name ?? '',
    approvedOleh: bom?.status === 'Approved',
    approvedSerhiy: fin?.status === 'Approved',
    approvedMaryna: mkt?.status === 'Approved',
  };
}

export function getLocalApprovalSummaryLabel(entry: ApprovalEntry): string {
  const hasAllDetails = Boolean(
    entry.personName?.trim() &&
    entry.date?.trim() &&
    entry.comment?.trim()
  );
  if (entry.status === 'Approved') {
    return hasAllDetails ? 'RECORDED LOCALLY' : 'RECORDED LOCALLY · DETAILS INCOMPLETE';
  }
  if (entry.status === 'Rejected') {
    return hasAllDetails ? 'REJECTED LOCALLY' : 'REJECTED LOCALLY · DETAILS INCOMPLETE';
  }
  return 'Pending information';
}

