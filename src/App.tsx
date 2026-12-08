import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  FileCode,
  FileDown,
  FileImage,
  FileJson,
  FilePlus2,
  FolderOpen,
  Layers,
  Lock,
  Moon,
  Redo2,
  RotateCcw,
  Save,
  ShieldCheck,
  Sliders,
  Sun,
  Table,
  Trash2,
  Undo2,
  Unlock,
  Upload,
  X,
} from 'lucide-react';
import {
  ApprovalEntry,
  ApprovalStatus,
  AuditLogEntry,
  CanVariant,
  CurrencyCode,
  DEFAULT_APPROVALS,
  DEFAULT_VARIANTS,
  INITIAL_SPECS,
  LAYOUT_CONFIG,
  PackLayout,
  PACKAGING_TYPE_LABELS,
  PackagingSpecs,
  PackagingType,
  SavedProjectSummary,
  WorkflowStep,
  formatProjectTitleForLayout,
  getLocalApprovalSummaryLabel,
  syncLegacyFields,
} from './types';
import { PackagingDielineSVG } from './components/PackagingDielineSVG';
import { CansAssortmentPreview } from './components/CansAssortmentPreview';
import { ArtworkManager } from './components/ArtworkManager';
import { VariantsManager } from './components/VariantsManager';
import { FooterBusinessPanel } from './components/FooterBusinessPanel';
import { generateSpecsPDFChecklist, exportSpecsToCSV } from './utils/pdfGenerator';
import {
  exportDielineDXF,
  exportDielineSVG,
  exportPreviewImage,
  exportProjectJSON,
  exportProjectZip,
} from './utils/exporters';
import {
  CURRENCY_RATES,
  FX_RATES_AS_OF,
  buildPresetComparison,
  calculateCostBreakdown,
  formatCurrency,
} from './utils/costCalculator';
import {
  computeAutoDimensions,
  formatNum,
  roundNum,
  validatePackagingSpecs,
} from './utils/validation';

const STORAGE_ACTIVE_KEY = 'my_packaging_better_specs';
const STORAGE_RECENT_KEY = 'packcraft_recent_projects';

type PresetKey = 'premium_gloss' | 'kraft_eco' | 'sleeve_promo';

const WORKFLOW_STEPS: {
  id: WorkflowStep;
  num: string;
  label: string;
  shortLabel: string;
  editorialTitle: string;
}[] = [
  { id: 'project', num: '01', label: 'Project', shortLabel: 'Project', editorialTitle: '01. Project & Files' },
  { id: 'structure', num: '02', label: 'Structure', shortLabel: 'Structure', editorialTitle: '02. Structure & Dieline' },
  { id: 'materials', num: '03', label: 'Materials', shortLabel: 'Materials', editorialTitle: '03. Board & Cost Model' },
  { id: 'artwork', num: '04', label: 'Artwork', shortLabel: 'Artwork', editorialTitle: '04. Print & Artwork' },
  { id: 'variants', num: '05', label: 'Variants', shortLabel: 'Variants', editorialTitle: '05. Multipack Variants' },
  { id: 'preview', num: '06', label: 'Preview', shortLabel: 'Preview', editorialTitle: '06. Assembly Inspection' },
  { id: 'export', num: '07', label: 'Export', shortLabel: 'Export', editorialTitle: '07. Sign-Off & Export' },
];

const MATERIAL_SWATCHES: {
  id: PackagingSpecs['outerMaterial'];
  name: string;
  spec: string;
  swatchHex: string;
  borderHex: string;
  isKraft?: boolean;
}[] = [
  {
    id: 'pure_kraft',
    name: 'Unbleached Kraft',
    spec: '380 g/m² · 0.58 mm',
    swatchHex: '#C99B6B',
    borderHex: '#9E7142',
    isKraft: true,
  },
  {
    id: 'solid_sulfate',
    name: 'Solid Sulfate (SBB)',
    spec: '400 g/m² · 0.62 mm',
    swatchHex: '#FAF8F4',
    borderHex: '#C9C3B8',
  },
  {
    id: 'sbb_kraft',
    name: 'Bleached SUB',
    spec: '360 g/m² · 0.55 mm',
    swatchHex: '#ECE7DC',
    borderHex: '#BEB8AC',
  },
  {
    id: 'recyclable_gd2',
    name: 'Recycled GD2',
    spec: '320 g/m² · 0.45 mm',
    swatchHex: '#CFCAC0',
    borderHex: '#9E998F',
  },
];

const FLAVOR_MIGRATION_MAP: Record<string, string> = {
  'Вишня-Кола Класик': 'Cherry Berry Classic',
  'Вишня-Шипучка Класик': 'Cherry Berry Classic',
  "Шалений Лайм-М'ята": 'Mad Lime-Mint',
  'Шалений Лайм-М’ята': 'Mad Lime-Mint',
  'Лісові Ягоди Зеро': 'Forest Berries Zero',
  'Карибський Пряний Апельсин': 'Caribbean Spicy Orange',
  'Дика Малина Без Цукру': 'Wild Raspberry Sugar Free',
  'Яблучний Сайдкруш': 'Apple Sidecrush',
  'Апельсинова Шипучка': 'Orange Fizz',
  'Класичний Квасний Ель': 'Classic Kvass Ale',
  'Кава-Кола Бустер': 'Coffee-Fizz Booster',
  'Кавовий Бум Бустер': 'Coffee-Fizz Booster',
  'Кавуновий Бум': 'Watermelon Boom',
  'Ананасовий Сплеск': 'Pineapple Splash',
  'Імбирна Кола Крісп': 'Ginger Fizz Crisp',
  'Імбирний Крісп': 'Ginger Fizz Crisp',
  'Cherry-Cola Classic': 'Cherry Berry Classic',
  'Cherry-Fizz Classic': 'Cherry Berry Classic',
  'Coffee-Cola Booster': 'Coffee-Fizz Booster',
  'Ginger Cola Crisp': 'Ginger Fizz Crisp',
};

const NOTES_MIGRATION_MAP: Record<string, string> = {
  'Преміальний набір з софт-тач покриттям і тисненням під літній фестиваль.':
    'Premium set with soft-touch coating and embossing for the summer festival.',
  'Преміальний набір з софт-тач покриттям і тисненням під літній фестиваль':
    'Premium set with soft-touch coating and embossing for the summer festival.',
  'Екологічна серія без покриття пластиком на суровому крафті.':
    'Eco series without plastic coating, on raw unbleached Kraft board.',
  'Екологічна серія без покриття пластиком на суровому крафті':
    'Eco series without plastic coating, on raw unbleached Kraft board.',
  'Легка промо-упаковка стяжка (бандаж) для першого знайомства в супермаркетах.':
    'Lightweight promo sleeve wrap for store introductions.',
  'Легка промо-упаковка стяжка (бандаж) для першого знайомства в супермаркетах':
    'Lightweight promo sleeve wrap for store introductions.',
};

/**
 * Carton dimensions in centimetres. A zero or negative value mirrors the dieline
 * and produces a negative blank width, so the entry is clamped to a printable range
 * instead of being written to the specs as typed.
 */
const MIN_DIMENSION_CM = 1;
const MAX_DIMENSION_CM = 200;

function clampDimension(value: number, fallback = MIN_DIMENSION_CM): number {
  if (!Number.isFinite(value)) return fallback;
  return roundNum(Math.min(MAX_DIMENSION_CM, Math.max(MIN_DIMENSION_CM, value)), 2);
}

function migrateLoadedSpecs(raw: Partial<PackagingSpecs>): PackagingSpecs {
  const merged: PackagingSpecs = {
    ...INITIAL_SPECS,
    ...raw,
    costSettings: {
      ...INITIAL_SPECS.costSettings,
      ...(raw.costSettings || {}),
    },
    exportOptions: {
      ...INITIAL_SPECS.exportOptions,
      ...(raw.exportOptions || {}),
    },
  };

  const cleanFlavor = (val: string | undefined, fallback: string) => {
    const trimmed = (val ?? fallback).trim();
    return FLAVOR_MIGRATION_MAP[trimmed] || trimmed;
  };

  const LEGACY_COLOR_MAP: Record<string, string> = {
    '#B84A4A': '#9E4756',
    '#3D8C6E': '#3F7D6A',
    '#6B5CA5': '#4E4B7A',
    '#C28A45': '#B97A3D',
    '#DC2626': '#9E4756',
    '#EF4444': '#9E4756',
    '#10B981': '#3F7D6A',
    '#8B5CF6': '#4E4B7A',
    '#F59E0B': '#B97A3D',
  };

  let variants: CanVariant[] = Array.isArray(raw.variants) && raw.variants.length > 0
    ? raw.variants.map((v, idx) => {
        const upperHex = (v.colorHex || '').toUpperCase();
        const normalizedHex =
          LEGACY_COLOR_MAP[upperHex] ||
          v.colorHex ||
          DEFAULT_VARIANTS[idx]?.colorHex ||
          '#3C6E78';
        const fallback = DEFAULT_VARIANTS[idx] ?? DEFAULT_VARIANTS[0];
        // Projects saved by earlier versions carry no volume or SKU. Spreading an
        // incomplete variant left those undefined, which the assignment panel then
        // rendered as "0.00 L" while the header still totalled the default volume.
        return {
          ...v,
          id: v.id || `var-${idx + 1}`,
          colorHex: normalizedHex,
          name: cleanFlavor(v.name, DEFAULT_VARIANTS[idx]?.name ?? ''),
          volumeLiters:
            typeof v.volumeLiters === 'number' && Number.isFinite(v.volumeLiters) && v.volumeLiters > 0
              ? v.volumeLiters
              : fallback.volumeLiters,
          sku: (v.sku || '').trim() || `SKU-${String(idx + 1).padStart(2, '0')}`,
          artwork: v.artwork ?? null,
        };
      })
    : DEFAULT_VARIANTS.map((v, idx) => {
        const legacyKey = (`flavor${idx + 1}` as keyof PackagingSpecs);
        const legacyVal = raw[legacyKey] as string | undefined;
        return {
          ...v,
          name: cleanFlavor(legacyVal, v.name),
        };
      });

  const approvals: ApprovalEntry[] =
    Array.isArray(raw.approvals) && raw.approvals.length === 3
      ? raw.approvals
      : DEFAULT_APPROVALS.map((entry) => {
          let isLegApproved = false;
          if (entry.id === 'bom_manager') isLegApproved = Boolean(raw.approvedOleh);
          if (entry.id === 'finance_lead') isLegApproved = Boolean(raw.approvedSerhiy);
          if (entry.id === 'marketing_lead') isLegApproved = Boolean(raw.approvedMaryna);
          return {
            ...entry,
            status: isLegApproved ? 'Approved' : 'Pending',
          };
        });

  const parsedNotes = (merged.notes || '').trim();
  const cleanNotes =
    NOTES_MIGRATION_MAP[parsedNotes] ||
    parsedNotes.replace(/Coca-Cola/gi, 'Beverage').replace(/Coke/gi, 'Sparkling');

  const thicknessNum =
    typeof raw.thicknessMm === 'number' && Number.isFinite(raw.thicknessMm)
      ? raw.thicknessMm
      : parseFloat((merged.materialThickness || '0.58').replace(/[^\d.]/g, '')) || 0.58;

  return syncLegacyFields({
    ...merged,
    canDiameter: roundNum(merged.canDiameter, 2),
    canHeight: roundNum(merged.canHeight, 2),
    cartonLength: clampDimension(merged.cartonLength, INITIAL_SPECS.cartonLength),
    cartonWidth: clampDimension(merged.cartonWidth, INITIAL_SPECS.cartonWidth),
    cartonHeight: clampDimension(merged.cartonHeight, INITIAL_SPECS.cartonHeight),
    thicknessMm: roundNum(thicknessNum, 2),
    variants,
    approvals,
    auditLog: Array.isArray(raw.auditLog) && raw.auditLog.length > 0 ? raw.auditLog : INITIAL_SPECS.auditLog,
    notes: cleanNotes,
  });
}

function getPresetConfig(preset: PresetKey): {
  label: string;
  patch: Partial<PackagingSpecs>;
  variantNames: string[];
  variantColors: string[];
} {
  if (preset === 'premium_gloss') {
    return {
      label: 'Premium Gloss',
      variantNames: [
        'Cherry Berry Classic',
        'Mad Lime-Mint',
        'Forest Berries Zero',
        'Caribbean Spicy Orange',
      ],
      variantColors: ['#9E4756', '#3F7D6A', '#4E4B7A', '#B97A3D'],
      patch: {
        packagingType: 'closed_box_2x2',
        outerMaterial: 'solid_sulfate',
        materialWeight: '400 g/m²',
        materialThickness: '0.62 mm',
        thicknessMm: 0.62,
        printingMethod: 'offset',
        colorsCount: 6,
        coatingOption: 'soft_touch',
        reinforcedBottom: true,
        fingerHoles: true,
        flavorDividers: true,
        notes: 'Premium set with soft-touch coating and embossing for retail multipack distribution.',
      },
    };
  }
  if (preset === 'kraft_eco') {
    return {
      label: 'Kraft Eco',
      variantNames: [
        'Wild Raspberry Sugar Free',
        'Apple Sidecrush',
        'Orange Fizz',
        'Classic Kvass Ale',
      ],
      variantColors: ['#964E5C', '#5A7247', '#B97A3D', '#6E5A4F'],
      patch: {
        packagingType: 'basket_handle',
        outerMaterial: 'pure_kraft',
        materialWeight: '380 g/m²',
        materialThickness: '0.58 mm',
        thicknessMm: 0.58,
        printingMethod: 'flexo',
        colorsCount: 2,
        coatingOption: 'none',
        reinforcedBottom: true,
        fingerHoles: true,
        flavorDividers: false,
        notes: 'Eco series without plastic coating, on raw unbleached Kraft board.',
      },
    };
  }
  return {
    label: 'Sleeve Promo',
    variantNames: [
      'Coffee-Fizz Booster',
      'Watermelon Boom',
      'Pineapple Splash',
      'Ginger Fizz Crisp',
    ],
    variantColors: ['#6E5A4F', '#9E4756', '#B9873D', '#3F7D6A'],
    patch: {
      packagingType: 'sleeve_pack',
      outerMaterial: 'recyclable_gd2',
      materialWeight: '350 g/m²',
      materialThickness: '0.45 mm',
      thicknessMm: 0.45,
      printingMethod: 'digital',
      colorsCount: 4,
      coatingOption: 'matte',
      reinforcedBottom: false,
      fingerHoles: true,
      flavorDividers: false,
      notes: 'Lightweight promo sleeve wrap for store introductions.',
    },
  };
}

// Public contact channel used when no inquiry address is configured locally.
// Keeps a personal mailbox out of the published bundle.
const CONTACT_PROFILE_URL = 'https://www.linkedin.com/in/juliiyabrodska';

// localStorage throws when the browser blocks site data (private mode, blocked
// cookies, full quota). Some of these reads run inside useState initializers,
// where an unguarded throw would stop the whole app from rendering; fall back
// to in-memory state instead.
const safeStorage = {
  get(key: string): string | null {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  set(key: string, value: string): void {
    try {
      localStorage.setItem(key, value);
    } catch (e) {
      console.warn(`Could not persist "${key}" (storage unavailable or full).`, e);
    }
  },
  remove(key: string): void {
    try {
      localStorage.removeItem(key);
    } catch {
      // nothing to clean up when storage is unavailable
    }
  },
};

export default function App() {
  const [specs, setSpecs] = useState<PackagingSpecs>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_ACTIVE_KEY);
      if (saved) {
        return migrateLoadedSpecs(JSON.parse(saved));
      }
    } catch {
      // ignore corrupted storage
    }
    return INITIAL_SPECS;
  });

  const [recentProjects, setRecentProjects] = useState<SavedProjectSummary[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_RECENT_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // ignore
    }
    return [];
  });

  const [activeStep, setActiveStep] = useState<WorkflowStep>('project');
  const [activeViewport, setActiveViewport] = useState<'die_line' | '3d_prev'>('die_line');
  const [isOverrideEnabled, setIsOverrideEnabled] = useState(false);
  const [saveStatus, setSaveStatus] = useState<'saved' | 'saving'>('saved');
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    try {
      return localStorage.getItem('packcraft_theme') === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    try {
      localStorage.setItem('packcraft_theme', theme);
    } catch {
      // ignore storage errors
    }
  }, [theme]);

  const [undoStack, setUndoStack] = useState<PackagingSpecs[]>([]);
  const [redoStack, setRedoStack] = useState<PackagingSpecs[]>([]);

  const [pendingPreset, setPendingPreset] = useState<PresetKey | null>(null);
  const [presetUndoSnapshot, setPresetUndoSnapshot] = useState<{
    specs: PackagingSpecs;
    label: string;
  } | null>(null);

  const [showSaveAsModal, setShowSaveAsModal] = useState(false);
  const [saveAsName, setSaveAsName] = useState('');
  const [showResetModal, setShowResetModal] = useState(false);
  const [statusToast, setStatusToast] = useState<{ type: 'info' | 'error'; text: string } | null>(null);
  const [isZipExporting, setIsZipExporting] = useState(false);
  const [mobileOpenStep, setMobileOpenStep] = useState<WorkflowStep>('project');
  const [focusedVariantId, setFocusedVariantId] = useState<string | null>(null);
  const [selectedArtworkTargetId, setSelectedArtworkTargetId] = useState<string>('box');

  const jsonImportRef = useRef<HTMLInputElement>(null);

  const [bmcUsername, setBmcUsername] = useState(
    () => safeStorage.get('packcraft_bmc_user') || 'https://send.monobank.ua/jar/9ZkTL7u4xR'
  );
  const [contactEmail, setContactEmail] = useState(
    () => safeStorage.get('packcraft_contact_email') || ''
  );
  const [socialLink, setSocialLink] = useState(
    () => safeStorage.get('packcraft_social_link') || CONTACT_PROFILE_URL
  );

  const showToast = (text: string, type: 'info' | 'error' = 'info') => {
    setStatusToast({ text, type });
  };

  useEffect(() => {
    if (!statusToast) return;
    const t = setTimeout(() => setStatusToast(null), 4000);
    return () => clearTimeout(t);
  }, [statusToast]);

  const persistRecentProjects = (list: SavedProjectSummary[]) => {
    setRecentProjects(list);
    try {
      localStorage.setItem(STORAGE_RECENT_KEY, JSON.stringify(list));
    } catch {
      // ignore storage quota errors
    }
  };

  const applySpecsUpdate = (
    updater: (prev: PackagingSpecs) => PackagingSpecs,
    options?: { skipHistory?: boolean; forceOverrideOff?: boolean }
  ) => {
    setSpecs((prev) => {
      if (!options?.skipHistory) {
        setUndoStack((hist) => [...hist.slice(-24), prev]);
        setRedoStack([]);
      }
      let next = updater(prev);

      const useAutoDims = options?.forceOverrideOff ? true : !isOverrideEnabled;
      if (useAutoDims) {
        const auto = computeAutoDimensions(next);
        next = {
          ...next,
          cartonLength: auto.cartonLength,
          cartonWidth: auto.cartonWidth,
          cartonHeight: auto.cartonHeight,
        };
      }
      return syncLegacyFields(next);
    });
  };

  useEffect(() => {
    setSaveStatus('saving');
    const timer = setTimeout(() => {
      const nowIso = new Date().toISOString();
      const withTimestamp: PackagingSpecs = { ...specs, lastSavedAt: nowIso };
      try {
        localStorage.setItem(STORAGE_ACTIVE_KEY, JSON.stringify(withTimestamp));
      } catch {
        // ignore quota errors
      }
      setSpecs((cur) => (cur.lastSavedAt === specs.lastSavedAt ? { ...cur, lastSavedAt: nowIso } : cur));
      setSaveStatus('saved');
    }, 500);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    specs.projectId,
    specs.projectName,
    specs.configVersion,
    specs.packagingType,
    specs.packLayout,
    specs.canDiameter,
    specs.canHeight,
    specs.cartonLength,
    specs.cartonWidth,
    specs.cartonHeight,
    specs.glueFlapWidth,
    specs.bleedMm,
    specs.toleranceMm,
    specs.showCutLines,
    specs.showCreaseLines,
    specs.perforationPitchMm,
    specs.outerMaterial,
    specs.materialWeight,
    specs.materialThickness,
    specs.thicknessMm,
    specs.printingMethod,
    specs.colorsCount,
    specs.coatingOption,
    specs.variants,
    specs.boxArtwork,
    specs.reinforcedBottom,
    specs.fingerHoles,
    specs.flavorDividers,
    specs.moistureBarrier,
    specs.tearPerforation,
    specs.approvals,
    specs.auditLog,
    specs.costSettings,
    specs.exportOptions,
    specs.notes,
  ]);

  const warnings = useMemo(() => validatePackagingSpecs(specs), [specs]);
  const errorWarnings = useMemo(() => warnings.filter((w) => w.severity === 'error'), [warnings]);
  const cost = useMemo(() => calculateCostBreakdown(specs), [specs]);
  const presetComparison = useMemo(() => buildPresetComparison(specs), [specs]);

  const requiredCount = LAYOUT_CONFIG[specs.packLayout]?.count ?? 4;
  const activeVariantsSlice = specs.variants.slice(0, requiredCount);
  const assignedVariantsCount = activeVariantsSlice.filter((v) => v.name.trim().length > 0).length;
  const missingVariantsCount = Math.max(0, requiredCount - assignedVariantsCount);
  const allVariantsAssigned = missingVariantsCount === 0;
  const isGeometryValid = errorWarnings.length === 0;
  const recordedApprovalsCount = specs.approvals.filter((a) => a.status === 'Approved').length;
  const allApprovalsRecorded = recordedApprovalsCount === 3;
  const hasIncompleteReviewerDetails = specs.approvals.some(
    (a) => !a.personName?.trim() || !a.date?.trim() || !a.comment?.trim()
  );
  const localApprovalSummaryLabelText =
    recordedApprovalsCount === 3
      ? hasIncompleteReviewerDetails
        ? '3/3 local records saved · reviewer details incomplete'
        : '3/3 local records saved'
      : `${recordedApprovalsCount}/3 recorded locally`;
  const isProductionReady = isGeometryValid && allVariantsAssigned && allApprovalsRecorded;
  const missingApprovals = specs.approvals.filter((a) => a.status !== 'Approved');
  const displayProjectName = formatProjectTitleForLayout(specs.projectName, specs.packLayout);

  const handleUndo = () => {
    if (undoStack.length === 0) return;
    const previous = undoStack[undoStack.length - 1];
    setRedoStack((r) => [specs, ...r.slice(0, 24)]);
    setUndoStack((u) => u.slice(0, -1));
    setSpecs(previous);
    showToast('Reverted last change.');
  };

  const handleRedo = () => {
    if (redoStack.length === 0) return;
    const next = redoStack[0];
    setUndoStack((u) => [...u.slice(-24), specs]);
    setRedoStack((r) => r.slice(1));
    setSpecs(next);
    showToast('Restored undone change.');
  };

  const handleConfirmPreset = () => {
    if (!pendingPreset) return;
    const cfg = getPresetConfig(pendingPreset);
    setPresetUndoSnapshot({ specs, label: cfg.label });
    setIsOverrideEnabled(false);

    applySpecsUpdate(
      (prev) => {
        const updatedVariants = prev.variants.map((v, idx) => ({
          ...v,
          name: cfg.variantNames[idx] ?? v.name,
          colorHex: cfg.variantColors[idx] ?? v.colorHex,
        }));
        const nextLog: AuditLogEntry = {
          id: `log-${Date.now()}`,
          timestamp: new Date().toISOString(),
          actor: 'User',
          action: `Applied "${cfg.label}" preset`,
          version: prev.configVersion,
        };
        return {
          ...prev,
          ...cfg.patch,
          variants: updatedVariants,
          auditLog: [nextLog, ...prev.auditLog.slice(0, 29)],
        };
      },
      { forceOverrideOff: true }
    );

    setPendingPreset(null);
  };

  const handleUndoPreset = () => {
    if (!presetUndoSnapshot) return;
    setSpecs(presetUndoSnapshot.specs);
    setPresetUndoSnapshot(null);
    showToast('Preset reverted to previous project configuration.');
  };

  const saveCurrentToRecent = (targetSpecs: PackagingSpecs) => {
    const nowIso = new Date().toISOString();
    const updatedSpec = { ...targetSpecs, lastSavedAt: nowIso };
    const summary: SavedProjectSummary = {
      projectId: updatedSpec.projectId,
      projectName: updatedSpec.projectName,
      packagingType: updatedSpec.packagingType,
      packLayout: updatedSpec.packLayout,
      lastSavedAt: nowIso,
      specs: updatedSpec,
    };
    const filtered = recentProjects.filter((p) => p.projectId !== summary.projectId);
    persistRecentProjects([summary, ...filtered].slice(0, 12));
    setSpecs(updatedSpec);
  };

  const handleNewProject = () => {
    const idSuffix = Math.floor(100 + Math.random() * 900);
    const fresh: PackagingSpecs = {
      ...INITIAL_SPECS,
      projectId: `PC-2026-${idSuffix}`,
      projectName: 'Untitled Beverage Multipack',
      configVersion: 'v1.0',
      lastSavedAt: new Date().toISOString(),
      auditLog: [
        {
          id: `log-${Date.now()}`,
          timestamp: new Date().toISOString(),
          actor: 'User',
          action: 'Created new packaging project',
          version: 'v1.0',
        },
      ],
    };
    setUndoStack((u) => [...u.slice(-24), specs]);
    setRedoStack([]);
    setIsOverrideEnabled(false);
    setSpecs(fresh);
    showToast('Started new project.');
  };

  const handleDuplicateProject = () => {
    const copyId = `${specs.projectId}-COPY`;
    const copySpec: PackagingSpecs = {
      ...specs,
      projectId: copyId,
      projectName: `${specs.projectName} (Copy)`,
      lastSavedAt: new Date().toISOString(),
      auditLog: [
        {
          id: `log-${Date.now()}`,
          timestamp: new Date().toISOString(),
          actor: 'User',
          action: `Duplicated from ${specs.projectId}`,
          version: specs.configVersion,
        },
        ...specs.auditLog.slice(0, 29),
      ],
    };
    saveCurrentToRecent(copySpec);
    showToast(`Duplicated as "${copySpec.projectName}".`);
  };

  const handleSaveAsConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = saveAsName.trim();
    if (!trimmed) return;
    const newId = `PC-${Date.now().toString().slice(-6)}`;
    const updated: PackagingSpecs = {
      ...specs,
      projectId: newId,
      projectName: trimmed,
      lastSavedAt: new Date().toISOString(),
      auditLog: [
        {
          id: `log-${Date.now()}`,
          timestamp: new Date().toISOString(),
          actor: 'User',
          action: `Saved project as "${trimmed}"`,
          version: specs.configVersion,
        },
        ...specs.auditLog.slice(0, 29),
      ],
    };
    saveCurrentToRecent(updated);
    setShowSaveAsModal(false);
    setSaveAsName('');
    showToast(`Saved project "${trimmed}".`);
  };

  const handleImportJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (!parsed || typeof parsed !== 'object' || !parsed.packagingType) {
          showToast('Invalid project JSON structure.', 'error');
          return;
        }
        const migrated = migrateLoadedSpecs(parsed);
        setUndoStack((u) => [...u.slice(-24), specs]);
        setRedoStack([]);
        setSpecs(migrated);
        showToast(`Imported "${migrated.projectName}".`);
      } catch {
        showToast('Failed to parse JSON project file.', 'error');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleResetConfirm = () => {
    safeStorage.remove(STORAGE_ACTIVE_KEY);
    setUndoStack((u) => [...u.slice(-24), specs]);
    setRedoStack([]);
    setIsOverrideEnabled(false);
    setSpecs(INITIAL_SPECS);
    setShowResetModal(false);
    showToast('Reset specifications to 0.5L baseline factory configuration.');
  };

  const handleMaterialChange = (material: PackagingSpecs['outerMaterial']) => {
    let weight = '350 g/m²';
    let thickness = '0.52 mm';
    let thicknessMm = 0.52;

    if (material === 'solid_sulfate') {
      weight = '400 g/m²';
      thickness = '0.62 mm';
      thicknessMm = 0.62;
    } else if (material === 'pure_kraft') {
      weight = '380 g/m²';
      thickness = '0.58 mm';
      thicknessMm = 0.58;
    } else if (material === 'sbb_kraft') {
      weight = '360 g/m²';
      thickness = '0.55 mm';
      thicknessMm = 0.55;
    } else {
      weight = '320 g/m²';
      thickness = '0.45 mm';
      thicknessMm = 0.45;
    }

    applySpecsUpdate((prev) => ({
      ...prev,
      outerMaterial: material,
      materialWeight: weight,
      materialThickness: thickness,
      thicknessMm,
    }));
  };

  const handleLayoutChange = (layout: PackLayout) => {
    const required = LAYOUT_CONFIG[layout].count;
    const MUTED_SLOT_COLORS = [
      '#9E4756',
      '#3F7D6A',
      '#4E4B7A',
      '#B97A3D',
      '#3C6E78',
      '#6E5A4F',
      '#5A7247',
      '#4B647D',
      '#7D5B6B',
    ];
    applySpecsUpdate((prev) => {
      const nextVariants = [...prev.variants];
      while (nextVariants.length < required) {
        const idx = nextVariants.length + 1;
        nextVariants.push({
          id: `var-${Date.now()}-${idx}`,
          name: '',
          colorHex: MUTED_SLOT_COLORS[(idx - 1) % MUTED_SLOT_COLORS.length],
          volumeLiters: 0.5,
          sku: `SKU-${String(idx).padStart(2, '0')}`,
          artwork: null,
        });
      }
      return {
        ...prev,
        packLayout: layout,
        projectName: formatProjectTitleForLayout(prev.projectName, layout),
        variants: nextVariants,
      };
    });
  };

  const updateApprovalEntry = (
    id: ApprovalEntry['id'],
    patch: Partial<ApprovalEntry>
  ) => {
    applySpecsUpdate((prev) => {
      const nextApprovals = prev.approvals.map((item) => {
        if (item.id !== id) return item;
        const nextStatus = patch.status ?? item.status;
        const autoDate =
          patch.status && patch.status !== 'Pending' && !item.date && !patch.date
            ? new Date().toISOString().slice(0, 10)
            : patch.date ?? item.date;
        return { ...item, ...patch, status: nextStatus, date: autoDate };
      });

      const target = nextApprovals.find((x) => x.id === id);
      const nextLog: AuditLogEntry | null = patch.status
        ? {
            id: `log-${Date.now()}`,
            timestamp: new Date().toISOString(),
            actor: target?.personName?.trim() || target?.role || 'Reviewer',
            action: `Set ${target?.role} status to ${patch.status}`,
            version: prev.configVersion,
          }
        : null;

      return {
        ...prev,
        approvals: nextApprovals,
        auditLog: nextLog ? [nextLog, ...prev.auditLog.slice(0, 29)] : prev.auditLog,
      };
    });
  };

  const bumpConfigVersion = () => {
    const match = specs.configVersion.match(/^v(\d+)\.(\d+)$/i);
    const nextVer = match ? `v${match[1]}.${parseInt(match[2], 10) + 1}` : 'v1.1';
    applySpecsUpdate((prev) => ({
      ...prev,
      configVersion: nextVer,
      auditLog: [
        {
          id: `log-${Date.now()}`,
          timestamp: new Date().toISOString(),
          actor: 'User',
          action: `Incremented revision to ${nextVer}`,
          version: nextVer,
        },
        ...prev.auditLog.slice(0, 29),
      ],
    }));
    showToast(`Updated revision to ${nextVer}.`);
  };

  const handleExportPDF = () => {
    try {
      const result = generateSpecsPDFChecklist(specs);
      if (result.isDraft) {
        showToast('Draft PDF downloaded successfully.');
      } else {
        showToast('Production PDF downloaded successfully.');
      }
    } catch (err) {
      showToast('PDF export failed. Please try again.', 'error');
      try {
        if (localStorage.getItem('packcraft_dev_mode') === 'true') {
          console.error('PDF export error:', err);
        }
      } catch {}
    }
  };

  const handleExportSVG = () => {
    try {
      exportDielineSVG(specs);
      showToast('Exported 2D CAD SVG dieline.');
    } catch {
      showToast('Failed to export SVG dieline.', 'error');
    }
  };

  const handleExportDXF = () => {
    try {
      exportDielineDXF(specs);
      showToast('Exported CAD DXF dieline (metric mm).');
    } catch {
      showToast('Failed to export DXF dieline.', 'error');
    }
  };

  const handleExportCSV = () => {
    try {
      exportSpecsToCSV(specs);
      showToast('Exported BOM specification CSV.');
    } catch {
      showToast('Failed to export BOM CSV.', 'error');
    }
  };

  const handleExportPreviewImage = async (format: 'png' | 'jpeg') => {
    try {
      await exportPreviewImage(specs, format);
      showToast(`Exported ${format === 'jpeg' ? 'JPG' : 'PNG'} assembly preview.`);
    } catch {
      showToast(`Failed to export ${format === 'jpeg' ? 'JPG' : 'PNG'} preview image.`, 'error');
    }
  };

  const handleExportJSON = () => {
    try {
      exportProjectJSON(specs);
      showToast('Exported project JSON snapshot.');
    } catch {
      showToast('Failed to export project JSON.', 'error');
    }
  };

  const handleZipBundle = async () => {
    setIsZipExporting(true);
    try {
      await exportProjectZip(specs);
      showToast('Exported complete CAD & specification bundle (.zip).');
    } catch {
      showToast('Failed to generate ZIP archive.', 'error');
    } finally {
      setIsZipExporting(false);
    }
  };

  const isPremiumGlossActive =
    specs.packagingType === 'closed_box_2x2' && specs.outerMaterial === 'solid_sulfate';
  const isKraftEcoActive =
    specs.packagingType === 'basket_handle' && specs.outerMaterial === 'pure_kraft';
  const isSleeveActive =
    specs.packagingType === 'sleeve_pack' && specs.outerMaterial === 'recyclable_gd2';

  const currentStepIndex = WORKFLOW_STEPS.findIndex((s) => s.id === activeStep);
  const currentStepMeta = WORKFLOW_STEPS[currentStepIndex] ?? WORKFLOW_STEPS[0];

  const goToStep = (step: WorkflowStep) => {
    setActiveStep(step);
    setMobileOpenStep(step);
    if (step === 'preview') {
      setActiveViewport('3d_prev');
    }
  };

  const handleStepKeyDown = (e: React.KeyboardEvent, idx: number) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowRight') {
      e.preventDefault();
      const next = WORKFLOW_STEPS[(idx + 1) % WORKFLOW_STEPS.length];
      goToStep(next.id);
    } else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
      e.preventDefault();
      const prev = WORKFLOW_STEPS[(idx - 1 + WORKFLOW_STEPS.length) % WORKFLOW_STEPS.length];
      goToStep(prev.id);
    }
  };

  const lastSavedFormatted = specs.lastSavedAt
    ? new Date(specs.lastSavedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
    : 'Not yet saved';

  const stepDoneMap: Record<WorkflowStep, boolean> = {
    project: Boolean(displayProjectName.trim() && specs.projectId.trim()),
    structure: isGeometryValid,
    materials: Boolean(specs.outerMaterial && specs.materialWeight),
    artwork: Boolean(specs.boxArtwork || specs.variants.some((v) => v.artwork)),
    variants: allVariantsAssigned,
    preview: true,
    export: isProductionReady,
  };

  const renderStepContent = (stepId: WorkflowStep) => {
    if (stepId === 'project') {
      return (
        <div className="space-y-4">
          <div className="flex items-start justify-between gap-2">
            <p className="text-xs text-[#5D6E76] dark:text-[#9AA4A9] leading-relaxed">
              Manage project identity, local snapshots, JSON import/export, and print directives.
            </p>
            <button
              type="button"
              onClick={bumpConfigVersion}
              className="px-2.5 py-1 rounded-sm border border-[#B6C4C5] dark:border-[#334045] bg-[#F8F6F1] dark:bg-[#252E33] hover:border-[#0E5B66] dark:hover:border-[#4EA3AD] text-xs font-mono text-[#1E3340] dark:text-[#E2DED6] shrink-0 cursor-pointer transition-colors"
              title="Increment configuration version"
            >
              Rev {specs.configVersion} +
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="input-project-name" className="block text-xs font-medium text-[#5D6E76] dark:text-[#9AA4A9] mb-1">
                Project Name
              </label>
              <input
                id="input-project-name"
                type="text"
                value={specs.projectName}
                onChange={(e) => applySpecsUpdate((p) => ({ ...p, projectName: e.target.value }))}
                className="w-full bg-[#F8F6F1] dark:bg-[#252E33] border border-[#B6C4C5] dark:border-[#334045] text-sm text-[#1E3340] dark:text-[#E2DED6] rounded-sm px-3 py-2 focus:border-[#0E5B66] dark:focus:border-[#4EA3AD]"
              />
            </div>

            <div>
              <label htmlFor="input-project-id" className="block text-xs font-medium text-[#5D6E76] dark:text-[#9AA4A9] mb-1">
                Project ID
              </label>
              <input
                id="input-project-id"
                type="text"
                value={specs.projectId}
                onChange={(e) => applySpecsUpdate((p) => ({ ...p, projectId: e.target.value }))}
                className="w-full bg-[#F8F6F1] dark:bg-[#252E33] border border-[#B6C4C5] dark:border-[#334045] text-sm font-mono text-[#1E3340] dark:text-[#E2DED6] rounded-sm px-3 py-2 focus:border-[#0E5B66] dark:focus:border-[#4EA3AD]"
              />
            </div>
          </div>

          {/* Primary & Secondary Project Actions */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-1">
            <button
              type="button"
              onClick={() => {
                saveCurrentToRecent(specs);
                showToast(`Saved "${specs.projectName}" to local recent projects.`);
              }}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-sm bg-[#0E5B66] hover:bg-[#176D78] border border-[#09434B] text-xs font-semibold text-[#FAF8F4] cursor-pointer transition-colors"
            >
              <Save className="w-3.5 h-3.5" />
              <span>Save</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setSaveAsName(`${specs.projectName} v2`);
                setShowSaveAsModal(true);
              }}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-sm bg-[#F8F6F1] dark:bg-[#252E33] hover:border-[#0E5B66] dark:hover:border-[#4EA3AD] border border-[#B6C4C5] dark:border-[#334045] text-xs font-medium text-[#1E3340] dark:text-[#E2DED6] cursor-pointer transition-colors"
            >
              <FilePlus2 className="w-3.5 h-3.5 text-[#0E5B66] dark:text-[#4EA3AD]" />
              <span>Save As</span>
            </button>

            <button
              type="button"
              onClick={handleDuplicateProject}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-sm bg-[#F8F6F1] dark:bg-[#252E33] hover:border-[#0E5B66] dark:hover:border-[#4EA3AD] border border-[#B6C4C5] dark:border-[#334045] text-xs font-medium text-[#1E3340] dark:text-[#E2DED6] cursor-pointer transition-colors"
            >
              <Copy className="w-3.5 h-3.5 text-[#0E5B66] dark:text-[#4EA3AD]" />
              <span>Duplicate</span>
            </button>

            <button
              type="button"
              onClick={handleNewProject}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-sm bg-[#F8F6F1] dark:bg-[#252E33] hover:border-[#0E5B66] dark:hover:border-[#4EA3AD] border border-[#B6C4C5] dark:border-[#334045] text-xs font-medium text-[#1E3340] dark:text-[#E2DED6] cursor-pointer transition-colors"
            >
              <FilePlus2 className="w-3.5 h-3.5 text-[#5D6E76] dark:text-[#9AA4A9]" />
              <span>New Project</span>
            </button>

            <button
              type="button"
              onClick={() => jsonImportRef.current?.click()}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-sm bg-[#F8F6F1] dark:bg-[#252E33] hover:border-[#0E5B66] dark:hover:border-[#4EA3AD] border border-[#B6C4C5] dark:border-[#334045] text-xs font-medium text-[#1E3340] dark:text-[#E2DED6] cursor-pointer transition-colors"
            >
              <Upload className="w-3.5 h-3.5 text-[#0E5B66] dark:text-[#4EA3AD]" />
              <span>Import JSON</span>
            </button>
            <input
              ref={jsonImportRef}
              type="file"
              accept=".json,application/json"
              onChange={handleImportJson}
              className="hidden"
            />

            <button
              type="button"
              onClick={handleExportJSON}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-sm bg-[#F8F6F1] dark:bg-[#252E33] hover:border-[#0E5B66] dark:hover:border-[#4EA3AD] border border-[#B6C4C5] dark:border-[#334045] text-xs font-medium text-[#1E3340] dark:text-[#E2DED6] cursor-pointer transition-colors"
            >
              <FileJson className="w-3.5 h-3.5 text-[#0E5B66] dark:text-[#4EA3AD]" />
              <span>Export JSON</span>
            </button>
          </div>

          {/* Engineering Notes */}
          <div>
            <label htmlFor="textarea-notes" className="block text-xs font-medium text-[#5D6E76] dark:text-[#9AA4A9] mb-1">
              Engineering & Print Directives
            </label>
            <textarea
              id="textarea-notes"
              value={specs.notes}
              onChange={(e) => applySpecsUpdate((p) => ({ ...p, notes: e.target.value }))}
              placeholder="Write structural or print notes..."
              rows={3}
              className="w-full bg-[#F8F6F1] dark:bg-[#252E33] border border-[#B6C4C5] dark:border-[#334045] text-xs text-[#1E3340] dark:text-[#E2DED6] rounded-sm px-3 py-2 focus:border-[#0E5B66] dark:focus:border-[#4EA3AD] resize-y leading-relaxed"
            />
          </div>

          {/* Recent Projects */}
          <div className="border-t border-[#B6C4C5] dark:border-[#334045] pt-3 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#1E3340] dark:text-[#E2DED6] flex items-center gap-1.5">
                <FolderOpen className="w-3.5 h-3.5 text-[#0E5B66] dark:text-[#4EA3AD]" />
                <span>Saved Snapshots ({recentProjects.length})</span>
              </span>
              <button
                type="button"
                onClick={() => setShowResetModal(true)}
                className="inline-flex items-center gap-1 text-xs text-[#8F372B] dark:text-[#E5A79C] hover:underline bg-transparent border-0 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Reset Defaults</span>
              </button>
            </div>

            {recentProjects.length === 0 ? (
              <p className="text-xs text-[#465760] dark:text-[#9AA4A9] bg-[#E4DED3] dark:bg-[#151A1D] border border-[#B6C4C5] dark:border-[#334045] rounded-sm px-3 py-2.5">
                No saved snapshots yet. Use Save or Save As to keep versions in your browser list.
              </p>
            ) : (
              <div className="border border-[#B6C4C5] dark:border-[#334045] rounded-sm divide-y divide-[#B6C4C5] dark:divide-[#334045] max-h-44 overflow-y-auto bg-[#F8F6F1] dark:bg-[#252E33]">
                {recentProjects.map((proj) => (
                  <div
                    key={proj.projectId}
                    className="flex items-center justify-between gap-2 px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-medium text-[#1E3340] dark:text-[#E2DED6] truncate">
                        {proj.projectName}
                      </div>
                      <div className="font-mono text-[11px] text-[#4E7083] dark:text-[#89ACBF] truncate">
                        {proj.projectId} · {proj.packLayout} ·{' '}
                        {new Date(proj.lastSavedAt).toLocaleDateString()}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setUndoStack((u) => [...u.slice(-24), specs]);
                          setSpecs(migrateLoadedSpecs(proj.specs));
                          showToast(`Loaded "${proj.projectName}".`);
                        }}
                        className="px-2.5 py-1 rounded-sm bg-[#0E5B66] hover:bg-[#176D78] text-[#FAF8F4] text-[11px] font-medium cursor-pointer transition-colors"
                      >
                        Load
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          persistRecentProjects(recentProjects.filter((x) => x.projectId !== proj.projectId))
                        }
                        aria-label={`Remove ${proj.projectName}`}
                        className="p-1 text-[#5D6E76] dark:text-[#9AA4A9] hover:text-[#B94A3B] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      );
    }

    if (stepId === 'structure') {
      return (
        <div className="space-y-4">
          <p className="text-xs text-[#5D6E76] dark:text-[#9AA4A9] leading-relaxed">
            Configure carton profile, canister grid layout, envelope dimensions, bleed, and tolerances.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="select-pkg-type" className="block text-xs font-medium text-[#5D6E76] dark:text-[#9AA4A9] mb-1">
                Packaging Structure Profile
              </label>
              <select
                id="select-pkg-type"
                value={specs.packagingType}
                onChange={(e) =>
                  applySpecsUpdate((p) => ({ ...p, packagingType: e.target.value as PackagingType }))
                }
                className="w-full bg-[#F8F6F1] dark:bg-[#252E33] border border-[#B6C4C5] dark:border-[#334045] text-xs text-[#1E3340] dark:text-[#E2DED6] rounded-sm px-2.5 py-2 focus:border-[#0E5B66] dark:focus:border-[#4EA3AD]"
              >
                <option value="closed_box_2x2">Closed Show-Box Carton</option>
                <option value="basket_handle">Basket Carrier (Open Handle)</option>
                <option value="sleeve_pack">Tension Sleeve Wrap</option>
              </select>
            </div>

            <div>
              <label htmlFor="select-pack-layout" className="block text-xs font-medium text-[#5D6E76] dark:text-[#9AA4A9] mb-1">
                Canister Grid Layout
              </label>
              <select
                id="select-pack-layout"
                value={specs.packLayout}
                onChange={(e) => handleLayoutChange(e.target.value as PackLayout)}
                className="w-full bg-[#F8F6F1] dark:bg-[#252E33] border border-[#B6C4C5] dark:border-[#334045] text-xs font-mono text-[#1E3340] dark:text-[#E2DED6] rounded-sm px-2.5 py-2 focus:border-[#0E5B66] dark:focus:border-[#4EA3AD]"
              >
                {Object.entries(LAYOUT_CONFIG).map(([key, cfg]) => (
                  <option key={key} value={key}>
                    {cfg.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Dimension mode toggle */}
          <div className="flex items-center justify-between bg-[#E4DED3] dark:bg-[#151A1D] border border-[#B6C4C5] dark:border-[#334045] rounded-sm px-3 py-2.5">
            <div>
              <div className="text-xs font-medium text-[#1E3340] dark:text-[#E2DED6]">
                Manual Carton Dimension Override
              </div>
              <div className="text-[11px] text-[#465760] dark:text-[#9AA4A9]">
                {isOverrideEnabled
                  ? 'Manual editing enabled (L, W, H unlocked)'
                  : 'Auto-calculated from canister diameter, grid, and tolerance'}
              </div>
            </div>
            <label className="relative inline-flex items-center cursor-pointer shrink-0">
              <input
                id="toggle-override"
                type="checkbox"
                checked={isOverrideEnabled}
                onChange={(e) => {
                  const nextManual = e.target.checked;
                  setIsOverrideEnabled(nextManual);
                  if (!nextManual) {
                    applySpecsUpdate((p) => p, { skipHistory: true, forceOverrideOff: true });
                  }
                }}
                className="sr-only peer"
              />
              <span className="w-9 h-5 bg-[#B6C4C5] dark:bg-[#334045] rounded-full peer peer-checked:bg-[#0E5B66] after:content-[''] after:absolute after:top-0.5 after:left-0.5 after:bg-[#FAF8F4] after:rounded-full after:h-4 after:w-4 after:transition-transform peer-checked:after:translate-x-4" />
            </label>
          </div>

          {/* Canister & Carton Dimensions */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 pt-2 border-t border-[#B6C4C5] dark:border-[#334045]">
            <div>
              <label htmlFor="input-can-diameter" className="block text-[11px] text-[#5D6E76] dark:text-[#9AA4A9] mb-1">
                Can Diameter (cm)
              </label>
              <input
                id="input-can-diameter"
                type="number"
                step="0.01"
                min="3"
                max="15"
                value={specs.canDiameter}
                onChange={(e) =>
                  applySpecsUpdate((p) => ({
                    ...p,
                    canDiameter: roundNum(parseFloat(e.target.value) || 6.63, 2),
                  }))
                }
                className="w-full bg-[#F8F6F1] dark:bg-[#252E33] border border-[#B6C4C5] dark:border-[#334045] text-xs font-mono tabular-nums text-[#1E3340] dark:text-[#E2DED6] rounded-sm px-2.5 py-1.5"
              />
            </div>

            <div>
              <label htmlFor="input-can-height" className="block text-[11px] text-[#5D6E76] dark:text-[#9AA4A9] mb-1">
                Can Height (cm)
              </label>
              <input
                id="input-can-height"
                type="number"
                step="0.1"
                min="6"
                max="30"
                value={specs.canHeight}
                onChange={(e) =>
                  applySpecsUpdate((p) => ({
                    ...p,
                    canHeight: roundNum(parseFloat(e.target.value) || 16.8, 2),
                  }))
                }
                className="w-full bg-[#F8F6F1] dark:bg-[#252E33] border border-[#B6C4C5] dark:border-[#334045] text-xs font-mono tabular-nums text-[#1E3340] dark:text-[#E2DED6] rounded-sm px-2.5 py-1.5"
              />
            </div>

            <div>
              <label htmlFor="input-glue-flap" className="block text-[11px] text-[#5D6E76] dark:text-[#9AA4A9] mb-1">
                Glue Flap (cm)
              </label>
              <input
                id="input-glue-flap"
                type="number"
                step="0.1"
                min="0.5"
                max="6"
                value={specs.glueFlapWidth}
                onChange={(e) =>
                  applySpecsUpdate((p) => ({
                    ...p,
                    glueFlapWidth: roundNum(parseFloat(e.target.value) || 1.6, 2),
                  }))
                }
                className="w-full bg-[#F8F6F1] dark:bg-[#252E33] border border-[#B6C4C5] dark:border-[#334045] text-xs font-mono tabular-nums text-[#1E3340] dark:text-[#E2DED6] rounded-sm px-2.5 py-1.5"
              />
            </div>

            <div>
              <label htmlFor="input-carton-length" className="block text-[11px] text-[#5D6E76] dark:text-[#9AA4A9] mb-1">
                Carton L (cm)
              </label>
              <input
                id="input-carton-length"
                type="number"
                step="0.1"
                min="1"
                max="200"
                disabled={!isOverrideEnabled}
                value={roundNum(specs.cartonLength, 2)}
                onChange={(e) =>
                  applySpecsUpdate((p) => ({
                    ...p,
                    // A negative or zero dimension produces a mirrored dieline and a
                    // negative blank width, so clamp rather than trust the raw input.
                    cartonLength: clampDimension(parseFloat(e.target.value)),
                  }))
                }
                className={`w-full border text-xs font-mono tabular-nums rounded-sm px-2.5 py-1.5 ${
                  isOverrideEnabled
                    ? 'bg-[#F8F6F1] dark:bg-[#252E33] border-[#B6C4C5] dark:border-[#334045] text-[#1E3340] dark:text-[#E2DED6]'
                    : 'bg-[#E4DED3] dark:bg-[#151A1D] border-[#B6C4C5] dark:border-[#334045] text-[#465760] dark:text-[#9AA4A9] cursor-not-allowed'
                }`}
              />
            </div>

            <div>
              <label htmlFor="input-carton-width" className="block text-[11px] text-[#5D6E76] dark:text-[#9AA4A9] mb-1">
                Carton W (cm)
              </label>
              <input
                id="input-carton-width"
                type="number"
                step="0.1"
                min="1"
                max="200"
                disabled={!isOverrideEnabled}
                value={roundNum(specs.cartonWidth, 2)}
                onChange={(e) =>
                  applySpecsUpdate((p) => ({
                    ...p,
                    // A negative or zero dimension produces a mirrored dieline and a
                    // negative blank width, so clamp rather than trust the raw input.
                    cartonWidth: clampDimension(parseFloat(e.target.value)),
                  }))
                }
                className={`w-full border text-xs font-mono tabular-nums rounded-sm px-2.5 py-1.5 ${
                  isOverrideEnabled
                    ? 'bg-[#F8F6F1] dark:bg-[#252E33] border-[#B6C4C5] dark:border-[#334045] text-[#1E3340] dark:text-[#E2DED6]'
                    : 'bg-[#E4DED3] dark:bg-[#151A1D] border-[#B6C4C5] dark:border-[#334045] text-[#465760] dark:text-[#9AA4A9] cursor-not-allowed'
                }`}
              />
            </div>

            <div>
              <label htmlFor="input-carton-height" className="block text-[11px] text-[#5D6E76] dark:text-[#9AA4A9] mb-1">
                Carton H (cm)
              </label>
              <input
                id="input-carton-height"
                type="number"
                step="0.1"
                min="1"
                max="200"
                disabled={!isOverrideEnabled}
                value={roundNum(specs.cartonHeight, 2)}
                onChange={(e) =>
                  applySpecsUpdate((p) => ({
                    ...p,
                    // A negative or zero dimension produces a mirrored dieline and a
                    // negative blank width, so clamp rather than trust the raw input.
                    cartonHeight: clampDimension(parseFloat(e.target.value)),
                  }))
                }
                className={`w-full border text-xs font-mono tabular-nums rounded-sm px-2.5 py-1.5 ${
                  isOverrideEnabled
                    ? 'bg-[#F8F6F1] dark:bg-[#252E33] border-[#B6C4C5] dark:border-[#334045] text-[#1E3340] dark:text-[#E2DED6]'
                    : 'bg-[#E4DED3] dark:bg-[#151A1D] border-[#B6C4C5] dark:border-[#334045] text-[#465760] dark:text-[#9AA4A9] cursor-not-allowed'
                }`}
              />
            </div>

            <div>
              <label htmlFor="input-bleed-mm" className="block text-[11px] text-[#5D6E76] dark:text-[#9AA4A9] mb-1">
                Bleed (mm)
              </label>
              <input
                id="input-bleed-mm"
                type="number"
                step="0.5"
                min="0"
                max="15"
                value={specs.bleedMm}
                onChange={(e) =>
                  applySpecsUpdate((p) => ({
                    ...p,
                    bleedMm: roundNum(parseFloat(e.target.value) || 0, 1),
                  }))
                }
                className="w-full bg-[#F8F6F1] dark:bg-[#252E33] border border-[#B6C4C5] dark:border-[#334045] text-xs font-mono tabular-nums text-[#1E3340] dark:text-[#E2DED6] rounded-sm px-2.5 py-1.5"
              />
            </div>

            <div>
              <label htmlFor="input-tolerance-mm" className="block text-[11px] text-[#5D6E76] dark:text-[#9AA4A9] mb-1">
                Tolerance (mm)
              </label>
              <input
                id="input-tolerance-mm"
                type="number"
                step="0.5"
                min="0"
                max="12"
                value={specs.toleranceMm}
                onChange={(e) =>
                  applySpecsUpdate((p) => ({
                    ...p,
                    toleranceMm: roundNum(parseFloat(e.target.value) || 0, 1),
                  }))
                }
                className="w-full bg-[#F8F6F1] dark:bg-[#252E33] border border-[#B6C4C5] dark:border-[#334045] text-xs font-mono tabular-nums text-[#1E3340] dark:text-[#E2DED6] rounded-sm px-2.5 py-1.5"
              />
            </div>

            <div>
              <label htmlFor="input-perf-pitch" className="block text-[11px] text-[#5D6E76] dark:text-[#9AA4A9] mb-1">
                Perf Pitch (mm)
              </label>
              <input
                id="input-perf-pitch"
                type="number"
                step="1"
                min="1"
                max="12"
                value={specs.perforationPitchMm}
                onChange={(e) =>
                  applySpecsUpdate((p) => ({
                    ...p,
                    perforationPitchMm: roundNum(parseFloat(e.target.value) || 4, 1),
                  }))
                }
                className="w-full bg-[#F8F6F1] dark:bg-[#252E33] border border-[#B6C4C5] dark:border-[#334045] text-xs font-mono tabular-nums text-[#1E3340] dark:text-[#E2DED6] rounded-sm px-2.5 py-1.5"
              />
            </div>
          </div>

          {/* Cut & Crease CAD line toggles */}
          <div className="flex flex-wrap gap-4 border-t border-[#B6C4C5] dark:border-[#334045] pt-3 text-xs">
            <label className="inline-flex items-center gap-2 text-[#1E3340] dark:text-[#E2DED6] cursor-pointer">
              <input
                id="cb-cut-lines"
                type="checkbox"
                checked={specs.showCutLines}
                onChange={(e) => applySpecsUpdate((p) => ({ ...p, showCutLines: e.target.checked }))}
                className="accent-[#0E5B66] dark:accent-[#4EA3AD]"
              />
              <span>Show Cut Lines</span>
            </label>
            <label className="inline-flex items-center gap-2 text-[#1E3340] dark:text-[#E2DED6] cursor-pointer">
              <input
                id="cb-crease-lines"
                type="checkbox"
                checked={specs.showCreaseLines}
                onChange={(e) => applySpecsUpdate((p) => ({ ...p, showCreaseLines: e.target.checked }))}
                className="accent-[#4E7083] dark:accent-[#89ACBF]"
              />
              <span>Show Crease Lines</span>
            </label>
          </div>

          {/* Structural extras */}
          <div className="border-t border-[#B6C4C5] dark:border-[#334045] pt-3 space-y-2">
            <div className="text-xs font-semibold text-[#1E3340] dark:text-[#E2DED6]">
              Structural Features
            </div>
            <div className="border border-[#B6C4C5] dark:border-[#334045] rounded-sm divide-y divide-[#B6C4C5] dark:divide-[#334045] bg-[#F8F6F1] dark:bg-[#252E33] text-xs">
              {[
                { id: 'cb-reinforced-bottom', key: 'reinforcedBottom' as const, label: 'Double-reinforced base plate' },
                { id: 'cb-finger-holes', key: 'fingerHoles' as const, label: 'Integrated top carry finger cutouts' },
                { id: 'cb-flavor-dividers', key: 'flavorDividers' as const, label: 'Internal cardboard cell dividers' },
                { id: 'cb-moisture-barrier', key: 'moistureBarrier' as const, label: 'Hydrophobic silicone moisture barrier' },
                { id: 'cb-tear-perforation', key: 'tearPerforation' as const, label: 'Easy-open tear perforation strip' },
              ].map((item) => (
                <label
                  key={item.key}
                  htmlFor={item.id}
                  className="flex items-center gap-2.5 px-3 py-2 text-[#1E3340] dark:text-[#E2DED6] hover:bg-[#EAE4D9]/70 dark:hover:bg-[#1E2529] cursor-pointer transition-colors"
                >
                  <input
                    id={item.id}
                    type="checkbox"
                    checked={specs[item.key]}
                    onChange={(e) => applySpecsUpdate((p) => ({ ...p, [item.key]: e.target.checked }))}
                    className="accent-[#0E5B66] dark:accent-[#4EA3AD]"
                  />
                  <span>{item.label}</span>
                </label>
              ))}
            </div>
          </div>
        </div>
      );
    }

    if (stepId === 'materials') {
      return (
        <div className="space-y-4">
          <div className="flex items-start justify-between gap-2">
            <p className="text-xs text-[#5D6E76] dark:text-[#9AA4A9] leading-relaxed">
              Inspect paperboard stock samples, basis weight, caliper, print method, and batch cost model.
            </p>
            {specs.outerMaterial === 'pure_kraft' && (
              <span className="text-[11px] font-mono text-[#754D22] dark:text-[#D9A46C] font-medium shrink-0">
                Kraft Stock
              </span>
            )}
          </div>

          {/* Paper Sample Swatches (Material Cards resembling physical board samples) */}
          <div className="space-y-1.5">
            <span className="block text-xs font-medium text-[#1E3340] dark:text-[#E2DED6]">
              Paperboard Stock Swatches
            </span>
            <div className="grid grid-cols-2 gap-2">
              {MATERIAL_SWATCHES.map((swatch) => {
                const isSelected = specs.outerMaterial === swatch.id;
                return (
                  <button
                    key={swatch.id}
                    type="button"
                    onClick={() => handleMaterialChange(swatch.id)}
                    aria-pressed={isSelected}
                    className={`p-2.5 rounded-sm border text-left transition-colors cursor-pointer flex items-center gap-2.5 ${
                      isSelected
                        ? swatch.isKraft
                          ? 'bg-[#EFE3D2] dark:bg-[#B9824A]/20 border-[#B9824A] text-[#1E3340] dark:text-[#E2DED6] font-semibold'
                          : 'bg-[#DCEAEA] dark:bg-[#1A393F] border-[#0E5B66] dark:border-[#4EA3AD] text-[#1E3340] dark:text-[#E2DED6] font-semibold'
                        : 'bg-[#F8F6F1] dark:bg-[#252E33] border-[#B6C4C5] dark:border-[#334045] text-[#1E3340] dark:text-[#E2DED6] hover:border-[#0E5B66]'
                    }`}
                  >
                    <span
                      className="w-6 h-8 rounded-[2px] border shrink-0 shadow-[inset_0_1px_0_rgba(255,255,255,0.4)]"
                      style={{ backgroundColor: swatch.swatchHex, borderColor: swatch.borderHex }}
                      aria-hidden="true"
                    />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center justify-between gap-1">
                        <span className="text-xs font-semibold truncate">{swatch.name}</span>
                        {isSelected && (
                          <Check
                            className={`w-3.5 h-3.5 shrink-0 ${
                              swatch.isKraft ? 'text-[#754D22] dark:text-[#D9A46C]' : 'text-[#0E5B66] dark:text-[#4EA3AD]'
                            }`}
                            aria-hidden="true"
                          />
                        )}
                      </span>
                      <span className="block text-[10px] font-mono text-[#5D6E76] dark:text-[#9AA4A9] tabular-nums">
                        {swatch.spec}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <div>
              <label htmlFor="select-carton-material" className="block text-xs font-medium text-[#5D6E76] dark:text-[#9AA4A9] mb-1">
                Outer Cardboard Stock
              </label>
              <select
                id="select-carton-material"
                value={specs.outerMaterial}
                onChange={(e) => handleMaterialChange(e.target.value as PackagingSpecs['outerMaterial'])}
                className="w-full bg-[#F8F6F1] dark:bg-[#252E33] border border-[#B6C4C5] dark:border-[#334045] text-xs text-[#1E3340] dark:text-[#E2DED6] rounded-sm px-2.5 py-2 focus:border-[#0E5B66] dark:focus:border-[#4EA3AD]"
              >
                <option value="pure_kraft">Unbleached Kraft Board (Water Resistant)</option>
                <option value="solid_sulfate">Solid Bleached Sulfate Board (SBB)</option>
                <option value="sbb_kraft">Bleached SUB Cardboard</option>
                <option value="recyclable_gd2">Recycled Economy Board (GD2)</option>
              </select>
            </div>

            <div>
              <label htmlFor="input-material-weight" className="block text-xs font-medium text-[#5D6E76] dark:text-[#9AA4A9] mb-1">
                Basis Weight (GSM)
              </label>
              <input
                id="input-material-weight"
                type="text"
                value={specs.materialWeight}
                onChange={(e) => applySpecsUpdate((p) => ({ ...p, materialWeight: e.target.value }))}
                className="w-full bg-[#F8F6F1] dark:bg-[#252E33] border border-[#B6C4C5] dark:border-[#334045] text-xs font-mono text-[#1E3340] dark:text-[#E2DED6] rounded-sm px-2.5 py-2 focus:border-[#0E5B66] dark:focus:border-[#4EA3AD]"
              />
            </div>

            <div>
              <label htmlFor="input-material-thickness" className="block text-xs font-medium text-[#5D6E76] dark:text-[#9AA4A9] mb-1">
                Board Caliper (mm)
              </label>
              <input
                id="input-material-thickness"
                type="number"
                step="0.02"
                min="0.25"
                max="1.5"
                value={specs.thicknessMm}
                onChange={(e) => {
                  const val = roundNum(parseFloat(e.target.value) || 0.58, 2);
                  applySpecsUpdate((p) => ({
                    ...p,
                    thicknessMm: val,
                    materialThickness: `${formatNum(val, 2)} mm`,
                  }));
                }}
                className="w-full bg-[#F8F6F1] dark:bg-[#252E33] border border-[#B6C4C5] dark:border-[#334045] text-xs font-mono tabular-nums text-[#1E3340] dark:text-[#E2DED6] rounded-sm px-2.5 py-2 focus:border-[#0E5B66] dark:focus:border-[#4EA3AD]"
              />
            </div>

            <div>
              <label htmlFor="select-printing-method" className="block text-xs font-medium text-[#5D6E76] dark:text-[#9AA4A9] mb-1">
                Printing Technology
              </label>
              <select
                id="select-printing-method"
                value={specs.printingMethod}
                onChange={(e) =>
                  applySpecsUpdate((p) => ({
                    ...p,
                    printingMethod: e.target.value as PackagingSpecs['printingMethod'],
                  }))
                }
                className="w-full bg-[#F8F6F1] dark:bg-[#252E33] border border-[#B6C4C5] dark:border-[#334045] text-xs text-[#1E3340] dark:text-[#E2DED6] rounded-sm px-2.5 py-2 focus:border-[#0E5B66] dark:focus:border-[#4EA3AD]"
              >
                <option value="offset">Litho Offset (High Detail)</option>
                <option value="flexo">High-Speed Flexography</option>
                <option value="digital">Digital Latex (Short Run)</option>
              </select>
            </div>

            <div>
              <label htmlFor="range-colors-count" className="block text-xs font-medium text-[#5D6E76] dark:text-[#9AA4A9] mb-1">
                Ink Stations (1–8):{' '}
                <span className="font-mono font-semibold text-[#0E5B66] dark:text-[#4EA3AD]">
                  {specs.colorsCount}
                </span>
              </label>
              <input
                id="range-colors-count"
                type="range"
                min="1"
                max="8"
                value={specs.colorsCount}
                onChange={(e) =>
                  applySpecsUpdate((p) => ({ ...p, colorsCount: parseInt(e.target.value, 10) || 4 }))
                }
                className="w-full accent-[#0E5B66] dark:accent-[#4EA3AD]"
              />
            </div>

            <div>
              <label htmlFor="select-coating" className="block text-xs font-medium text-[#5D6E76] dark:text-[#9AA4A9] mb-1">
                Protective Coating
              </label>
              <select
                id="select-coating"
                value={specs.coatingOption}
                onChange={(e) =>
                  applySpecsUpdate((p) => ({
                    ...p,
                    coatingOption: e.target.value as PackagingSpecs['coatingOption'],
                  }))
                }
                className="w-full bg-[#F8F6F1] dark:bg-[#252E33] border border-[#B6C4C5] dark:border-[#334045] text-xs text-[#1E3340] dark:text-[#E2DED6] rounded-sm px-2.5 py-2 focus:border-[#0E5B66] dark:focus:border-[#4EA3AD]"
              >
                <option value="matte">Protective Matte Varnish</option>
                <option value="gloss">High Gloss Varnish</option>
                <option value="uv_selective">Selective Spot UV</option>
                <option value="soft_touch">Soft-Touch Lamination</option>
                <option value="none">Uncoated Raw Board</option>
              </select>
            </div>
          </div>

          {/* Cost Calculation Controls */}
          <div className="border-t border-[#B6C4C5] dark:border-[#334045] pt-3 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold text-[#1E3340] dark:text-[#E2DED6]">
                Batch Cost Estimator
              </h3>
              <span className="text-[11px] font-mono text-[#4E7083] dark:text-[#89ACBF]">
                Planning estimate
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              <div>
                <label htmlFor="input-order-qty" className="block text-[11px] text-[#5D6E76] dark:text-[#9AA4A9] mb-1">
                  Order Quantity
                </label>
                <input
                  id="input-order-qty"
                  type="number"
                  min="100"
                  step="100"
                  value={specs.costSettings.orderQuantity}
                  onChange={(e) =>
                    applySpecsUpdate((p) => ({
                      ...p,
                      costSettings: {
                        ...p.costSettings,
                        orderQuantity: Math.max(1, parseInt(e.target.value, 10) || 1000),
                      },
                    }))
                  }
                  className="w-full bg-[#F8F6F1] dark:bg-[#252E33] border border-[#B6C4C5] dark:border-[#334045] text-xs font-mono tabular-nums text-[#1E3340] dark:text-[#E2DED6] rounded-sm px-2.5 py-1.5"
                />
              </div>

              <div>
                <label htmlFor="select-currency" className="block text-[11px] text-[#5D6E76] dark:text-[#9AA4A9] mb-1">
                  Currency
                </label>
                <select
                  id="select-currency"
                  value={specs.costSettings.currency}
                  onChange={(e) =>
                    applySpecsUpdate((p) => ({
                      ...p,
                      costSettings: { ...p.costSettings, currency: e.target.value as CurrencyCode },
                    }))
                  }
                  className="w-full bg-[#F8F6F1] dark:bg-[#252E33] border border-[#B6C4C5] dark:border-[#334045] text-xs font-mono text-[#1E3340] dark:text-[#E2DED6] rounded-sm px-2.5 py-1.5"
                >
                  {Object.entries(CURRENCY_RATES).map(([code, meta]) => (
                    <option key={code} value={code}>
                      {meta.label}
                    </option>
                  ))}
                </select>
                {specs.costSettings.currency !== 'USD' && (
                  <p className="text-[10px] text-[#5D6E76] dark:text-[#9AA4A9] mt-1 leading-snug">
                    Static rate as of {FX_RATES_AS_OF} · confirm before quoting
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="input-waste-pct" className="block text-[11px] text-[#5D6E76] dark:text-[#9AA4A9] mb-1">
                  Make-Ready Waste (%)
                </label>
                <input
                  id="input-waste-pct"
                  type="number"
                  min="0"
                  max="25"
                  step="0.5"
                  value={specs.costSettings.wastePercent}
                  onChange={(e) =>
                    applySpecsUpdate((p) => ({
                      ...p,
                      costSettings: {
                        ...p.costSettings,
                        wastePercent: roundNum(parseFloat(e.target.value) || 0, 1),
                      },
                    }))
                  }
                  className="w-full bg-[#F8F6F1] dark:bg-[#252E33] border border-[#B6C4C5] dark:border-[#334045] text-xs font-mono tabular-nums text-[#1E3340] dark:text-[#E2DED6] rounded-sm px-2.5 py-1.5"
                />
              </div>

              <div>
                <label htmlFor="input-shipping-usd" className="block text-[11px] text-[#5D6E76] dark:text-[#9AA4A9] mb-1">
                  Freight / Shipping (USD)
                </label>
                <input
                  id="input-shipping-usd"
                  type="number"
                  min="0"
                  step="10"
                  value={specs.costSettings.shippingCost}
                  onChange={(e) =>
                    applySpecsUpdate((p) => ({
                      ...p,
                      costSettings: {
                        ...p.costSettings,
                        shippingCost: Math.max(0, parseFloat(e.target.value) || 0),
                      },
                    }))
                  }
                  className="w-full bg-[#F8F6F1] dark:bg-[#252E33] border border-[#B6C4C5] dark:border-[#334045] text-xs font-mono tabular-nums text-[#1E3340] dark:text-[#E2DED6] rounded-sm px-2.5 py-1.5"
                />
                {specs.costSettings.currency !== 'USD' && (
                  <p className="text-[10px] text-[#5D6E76] dark:text-[#9AA4A9] mt-1 leading-snug tabular-nums">
                    Entered in USD · ≈ {CURRENCY_RATES[specs.costSettings.currency].symbol}
                    {formatNum(
                      specs.costSettings.shippingCost * CURRENCY_RATES[specs.costSettings.currency].rateFromUsd,
                    )}
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="input-margin-pct" className="block text-[11px] text-[#5D6E76] dark:text-[#9AA4A9] mb-1">
                  Target Margin (%)
                </label>
                <input
                  id="input-margin-pct"
                  type="number"
                  min="0"
                  max="60"
                  step="1"
                  value={specs.costSettings.marginPercent}
                  onChange={(e) =>
                    applySpecsUpdate((p) => ({
                      ...p,
                      costSettings: {
                        ...p.costSettings,
                        marginPercent: Math.max(0, parseFloat(e.target.value) || 0),
                      },
                    }))
                  }
                  className="w-full bg-[#F8F6F1] dark:bg-[#252E33] border border-[#B6C4C5] dark:border-[#334045] text-xs font-mono tabular-nums text-[#1E3340] dark:text-[#E2DED6] rounded-sm px-2.5 py-1.5"
                />
              </div>
            </div>

            {/* Integrated Cost Breakdown Ledger */}
            <div className="bg-[#F8F6F1] dark:bg-[#1E2529] border border-[#B6C4C5] dark:border-[#334045] rounded-sm p-3 text-xs space-y-1.5">
              {[
                ['Board Material', formatCurrency(cost.materialCostPerUnitUsd, cost.currency, 3)],
                ['Printing & Inks', formatCurrency(cost.printingCostPerUnitUsd, cost.currency, 3)],
                ['Finishing & Coating', formatCurrency(cost.finishingCostPerUnitUsd, cost.currency, 3)],
                ['Structural Extras', formatCurrency(cost.extrasCostPerUnitUsd, cost.currency, 3)],
                [
                  `Tooling & Plates (${formatCurrency(cost.toolingSetupTotalUsd, cost.currency, 0)} setup)`,
                  formatCurrency(cost.toolingAmortizedPerUnitUsd, cost.currency, 3),
                ],
                ['Waste Allowance', formatCurrency(cost.wasteCostPerUnitUsd, cost.currency, 3)],
                ['Shipping Amortized', formatCurrency(cost.shippingPerUnitUsd, cost.currency, 3)],
              ].map(([label, val]) => (
                <div key={label} className="flex justify-between text-[#5D6E76] dark:text-[#9AA4A9]">
                  <span>{label}</span>
                  <span className="font-mono tabular-nums text-[#1E3340] dark:text-[#E2DED6]">{val}</span>
                </div>
              ))}
              <div className="border-t border-[#B6C4C5] dark:border-[#334045] pt-2 flex justify-between font-medium text-[#1E3340] dark:text-[#E2DED6]">
                <span>Net Unit Cost</span>
                <span className="font-mono tabular-nums">{formatCurrency(cost.netCostPerUnitUsd, cost.currency, 2)}</span>
              </div>
              <div className="flex justify-between font-semibold text-[#0E5B66] dark:text-[#4EA3AD]">
                <span>Quoted Unit ({specs.costSettings.marginPercent}% margin)</span>
                <span className="font-mono tabular-nums">{formatCurrency(cost.quotedPricePerUnitUsd, cost.currency, 2)}</span>
              </div>
              <div className="flex justify-between text-[11px] text-[#5D6E76] dark:text-[#9AA4A9] pt-0.5">
                <span>Total Order ({specs.costSettings.orderQuantity.toLocaleString()} units)</span>
                <span className="font-mono tabular-nums text-[#1E3340] dark:text-[#E2DED6] font-medium">
                  {formatCurrency(cost.totalOrderQuotedUsd, cost.currency, 0)}
                </span>
              </div>
            </div>

            {/* Preset & Quantity Comparison Table */}
            <div className="bg-[#F8F6F1] dark:bg-[#1E2529] border border-[#B6C4C5] dark:border-[#334045] rounded-sm p-3 space-y-2 overflow-x-auto">
              <div className="text-xs font-semibold text-[#1E3340] dark:text-[#E2DED6]">
                Preset & Quantity Unit Comparison ({cost.currency})
              </div>
              <table className="w-full text-left text-[11px]">
                <thead>
                  <tr className="text-[#5D6E76] dark:text-[#9AA4A9] border-b border-[#B6C4C5] dark:border-[#334045]">
                    <th className="py-1.5 pr-2 font-medium">Preset</th>
                    <th className="py-1.5 px-1.5 font-mono text-right">1,000</th>
                    <th className="py-1.5 px-1.5 font-mono text-right">5,000</th>
                    <th className="py-1.5 pl-1.5 font-mono text-right">10,000</th>
                  </tr>
                </thead>
                <tbody>
                  {presetComparison.map((row) => (
                    <tr key={row.key} className="border-b border-[#B6C4C5]/70 dark:border-[#334045]/60 last:border-0">
                      <td className="py-1.5 pr-2 text-[#1E3340] dark:text-[#E2DED6] font-medium">
                        {row.presetName}
                      </td>
                      <td className="py-1.5 px-1.5 font-mono tabular-nums text-right text-[#1E3340] dark:text-[#E2DED6]">
                        {formatCurrency(row.unit1000, cost.currency, 2)}
                      </td>
                      <td className="py-1.5 px-1.5 font-mono tabular-nums text-right text-[#1E3340] dark:text-[#E2DED6]">
                        {formatCurrency(row.unit5000, cost.currency, 2)}
                      </td>
                      <td className="py-1.5 pl-1.5 font-mono tabular-nums text-right text-[#235747] dark:text-[#6EB59E] font-semibold">
                        {formatCurrency(row.unit10000, cost.currency, 2)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="text-[11px] text-[#5D6E76] dark:text-[#9AA4A9]">
                Assumptions: index-based board rates, amortized die/plate setup, and current shipping/waste/margin parameters.
              </p>
            </div>
          </div>
        </div>
      );
    }

    if (stepId === 'artwork') {
      return (
        <div className="space-y-3">
          <p className="text-xs text-[#5D6E76] dark:text-[#9AA4A9] leading-relaxed">
            Upload carton wrap or per-can artwork with crop, scale, rotation, safe zone, and DPI inspection.
          </p>
          <ArtworkManager
            specs={specs}
            initialTargetId={selectedArtworkTargetId}
            onUpdateBoxArtwork={(art) => applySpecsUpdate((p) => ({ ...p, boxArtwork: art }))}
            onUpdateVariantArtwork={(variantId, art) =>
              applySpecsUpdate((p) => ({
                ...p,
                variants: p.variants.map((v) => (v.id === variantId ? { ...v, artwork: art } : v)),
              }))
            }
          />
        </div>
      );
    }

    if (stepId === 'variants') {
      return (
        <div className="space-y-3">
          <p className="text-xs text-[#5D6E76] dark:text-[#9AA4A9]">
            <span className="font-mono tabular-nums font-semibold text-[#1E3340] dark:text-[#E2DED6]">
              {assignedVariantsCount}/{requiredCount}
            </span>{' '}
            variants assigned
            {missingVariantsCount > 0 ? ` · ${missingVariantsCount} variants missing` : ''}.
          </p>
          <VariantsManager
            packLayout={specs.packLayout}
            variants={specs.variants}
            focusedVariantId={focusedVariantId}
            onChangeLayout={handleLayoutChange}
            onChangeVariants={(nextVariants) =>
              applySpecsUpdate((p) => ({ ...p, variants: nextVariants }))
            }
            onJumpToArtwork={(variantId) => {
              if (variantId) setSelectedArtworkTargetId(variantId);
              goToStep('artwork');
            }}
          />
        </div>
      );
    }

    if (stepId === 'preview') {
      return (
        <div className="space-y-4">
          <p className="text-xs text-[#5D6E76] dark:text-[#9AA4A9] leading-relaxed">
            Inspect unfolded geometry, exploded panels, open top flaps, and verify zero blocking issues before export.
          </p>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setActiveViewport('die_line')}
              aria-pressed={activeViewport === 'die_line'}
              className={`px-3 py-2 rounded-sm border text-xs font-medium cursor-pointer transition-colors inline-flex items-center justify-center gap-1.5 ${
                activeViewport === 'die_line'
                  ? 'bg-[#0E5B66] dark:bg-[#1A393F] border-[#0E5B66] dark:border-[#4EA3AD] text-[#FAF8F4] font-semibold'
                  : 'bg-[#F8F6F1] dark:bg-[#252E33] border-[#B6C4C5] dark:border-[#334045] text-[#1E3340] dark:text-[#E2DED6] hover:border-[#0E5B66] dark:hover:border-[#4EA3AD]'
              }`}
            >
              {activeViewport === 'die_line' && <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
              <span>View 2D Blueprint</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveViewport('3d_prev')}
              aria-pressed={activeViewport === '3d_prev'}
              className={`px-3 py-2 rounded-sm border text-xs font-medium cursor-pointer transition-colors inline-flex items-center justify-center gap-1.5 ${
                activeViewport === '3d_prev'
                  ? 'bg-[#0E5B66] dark:bg-[#1A393F] border-[#0E5B66] dark:border-[#4EA3AD] text-[#FAF8F4] font-semibold'
                  : 'bg-[#F8F6F1] dark:bg-[#252E33] border-[#B6C4C5] dark:border-[#334045] text-[#1E3340] dark:text-[#E2DED6] hover:border-[#0E5B66] dark:hover:border-[#4EA3AD]'
              }`}
            >
              {activeViewport === '3d_prev' && <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
              <span>View 3D Assembly</span>
            </button>
          </div>

          {/* Integrated Pre-flight Readiness Ledger */}
          <div className="bg-[#F8F6F1] dark:bg-[#1E2529] border border-[#B6C4C5] dark:border-[#334045] rounded-sm p-3 space-y-2 text-xs">
            <div className="font-semibold text-[#1E3340] dark:text-[#E2DED6]">
              Inspection Ledger
            </div>
            <div className="grid grid-cols-2 gap-y-2 text-[#5D6E76] dark:text-[#9AA4A9]">
              <span>Structure & Grid:</span>
              <span className="text-[#1E3340] dark:text-[#E2DED6] text-right">
                {PACKAGING_TYPE_LABELS[specs.packagingType] ?? specs.packagingType} ·{' '}
                {LAYOUT_CONFIG[specs.packLayout]?.label ?? specs.packLayout}
              </span>
              <span>Dimensions (L×W×H):</span>
              <span className="font-mono tabular-nums text-[#4E7083] dark:text-[#89ACBF] text-right">
                {formatNum(specs.cartonLength)}×{formatNum(specs.cartonWidth)}×{formatNum(specs.cartonHeight)} cm
              </span>
              <span>Board & Caliper:</span>
              <span className="font-mono text-[#754D22] dark:text-[#D9A46C] text-right">
                {specs.materialWeight} · {formatNum(specs.thicknessMm)} mm
              </span>
              <span>Manufacturing Checks:</span>
              <span
                className={`font-mono text-right font-medium ${
                  errorWarnings.length > 0
                    ? 'text-[#8F372B] dark:text-[#E5A79C]'
                    : 'text-[#235747] dark:text-[#6EB59E]'
                }`}
              >
                {errorWarnings.length} critical · {warnings.length - errorWarnings.length} advisory
              </span>
              <span>Variants Assigned:</span>
              <span
                className={`font-mono text-right font-medium ${
                  allVariantsAssigned
                    ? 'text-[#235747] dark:text-[#6EB59E]'
                    : 'text-[#8F372B] dark:text-[#E5A79C]'
                }`}
              >
                {assignedVariantsCount}/{requiredCount} assigned
              </span>
              <span>Local Approval Draft:</span>
              <span className="font-mono text-[#1E3340] dark:text-[#E2DED6] text-right">
                {localApprovalSummaryLabelText}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => goToStep('export')}
            className="w-full py-2.5 px-4 rounded-sm bg-[#0E5B66] hover:bg-[#176D78] border border-[#09434B] text-xs font-semibold text-[#FAF8F4] inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
          >
            <span>Continue to Sign-Off & Export</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      );
    }

    // stepId === 'export'
    return (
      <div className="space-y-4">
        <div className="flex items-start justify-between gap-2">
          <p className="text-xs text-[#5D6E76] dark:text-[#9AA4A9] leading-relaxed">
            Local approval draft saved in browser · No external identity verification.
          </p>
          <span
            className={`font-mono text-[11px] shrink-0 ${
              allApprovalsRecorded
                ? 'text-[#235747] dark:text-[#6EB59E] font-semibold'
                : 'text-[#4E7083] dark:text-[#89ACBF]'
            }`}
          >
            {localApprovalSummaryLabelText}
          </span>
        </div>

        {/* Local Approval Draft Notice */}
        <div className="bg-[#E4DED3] dark:bg-[#151A1D] border border-[#B6C4C5] dark:border-[#334045] rounded-sm p-3 text-xs text-[#465760] dark:text-[#9AA4A9] leading-relaxed">
          <strong className="text-[#1E3340] dark:text-[#E2DED6]">Local Approval Draft:</strong> Approval data saved locally for workflow tracking and sample PDF output. No external identity verification; no legal or contractual approval.
        </div>

        {/* 3 Role Sign-Off Rows (hairline-divided sheet instead of stacked cards) */}
        <div className="border border-[#B6C4C5] dark:border-[#334045] rounded-sm divide-y divide-[#B6C4C5] dark:divide-[#334045] bg-[#F8F6F1] dark:bg-[#252E33]">
          {specs.approvals.map((entry) => {
            const summaryLabel = getLocalApprovalSummaryLabel(entry);
            const statusTextClass =
              entry.status === 'Approved'
                ? 'text-[#235747] dark:text-[#6EB59E]'
                : entry.status === 'Rejected'
                ? 'text-[#8F372B] dark:text-[#E5A79C]'
                : 'text-[#754D22] dark:text-[#D9A46C]';

            return (
              <div key={entry.id} className="p-3 space-y-2.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-xs font-semibold text-[#1E3340] dark:text-[#E2DED6]">
                    {entry.role}
                  </span>
                  <span className={`text-[10.5px] font-mono font-medium inline-flex items-center gap-1 ${statusTextClass}`}>
                    {entry.status === 'Approved' && <CheckCircle2 className="w-3 h-3 shrink-0" aria-hidden="true" />}
                    {entry.status === 'Rejected' && <AlertTriangle className="w-3 h-3 shrink-0" aria-hidden="true" />}
                    <span>{summaryLabel}</span>
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <div>
                    <label htmlFor={`approval-name-${entry.id}`} className="block text-[11px] text-[#5D6E76] dark:text-[#9AA4A9] mb-1">
                      Reviewer Name
                    </label>
                    <input
                      id={`approval-name-${entry.id}`}
                      type="text"
                      value={entry.personName}
                      placeholder="Pending information"
                      onChange={(e) => updateApprovalEntry(entry.id, { personName: e.target.value })}
                      className="w-full bg-[#F1EEE7] dark:bg-[#1E2529] border border-[#B6C4C5] dark:border-[#334045] text-xs text-[#1E3340] dark:text-[#E2DED6] rounded-sm px-2.5 py-1.5"
                    />
                  </div>

                  <div>
                    <label htmlFor={`approval-status-${entry.id}`} className="block text-[11px] text-[#5D6E76] dark:text-[#9AA4A9] mb-1">
                      Local Status
                    </label>
                    <select
                      id={`approval-status-${entry.id}`}
                      value={entry.status}
                      onChange={(e) =>
                        updateApprovalEntry(entry.id, { status: e.target.value as ApprovalStatus })
                      }
                      className="w-full bg-[#F1EEE7] dark:bg-[#1E2529] border border-[#B6C4C5] dark:border-[#334045] text-xs font-mono text-[#1E3340] dark:text-[#E2DED6] rounded-sm px-2.5 py-1.5"
                    >
                      <option value="Pending">Pending information</option>
                      <option value="Approved">Recorded locally</option>
                      <option value="Rejected">Rejected locally</option>
                    </select>
                  </div>

                  <div>
                    <label htmlFor={`approval-date-${entry.id}`} className="block text-[11px] text-[#5D6E76] dark:text-[#9AA4A9] mb-1">
                      Date
                    </label>
                    <input
                      id={`approval-date-${entry.id}`}
                      type="date"
                      value={entry.date}
                      onChange={(e) => updateApprovalEntry(entry.id, { date: e.target.value })}
                      className="w-full bg-[#F1EEE7] dark:bg-[#1E2529] border border-[#B6C4C5] dark:border-[#334045] text-xs font-mono text-[#1E3340] dark:text-[#E2DED6] rounded-sm px-2.5 py-1.5"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor={`approval-comment-${entry.id}`} className="block text-[11px] text-[#5D6E76] dark:text-[#9AA4A9] mb-1">
                    Review Comment
                  </label>
                  <input
                    id={`approval-comment-${entry.id}`}
                    type="text"
                    value={entry.comment}
                    placeholder="Add review note or condition..."
                    onChange={(e) => updateApprovalEntry(entry.id, { comment: e.target.value })}
                    className="w-full bg-[#F1EEE7] dark:bg-[#1E2529] border border-[#B6C4C5] dark:border-[#334045] text-xs text-[#1E3340] dark:text-[#E2DED6] rounded-sm px-2.5 py-1.5"
                  />
                </div>
              </div>
            );
          })}
        </div>

        {/* Production Marks */}
        <div className="border-t border-[#B6C4C5] dark:border-[#334045] pt-3 space-y-2">
          <div className="text-xs font-semibold text-[#1E3340] dark:text-[#E2DED6]">
            Production Pre-Press Marks
          </div>
          <div className="flex flex-wrap gap-4 text-xs text-[#1E3340] dark:text-[#E2DED6]">
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={specs.exportOptions.includeCropMarks}
                onChange={(e) =>
                  applySpecsUpdate((p) => ({
                    ...p,
                    exportOptions: { ...p.exportOptions, includeCropMarks: e.target.checked },
                  }))
                }
                className="accent-[#0E5B66] dark:accent-[#4EA3AD]"
              />
              <span>Crop marks</span>
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={specs.exportOptions.includeBleed}
                onChange={(e) =>
                  applySpecsUpdate((p) => ({
                    ...p,
                    exportOptions: { ...p.exportOptions, includeBleed: e.target.checked },
                  }))
                }
                className="accent-[#B9824A]"
              />
              <span>Bleed box</span>
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={specs.exportOptions.includeRegistrationMarks}
                onChange={(e) =>
                  applySpecsUpdate((p) => ({
                    ...p,
                    exportOptions: { ...p.exportOptions, includeRegistrationMarks: e.target.checked },
                  }))
                }
                className="accent-[#4E7083]"
              />
              <span>Registration targets</span>
            </label>
          </div>
        </div>

        {/* Export Readiness Notice */}
        {!isGeometryValid ? (
          <div className="bg-[#F4E3DF] dark:bg-[#B94A3B]/15 border border-[#B94A3B]/55 rounded-sm p-3 flex items-start gap-2.5 text-xs">
            <Lock className="w-4 h-4 text-[#8F372B] dark:text-[#E5A79C] shrink-0 mt-0.5" />
            <div className="space-y-1">
              <div className="font-semibold text-[#8F372B] dark:text-[#E2DED6]">
                All Exports Locked · {errorWarnings.length} critical geometry{' '}
                {errorWarnings.length === 1 ? 'error' : 'errors'}
              </div>
              <p className="text-[#465760] dark:text-[#9AA4A9] leading-relaxed">
                Dielines, CAD files and the bill of materials would carry invalid dimensions, so every export stays
                disabled until the geometry resolves:{' '}
                <span className="text-[#1E3340] dark:text-[#E2DED6] font-medium">
                  {errorWarnings.map((w) => w.title).join(' · ')}
                </span>
                .
              </p>
              <button
                type="button"
                onClick={() => goToStep('structure')}
                className="text-[#0E5B66] dark:text-[#4EA3AD] hover:underline font-medium cursor-pointer bg-transparent border-0 pt-0.5"
              >
                Fix structure dimensions →
              </button>
            </div>
          </div>
        ) : !allApprovalsRecorded ? (
          <div className="bg-[#F4E3DF] dark:bg-[#B94A3B]/15 border border-[#B94A3B]/55 rounded-sm p-3 flex items-start gap-2.5 text-xs">
            <Lock className="w-4 h-4 text-[#8F372B] dark:text-[#E5A79C] shrink-0 mt-0.5" />
            <div className="space-y-1">
              <div className="font-semibold text-[#8F372B] dark:text-[#E2DED6]">
                PDF Export Locked · {recordedApprovalsCount}/3 local approvals recorded
              </div>
              <p className="text-[#465760] dark:text-[#9AA4A9] leading-relaxed">
                Missing local approval entry from:{' '}
                <span className="text-[#1E3340] dark:text-[#E2DED6] font-medium">
                  {missingApprovals.map((m) => `${m.role} (${m.status})`).join(', ')}
                </span>
                .
                {missingVariantsCount > 0 && (
                  <>
                    {' '}
                    Also:{' '}
                    <span className="text-[#8F372B] dark:text-[#E5A79C] font-medium">
                      {missingVariantsCount} variants missing
                    </span>{' '}
                    ({assignedVariantsCount}/{requiredCount} variants assigned).
                  </>
                )}
              </p>
            </div>
          </div>
        ) : !isProductionReady ? (
          <div className="bg-[#EFE3D2] dark:bg-[#B9824A]/15 border border-[#B9824A]/55 rounded-sm p-3 flex items-start gap-2.5 text-xs">
            <AlertTriangle className="w-4 h-4 text-[#754D22] dark:text-[#D9A46C] shrink-0 mt-0.5" />
            <div className="space-y-1">
              <div className="font-semibold text-[#754D22] dark:text-[#E2DED6]">
                Draft export available · Production export requires completed variants
              </div>
              <p className="text-[#465760] dark:text-[#9AA4A9] leading-relaxed">
                Local approval draft · {recordedApprovalsCount}/3 recorded.{' '}
                {missingVariantsCount > 0 && (
                  <span className="text-[#1E3340] dark:text-[#E2DED6] font-medium">
                    {assignedVariantsCount}/{requiredCount} variants assigned ({missingVariantsCount} variants missing).
                  </span>
                )}{' '}
                {!isGeometryValid && (
                  <span className="text-[#8F372B] dark:text-[#E5A79C] font-medium">
                    Resolve {errorWarnings.length} structural errors before production release.
                  </span>
                )}
              </p>
              {missingVariantsCount > 0 && (
                <button
                  type="button"
                  onClick={() => goToStep('variants')}
                  className="text-[#0E5B66] dark:text-[#4EA3AD] hover:underline font-medium cursor-pointer bg-transparent border-0 pt-0.5"
                >
                  Complete missing variants →
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="bg-[#DCECE6] dark:bg-[#2E6F5B]/15 border border-[#2E6F5B]/55 rounded-sm p-3 flex items-start gap-2.5 text-xs">
            <Unlock className="w-4 h-4 text-[#235747] dark:text-[#6EB59E] shrink-0 mt-0.5" />
            <div>
              <div className="font-semibold text-[#235747] dark:text-[#6EB59E]">
                Ready for Export · {assignedVariantsCount}/{requiredCount} variants assigned
              </div>
              <p className="text-[#465760] dark:text-[#9AA4A9]">
                Local approval draft · {localApprovalSummaryLabelText} · Geometry valid ({specs.configVersion}). No external identity verification; no legal or contractual approval.
              </p>
            </div>
          </div>
        )}

        {/* Primary PDF CTA */}
        <button
          id="btn-export-pdf"
          type="button"
          disabled={!allApprovalsRecorded || !isGeometryValid}
          onClick={handleExportPDF}
          className={`w-full py-2.5 px-4 rounded-sm text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors ${
            allApprovalsRecorded && isGeometryValid
              ? 'bg-[#0E5B66] hover:bg-[#176D78] border border-[#09434B] text-[#FAF8F4] cursor-pointer'
              : 'bg-[#E4DED3] dark:bg-[#151A1D] border border-[#B6C4C5] dark:border-[#334045] text-[#465760] dark:text-[#9AA4A9] opacity-85 cursor-not-allowed'
          }`}
        >
          <FileDown className="w-4 h-4" />
          <span>
            {isProductionReady ? 'Download Production PDF (2 Pages)' : 'Download Draft PDF (2 Pages)'}
          </span>
        </button>

        {/* Secondary CAD & Asset Exports */}
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={isZipExporting || !isGeometryValid}
            onClick={handleZipBundle}
            className="col-span-2 py-2 px-3 rounded-sm bg-[#F8F6F1] dark:bg-[#252E33] hover:border-[#0E5B66] dark:hover:border-[#4EA3AD] border border-[#B6C4C5] dark:border-[#334045] text-xs font-medium text-[#1E3340] dark:text-[#E2DED6] inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:border-[#B6C4C5] dark:disabled:hover:border-[#334045] transition-colors"
          >
            <Archive className="w-4 h-4 text-[#0E5B66] dark:text-[#4EA3AD]" />
            <span>{isZipExporting ? 'Packaging ZIP Bundle...' : 'Export All Files (.zip Bundle)'}</span>
          </button>

          <button
            id="btn-export-svg"
            type="button"
            disabled={!isGeometryValid}
            onClick={handleExportSVG}
            className="py-2 px-3 rounded-sm bg-[#F8F6F1] dark:bg-[#252E33] hover:border-[#0E5B66] dark:hover:border-[#4EA3AD] border border-[#B6C4C5] dark:border-[#334045] text-xs font-medium text-[#1E3340] dark:text-[#E2DED6] inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:border-[#B6C4C5] dark:disabled:hover:border-[#334045] transition-colors"
          >
            <Download className="w-3.5 h-3.5 text-[#0E5B66] dark:text-[#4EA3AD]" />
            <span>SVG Dieline</span>
          </button>

          <button
            id="btn-export-dxf"
            type="button"
            disabled={!isGeometryValid}
            onClick={handleExportDXF}
            className="py-2 px-3 rounded-sm bg-[#F8F6F1] dark:bg-[#252E33] hover:border-[#0E5B66] dark:hover:border-[#4EA3AD] border border-[#B6C4C5] dark:border-[#334045] text-xs font-medium text-[#1E3340] dark:text-[#E2DED6] inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:border-[#B6C4C5] dark:disabled:hover:border-[#334045] transition-colors"
          >
            <FileCode className="w-3.5 h-3.5 text-[#4E7083] dark:text-[#89ACBF]" />
            <span>DXF CAD</span>
          </button>

          <button
            id="btn-export-csv"
            type="button"
            disabled={!isGeometryValid}
            onClick={handleExportCSV}
            className="py-2 px-3 rounded-sm bg-[#F8F6F1] dark:bg-[#252E33] hover:border-[#0E5B66] dark:hover:border-[#4EA3AD] border border-[#B6C4C5] dark:border-[#334045] text-xs font-medium text-[#1E3340] dark:text-[#E2DED6] inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:border-[#B6C4C5] dark:disabled:hover:border-[#334045] transition-colors"
          >
            <Table className="w-3.5 h-3.5 text-[#2E6F5B]" />
            <span>BOM CSV</span>
          </button>

          <button
            type="button"
            disabled={!isGeometryValid}
            onClick={() => handleExportPreviewImage('png')}
            className="py-2 px-3 rounded-sm bg-[#F8F6F1] dark:bg-[#252E33] hover:border-[#0E5B66] dark:hover:border-[#4EA3AD] border border-[#B6C4C5] dark:border-[#334045] text-xs font-medium text-[#1E3340] dark:text-[#E2DED6] inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:border-[#B6C4C5] dark:disabled:hover:border-[#334045] transition-colors"
          >
            <FileImage className="w-3.5 h-3.5 text-[#0E5B66] dark:text-[#4EA3AD]" />
            <span>PNG Preview</span>
          </button>

          <button
            type="button"
            disabled={!isGeometryValid}
            onClick={() => handleExportPreviewImage('jpeg')}
            className="py-2 px-3 rounded-sm bg-[#F8F6F1] dark:bg-[#252E33] hover:border-[#0E5B66] dark:hover:border-[#4EA3AD] border border-[#B6C4C5] dark:border-[#334045] text-xs font-medium text-[#1E3340] dark:text-[#E2DED6] inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:border-[#B6C4C5] dark:disabled:hover:border-[#334045] transition-colors"
          >
            <FileImage className="w-3.5 h-3.5 text-[#5D6E76] dark:text-[#9AA4A9]" />
            <span>JPG Preview</span>
          </button>

          <button
            type="button"
            onClick={handleExportJSON}
            className="py-2 px-3 rounded-sm bg-[#F8F6F1] dark:bg-[#252E33] hover:border-[#0E5B66] dark:hover:border-[#4EA3AD] border border-[#B6C4C5] dark:border-[#334045] text-xs font-medium text-[#1E3340] dark:text-[#E2DED6] inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
          >
            <FileJson className="w-3.5 h-3.5 text-[#5D6E76] dark:text-[#9AA4A9]" />
            <span>Project JSON</span>
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-[#E4DED3] dark:bg-[#151A1D] text-[#1E3340] dark:text-[#E2DED6] flex flex-col font-sans antialiased pb-14 lg:pb-0">
      {/* WORKBENCH TOP HEADER BAR */}
      <header className="border-b border-[#B6C4C5] dark:border-[#334045] bg-[#F8F6F1] dark:bg-[#1E2529] px-4 md:px-5 py-2">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          {/* Left Zone: Brand Mark + Active Project Metadata (no pill tags) */}
          <div className="flex items-center justify-between gap-3 min-w-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-sm bg-[#F1EEE7] dark:bg-[#151A1D] border border-[#B6C4C5] dark:border-[#334045] flex items-center justify-center shrink-0">
                <svg viewBox="0 0 32 32" className="w-5 h-5" aria-hidden="true">
                  <polygon
                    points="16,3 28,10 28,22 16,29 4,22 4,10"
                    fill="none"
                    stroke={theme === 'dark' ? '#4EA3AD' : '#0E5B66'}
                    strokeWidth="2"
                  />
                  <polyline
                    points="4,10 16,17 28,10"
                    fill="none"
                    stroke={theme === 'dark' ? '#89ACBF' : '#4E7083'}
                    strokeWidth="1.5"
                    strokeDasharray="2 1.5"
                  />
                  <line
                    x1="16"
                    y1="17"
                    x2="16"
                    y2="29"
                    stroke={theme === 'dark' ? '#4EA3AD' : '#0E5B66'}
                    strokeWidth="2"
                  />
                </svg>
              </div>
              <div className="min-w-0">
                <div className="flex items-baseline gap-2 flex-wrap">
                  <h1 className="text-sm font-semibold tracking-tight text-[#1E3340] dark:text-[#E2DED6] whitespace-nowrap">
                    PackCraft Studio
                  </h1>
                  <span className="text-[#B6C4C5] dark:text-[#334045] hidden sm:inline" aria-hidden="true">/</span>
                  <span className="text-xs font-medium text-[#1E3340] dark:text-[#E2DED6] truncate max-w-[240px]">
                    {displayProjectName}
                  </span>
                </div>
                <div className="text-[11px] font-mono text-[#5D6E76] dark:text-[#9AA4A9] tabular-nums flex items-center gap-1.5 flex-wrap">
                  <span>{specs.packLayout}</span>
                  <span aria-hidden="true">·</span>
                  <span>{requiredCount} units</span>
                  <span aria-hidden="true">·</span>
                  <span>{specs.configVersion}</span>
                  <span aria-hidden="true">·</span>
                  <span className="text-[#4E7083] dark:text-[#89ACBF]">
                    {saveStatus === 'saving' ? 'Saving…' : `Saved ${lastSavedFormatted}`}
                  </span>
                </div>
              </div>
            </div>

            {/* Mobile Undo / Redo / Theme */}
            <div className="flex sm:hidden items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={handleUndo}
                disabled={undoStack.length === 0}
                aria-label="Undo"
                className="p-1.5 rounded-sm border border-[#B6C4C5] dark:border-[#334045] bg-[#F1EEE7] dark:bg-[#252E33] text-[#1E3340] dark:text-[#E2DED6] disabled:opacity-40 cursor-pointer"
              >
                <Undo2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={handleRedo}
                disabled={redoStack.length === 0}
                aria-label="Redo"
                className="p-1.5 rounded-sm border border-[#B6C4C5] dark:border-[#334045] bg-[#F1EEE7] dark:bg-[#252E33] text-[#1E3340] dark:text-[#E2DED6] disabled:opacity-40 cursor-pointer"
              >
                <Redo2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
                aria-label={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
                aria-pressed={theme === 'dark'}
                className="p-1.5 rounded-sm border border-[#B6C4C5] dark:border-[#334045] bg-[#F1EEE7] dark:bg-[#252E33] text-[#1E3340] dark:text-[#E2DED6] cursor-pointer"
              >
                {theme === 'light' ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5 text-[#D9A46C]" />}
              </button>
            </div>
          </div>

          {/* Right Zone: Presets (Separate Board Swatches), Undo/Redo, Theme Toggle, Review/Export */}
          <div className="flex items-center justify-between sm:justify-end gap-2">
            <div className="hidden sm:flex items-center gap-1">
              <button
                type="button"
                onClick={handleUndo}
                disabled={undoStack.length === 0}
                title="Undo last change"
                className="inline-flex items-center gap-1 px-2 py-1.5 rounded-sm border border-[#B6C4C5] dark:border-[#334045] bg-[#F1EEE7] dark:bg-[#252E33] hover:border-[#0E5B66] dark:hover:border-[#4EA3AD] text-xs font-medium text-[#1E3340] dark:text-[#E2DED6] disabled:opacity-40 cursor-pointer transition-colors"
              >
                <Undo2 className="w-3.5 h-3.5" />
                <span className="hidden xl:inline">Undo</span>
              </button>
              <button
                type="button"
                onClick={handleRedo}
                disabled={redoStack.length === 0}
                title="Redo change"
                className="inline-flex items-center gap-1 px-2 py-1.5 rounded-sm border border-[#B6C4C5] dark:border-[#334045] bg-[#F1EEE7] dark:bg-[#252E33] hover:border-[#0E5B66] dark:hover:border-[#4EA3AD] text-xs font-medium text-[#1E3340] dark:text-[#E2DED6] disabled:opacity-40 cursor-pointer transition-colors"
              >
                <Redo2 className="w-3.5 h-3.5" />
                <span className="hidden xl:inline">Redo</span>
              </button>
            </div>

            {/* Paper Sample Stock Presets (Distinct Separate Buttons) */}
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar max-w-full">
              <button
                type="button"
                aria-pressed={isPremiumGlossActive}
                onClick={() => setPendingPreset('premium_gloss')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-sm border text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  isPremiumGlossActive
                    ? 'bg-[#DCEAEA] dark:bg-[#1A393F] border-[#0E5B66] dark:border-[#4EA3AD] text-[#0E5B66] dark:text-[#E2F0F2] font-semibold'
                    : 'bg-[#F1EEE7] dark:bg-[#222B30] border-[#B6C4C5] dark:border-[#334045] text-[#1E3340] dark:text-[#E2DED6] hover:border-[#0E5B66] dark:hover:border-[#4EA3AD]'
                }`}
              >
                <span className="w-2.5 h-2.5 rounded-[1px] bg-[#FAF8F4] border border-[#9EB0B2]" aria-hidden="true" />
                <span>Premium Gloss</span>
                {isPremiumGlossActive && <Check className="w-3 h-3 shrink-0" aria-hidden="true" />}
              </button>
              <button
                type="button"
                aria-pressed={isKraftEcoActive}
                onClick={() => setPendingPreset('kraft_eco')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-sm border text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  isKraftEcoActive
                    ? 'bg-[#EFE3D2] dark:bg-[#B9824A]/25 border-[#B9824A] text-[#754D22] dark:text-[#D9A46C] font-semibold'
                    : 'bg-[#F1EEE7] dark:bg-[#222B30] border-[#B6C4C5] dark:border-[#334045] text-[#1E3340] dark:text-[#E2DED6] hover:border-[#B9824A] dark:hover:border-[#D9A46C]'
                }`}
              >
                <span className="w-2.5 h-2.5 rounded-[1px] bg-[#C99B6B] border border-[#9E7142]" aria-hidden="true" />
                <span>Kraft Eco</span>
                {isKraftEcoActive && <Check className="w-3 h-3 shrink-0" aria-hidden="true" />}
              </button>
              <button
                type="button"
                aria-pressed={isSleeveActive}
                onClick={() => setPendingPreset('sleeve_promo')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-sm border text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  isSleeveActive
                    ? 'bg-[#DCEAEA] dark:bg-[#1A393F] border-[#0E5B66] dark:border-[#4EA3AD] text-[#0E5B66] dark:text-[#E2F0F2] font-semibold'
                    : 'bg-[#F1EEE7] dark:bg-[#222B30] border-[#B6C4C5] dark:border-[#334045] text-[#1E3340] dark:text-[#E2DED6] hover:border-[#0E5B66] dark:hover:border-[#4EA3AD]'
                }`}
              >
                <span className="w-2.5 h-2.5 rounded-[1px] bg-[#CFCAC0] border border-[#9E998F]" aria-hidden="true" />
                <span>Sleeve Promo</span>
                {isSleeveActive && <Check className="w-3 h-3 shrink-0" aria-hidden="true" />}
              </button>
            </div>

            <button
              type="button"
              onClick={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
              aria-label={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
              aria-pressed={theme === 'dark'}
              className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-sm border border-[#B6C4C5] dark:border-[#334045] bg-[#F1EEE7] dark:bg-[#252E33] hover:border-[#0E5B66] dark:hover:border-[#4EA3AD] text-xs font-medium text-[#1E3340] dark:text-[#E2DED6] whitespace-nowrap shrink-0 cursor-pointer transition-colors"
              title={theme === 'light' ? 'Switch to dark ink theme' : 'Return to paper workbench theme'}
            >
              {theme === 'light' ? (
                <>
                  <Moon className="w-3.5 h-3.5 text-[#5D6E76]" />
                  <span className="hidden lg:inline">Dark</span>
                </>
              ) : (
                <>
                  <Sun className="w-3.5 h-3.5 text-[#D9A46C]" />
                  <span className="hidden lg:inline">Paper</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => goToStep('export')}
              className="hidden lg:inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-sm bg-[#0E5B66] hover:bg-[#176D78] border border-[#09434B] text-xs font-semibold text-[#FAF8F4] whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            >
              <span>Review / Export</span>
            </button>
          </div>
        </div>
      </header>

      {/* UNDO PRESET / FEEDBACK NOTICES */}
      {(presetUndoSnapshot || statusToast) && (
        <div className="border-b border-[#B6C4C5] dark:border-[#334045] bg-[#E4DED3] dark:bg-[#151A1D] px-4 md:px-5 py-2 space-y-2">
          {presetUndoSnapshot && (
            <div className="flex items-center justify-between gap-3 bg-[#DCEAEA] dark:bg-[#1A393F] border border-[#0E5B66]/45 dark:border-[#4EA3AD]/50 rounded-sm px-3.5 py-2 text-xs text-[#1E3340] dark:text-[#E2DED6]">
              <span>
                Applied <strong>{presetUndoSnapshot.label}</strong> preset. Your previous settings can still be restored.
              </span>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleUndoPreset}
                  className="px-2.5 py-1 rounded-sm bg-[#0E5B66] hover:bg-[#176D78] border border-[#09434B] text-[#FAF8F4] font-medium cursor-pointer transition-colors"
                >
                  Undo Preset
                </button>
                <button
                  type="button"
                  onClick={() => setPresetUndoSnapshot(null)}
                  aria-label="Dismiss preset notice"
                  className="p-1 text-[#5D6E76] dark:text-[#9AA4A9] hover:text-[#1E3340] dark:hover:text-[#E2DED6] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}

          {statusToast && (
            <div
              role="status"
              className={`flex items-center justify-between gap-2 rounded-sm px-3.5 py-2 text-xs border ${
                statusToast.type === 'error'
                  ? 'bg-[#F4E3DF] dark:bg-[#B94A3B]/15 border-[#B94A3B]/55 text-[#8F372B] dark:text-[#E5A79C]'
                  : 'bg-[#DCECE6] dark:bg-[#2E6F5B]/15 border-[#2E6F5B]/55 text-[#235747] dark:text-[#E2DED6]'
              }`}
            >
              <span>{statusToast.text}</span>
              <button
                type="button"
                onClick={() => setStatusToast(null)}
                aria-label="Dismiss notification"
                className="text-[#5D6E76] dark:text-[#9AA4A9] hover:text-[#1E3340] dark:hover:text-[#E2DED6] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      )}

      {/* CONNECTED 3-ZONE PACKAGING WORKBENCH */}
      <main className="flex-1 flex flex-col lg:flex-row min-h-0 p-2.5 lg:p-3 gap-2.5 lg:gap-3 bg-[#E4DED3] dark:bg-[#151A1D]">
        {/* 1. LEFT VERTICAL NUMBERED WORKFLOW RAIL (Desktop) */}
        <aside
          aria-label="Packaging workflow rail"
          className="hidden lg:flex lg:w-56 xl:w-60 shrink-0 flex-col justify-between bg-[#F8F6F1] dark:bg-[#1E2529] border border-[#B6C4C5] dark:border-[#334045] rounded-sm overflow-hidden"
        >
          <div>
            <div className="px-4 py-2.5 border-b border-[#B6C4C5] dark:border-[#334045] flex items-center justify-between">
              <span className="text-xs font-semibold text-[#1E3340] dark:text-[#E2DED6]">
                Workflow Stages
              </span>
              <span className="text-[11px] font-mono text-[#4E7083] dark:text-[#89ACBF] tabular-nums">
                {currentStepIndex + 1}/{WORKFLOW_STEPS.length}
              </span>
            </div>

            <div className="divide-y divide-[#B6C4C5]/75 dark:divide-[#334045]/75" role="tablist" aria-orientation="vertical">
              {WORKFLOW_STEPS.map((step, idx) => {
                const isCurrent = activeStep === step.id;
                const isDone = stepDoneMap[step.id];
                return (
                  <button
                    key={step.id}
                    type="button"
                    role="tab"
                    aria-selected={isCurrent}
                    onClick={() => goToStep(step.id)}
                    onKeyDown={(e) => handleStepKeyDown(e, idx)}
                    className={`w-full px-4 py-3 text-left flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                      isCurrent
                        ? 'bg-[#0E5B66] dark:bg-[#1A393F] text-[#FAF8F4] font-semibold'
                        : 'bg-[#F8F6F1] dark:bg-[#1E2529] text-[#1E3340] dark:text-[#E2DED6] hover:bg-[#F1EEE7] dark:hover:bg-[#252E33]'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`font-mono text-[11px] tabular-nums shrink-0 ${
                          isCurrent
                            ? 'text-[#FAF8F4] font-bold'
                            : 'text-[#4E7083] dark:text-[#89ACBF]'
                        }`}
                      >
                        {step.num}.
                      </span>
                      <span className="text-xs truncate">{step.label}</span>
                    </span>
                    <span
                      className={`text-[10px] font-mono shrink-0 inline-flex items-center gap-1 ${
                        isCurrent
                          ? 'text-[#FAF8F4]'
                          : isDone
                          ? 'text-[#235747] dark:text-[#6EB59E]'
                          : 'text-[#5D6E76] dark:text-[#9AA4A9]'
                      }`}
                    >
                      {isCurrent ? (
                        'Active'
                      ) : isDone ? (
                        <>
                          <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                          <span>Done</span>
                        </>
                      ) : (
                        '—'
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Connected Readiness Ledger inside Rail (zero pill badges) */}
          <div className="border-t border-[#B6C4C5] dark:border-[#334045] bg-[#F1EEE7] dark:bg-[#192024] p-4 space-y-2.5">
            <div className="text-xs font-semibold text-[#1E3340] dark:text-[#E2DED6]">
              Readiness Ledger
            </div>
            <div className="space-y-1.5 text-[11px]" aria-label="Workspace readiness summary">
              <button
                type="button"
                onClick={() => goToStep('structure')}
                className="w-full flex items-center justify-between py-1 border-b border-dashed border-[#B6C4C5] dark:border-[#334045] text-left cursor-pointer bg-transparent"
              >
                <span className="text-[#5D6E76] dark:text-[#9AA4A9]">Geometry</span>
                <span
                  className={`font-mono font-medium inline-flex items-center gap-1 ${
                    isGeometryValid
                      ? 'text-[#235747] dark:text-[#6EB59E]'
                      : 'text-[#8F372B] dark:text-[#E5A79C]'
                  }`}
                >
                  {isGeometryValid ? (
                    <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                  ) : (
                    <AlertTriangle className="w-3 h-3" aria-hidden="true" />
                  )}
                  <span>{isGeometryValid ? 'Valid' : `${errorWarnings.length} errors`}</span>
                </span>
              </button>

              <button
                type="button"
                onClick={() => goToStep('variants')}
                className="w-full flex items-center justify-between py-1 border-b border-dashed border-[#B6C4C5] dark:border-[#334045] text-left cursor-pointer bg-transparent"
              >
                <span className="text-[#5D6E76] dark:text-[#9AA4A9]">Variants</span>
                <span
                  className={`font-mono tabular-nums font-medium inline-flex items-center gap-1 ${
                    allVariantsAssigned
                      ? 'text-[#235747] dark:text-[#6EB59E]'
                      : 'text-[#754D22] dark:text-[#D9A46C]'
                  }`}
                >
                  {allVariantsAssigned ? (
                    <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                  ) : (
                    <AlertTriangle className="w-3 h-3" aria-hidden="true" />
                  )}
                  <span>{assignedVariantsCount}/{requiredCount}</span>
                </span>
              </button>

              <button
                type="button"
                onClick={() => goToStep('export')}
                className="w-full flex items-center justify-between py-1 border-b border-dashed border-[#B6C4C5] dark:border-[#334045] text-left cursor-pointer bg-transparent"
              >
                <span className="text-[#5D6E76] dark:text-[#9AA4A9]">Approval draft</span>
                <span className="font-mono tabular-nums text-[#1E3340] dark:text-[#E2DED6] font-medium">
                  {recordedApprovalsCount}/3
                </span>
              </button>

              <div className="pt-1 text-[10px] font-mono text-[#4E7083] dark:text-[#89ACBF]">
                {isProductionReady
                  ? 'Ready for production export'
                  : missingVariantsCount > 0
                  ? `${missingVariantsCount} variants missing`
                  : 'Draft mode active'}
              </div>
            </div>
          </div>
        </aside>

        {/* 2. CENTER DOMINANT 2D / 3D PACKAGING CANVAS */}
        <section className="flex-1 min-w-0 flex flex-col bg-[#F8F6F1] dark:bg-[#1E2529] border border-[#B6C4C5] dark:border-[#334045] rounded-sm overflow-hidden">
          {/* Canvas Mode Switcher Bar */}
          <div className="px-4 py-2 bg-[#F8F6F1] dark:bg-[#1E2529] border-b border-[#B6C4C5] dark:border-[#334045] flex items-center justify-between gap-3">
            <div className="flex items-center gap-1.5">
              <button
                id="tab-btn-dieline"
                type="button"
                aria-pressed={activeViewport === 'die_line'}
                onClick={() => setActiveViewport('die_line')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm border text-xs font-medium cursor-pointer transition-colors ${
                  activeViewport === 'die_line'
                    ? 'bg-[#0E5B66] dark:bg-[#1A393F] border-[#0E5B66] dark:border-[#4EA3AD] text-[#FAF8F4] font-semibold'
                    : 'bg-[#F1EEE7] dark:bg-[#222B30] border-[#B6C4C5] dark:border-[#334045] text-[#1E3340] dark:text-[#E2DED6] hover:border-[#0E5B66] dark:hover:border-[#4EA3AD]'
                }`}
              >
                <Sliders
                  className={`w-3.5 h-3.5 ${
                    activeViewport === 'die_line' ? 'text-[#FAF8F4]' : 'text-[#0E5B66] dark:text-[#4EA3AD]'
                  }`}
                />
                <span>2D Blueprint</span>
                {activeViewport === 'die_line' && <Check className="w-3 h-3 shrink-0" aria-hidden="true" />}
              </button>

              <button
                id="tab-btn-3d"
                type="button"
                aria-pressed={activeViewport === '3d_prev'}
                onClick={() => setActiveViewport('3d_prev')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm border text-xs font-medium cursor-pointer transition-colors ${
                  activeViewport === '3d_prev'
                    ? 'bg-[#0E5B66] dark:bg-[#1A393F] border-[#0E5B66] dark:border-[#4EA3AD] text-[#FAF8F4] font-semibold'
                    : 'bg-[#F1EEE7] dark:bg-[#222B30] border-[#B6C4C5] dark:border-[#334045] text-[#1E3340] dark:text-[#E2DED6] hover:border-[#0E5B66] dark:hover:border-[#4EA3AD]'
                }`}
              >
                <Layers
                  className={`w-3.5 h-3.5 ${
                    activeViewport === '3d_prev' ? 'text-[#FAF8F4]' : 'text-[#0E5B66] dark:text-[#4EA3AD]'
                  }`}
                />
                <span>3D Preview</span>
                {activeViewport === '3d_prev' && <Check className="w-3 h-3 shrink-0" aria-hidden="true" />}
              </button>
            </div>

            <div className="hidden sm:flex items-center gap-2 text-xs font-mono text-[#4E7083] dark:text-[#89ACBF] tabular-nums">
              <span>{specs.packLayout}</span>
              <span aria-hidden="true">·</span>
              <span>
                {formatNum(specs.cartonLength)}×{formatNum(specs.cartonWidth)}×{formatNum(specs.cartonHeight)} cm
              </span>
            </div>
          </div>

          {/* Dominant Packaging Canvas Stage */}
          <div className="flex-1 min-h-[450px] lg:min-h-[540px] flex flex-col">
            {activeViewport === 'die_line' ? (
              <PackagingDielineSVG specs={specs} theme={theme} />
            ) : (
              <CansAssortmentPreview
                specs={specs}
                theme={theme}
                onSelectVariants={(variantId) => {
                  setFocusedVariantId(variantId || null);
                  goToStep('variants');
                  if (variantId) {
                    setTimeout(() => document.getElementById(`var-name-${variantId}`)?.focus(), 60);
                  }
                }}
                onSelectArtwork={(variantId) => {
                  if (variantId) setSelectedArtworkTargetId(variantId);
                  goToStep('artwork');
                }}
              />
            )}
          </div>

          {/* Connected Manufacturing Preflight Rules Strip (no separate dashboard card) */}
          <div className="bg-[#F8F6F1] dark:bg-[#1E2529] border-t border-[#B6C4C5] dark:border-[#334045] px-4 py-2.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#1E3340] dark:text-[#E2DED6]">
                {warnings.length === 0 ? (
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#2E6F5B] dark:text-[#6EB59E]" />
                ) : (
                  <AlertTriangle
                    className={`w-3.5 h-3.5 ${
                      errorWarnings.length > 0 ? 'text-[#B94A3B] dark:text-[#E5A79C]' : 'text-[#B9824A] dark:text-[#D9A46C]'
                    }`}
                  />
                )}
                <span>Manufacturing Tolerance Checks ({warnings.length})</span>
              </div>
              <span
                className={`text-[11px] font-mono ${
                  warnings.length === 0
                    ? 'text-[#235747] dark:text-[#6EB59E]'
                    : errorWarnings.length > 0
                    ? 'text-[#8F372B] dark:text-[#E5A79C]'
                    : 'text-[#754D22] dark:text-[#D9A46C]'
                }`}
              >
                {warnings.length === 0
                  ? 'All rules passed'
                  : errorWarnings.length > 0
                  ? `${errorWarnings.length} critical`
                  : `${warnings.length} advisory`}
              </span>
            </div>

            {warnings.length === 0 ? (
              <p className="text-xs text-[#5D6E76] dark:text-[#9AA4A9]">
                Canister clearance, glue flap, caliper tolerances, and artwork boundaries satisfy folding rules.
              </p>
            ) : (
              <div className="border border-[#B6C4C5] dark:border-[#334045] rounded-sm divide-y divide-[#B6C4C5] dark:divide-[#334045] max-h-36 overflow-y-auto bg-[#F1EEE7] dark:bg-[#252E33]">
                {warnings.map((w) => (
                  <div key={w.id} className="px-3 py-2 text-xs flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="font-semibold text-[#1E3340] dark:text-[#E2DED6]">{w.title}</div>
                      <p className="text-[#5D6E76] dark:text-[#9AA4A9] mt-0.5 leading-snug">{w.message}</p>
                    </div>
                    <span
                      className={`text-[10px] font-mono shrink-0 inline-flex items-center gap-1 ${
                        w.severity === 'error'
                          ? 'text-[#8F372B] dark:text-[#E5A79C]'
                          : 'text-[#754D22] dark:text-[#D9A46C]'
                      }`}
                    >
                      <AlertTriangle className="w-3 h-3" aria-hidden="true" />
                      <span>{w.severity === 'error' ? 'Critical' : 'Advisory'}</span>
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* 3. RIGHT CONTEXTUAL PROPERTIES INSPECTOR */}
        <aside
          aria-label="Contextual properties inspector"
          className="w-full lg:w-[370px] xl:w-[410px] shrink-0 bg-[#F1EEE7] dark:bg-[#1A2125] border border-[#B6C4C5] dark:border-[#334045] rounded-sm overflow-hidden flex flex-col justify-between"
        >
          {/* Desktop Inspector */}
          <div className="hidden lg:flex flex-col flex-1 min-h-0">
            <div className="px-4 py-2.5 bg-[#F8F6F1] dark:bg-[#1E2529] border-b border-[#B6C4C5] dark:border-[#334045] flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[#1E3340] dark:text-[#E2DED6]">
                {currentStepMeta.editorialTitle}
              </h2>
              <span className="text-[11px] font-mono text-[#4E7083] dark:text-[#89ACBF]">
                Inspector
              </span>
            </div>

            <div className="flex-1 overflow-y-auto p-4">
              {renderStepContent(activeStep)}
            </div>

            {/* Inspector Footer Stepper */}
            <div className="border-t border-[#B6C4C5] dark:border-[#334045] px-4 py-3 flex items-center justify-between gap-2 bg-[#EAE4D9] dark:bg-[#192024]">
              <button
                type="button"
                disabled={currentStepIndex === 0}
                onClick={() => goToStep(WORKFLOW_STEPS[Math.max(0, currentStepIndex - 1)].id)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm border border-[#B6C4C5] dark:border-[#334045] bg-[#F8F6F1] dark:bg-[#252E33] hover:border-[#0E5B66] dark:hover:border-[#4EA3AD] text-xs font-medium text-[#1E3340] dark:text-[#E2DED6] disabled:opacity-40 cursor-pointer transition-colors"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Previous</span>
              </button>

              <span className="text-[11px] font-mono text-[#465760] dark:text-[#9AA4A9] tabular-nums">
                {currentStepIndex + 1} / {WORKFLOW_STEPS.length}
              </span>

              {currentStepIndex < WORKFLOW_STEPS.length - 1 ? (
                <button
                  type="button"
                  onClick={() => goToStep(WORKFLOW_STEPS[currentStepIndex + 1].id)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-sm bg-[#0E5B66] hover:bg-[#176D78] border border-[#09434B] text-xs font-semibold text-[#FAF8F4] cursor-pointer transition-colors"
                >
                  <span>Next: {WORKFLOW_STEPS[currentStepIndex + 1].shortLabel}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              ) : (
                <span className="text-xs font-medium text-[#235747] dark:text-[#6EB59E] inline-flex items-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>Final Stage</span>
                </span>
              )}
            </div>
          </div>

          {/* Mobile Accordion Inspector */}
          <div className="flex lg:hidden flex-col divide-y divide-[#B6C4C5] dark:divide-[#334045]">
            {WORKFLOW_STEPS.map((step) => {
              const isOpen = mobileOpenStep === step.id;
              return (
                <div key={step.id} className="bg-[#F8F6F1] dark:bg-[#1E2529]">
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => {
                      setMobileOpenStep(step.id);
                      setActiveStep(step.id);
                    }}
                    className="w-full flex items-center justify-between px-4 py-3 text-left text-sm font-medium text-[#1E3340] dark:text-[#E2DED6] cursor-pointer bg-transparent border-0"
                  >
                    <span className="flex items-center gap-2.5">
                      <span className="font-mono text-xs text-[#4E7083] dark:text-[#89ACBF] font-semibold">
                        {step.num}.
                      </span>
                      <span>{step.label}</span>
                    </span>
                    {isOpen ? (
                      <ChevronUp className="w-4 h-4 text-[#0E5B66] dark:text-[#4EA3AD]" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-[#5D6E76] dark:text-[#9AA4A9]" />
                    )}
                  </button>
                  {isOpen && (
                    <div className="px-4 pb-4 pt-2 border-t border-[#B6C4C5] dark:border-[#334045] bg-[#F1EEE7] dark:bg-[#1A2125]">
                      {renderStepContent(step.id)}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </aside>
      </main>

      {/* 4. COMPACT BOM & PRODUCTION EXPORT TRAY */}
      <section
        aria-label="Bill of materials and quick export tray"
        className="bg-[#EAE4D9] dark:bg-[#192024] border-t-2 border-[#9EB0B2] dark:border-[#3E4E54]"
      >
        {/* Integrated Measurement Strip (zero metric cards) */}
        <div className="grid grid-cols-2 lg:grid-cols-6 divide-y lg:divide-y-0 lg:divide-x divide-[#B6C4C5] dark:divide-[#334045]">
          <div className="px-4 py-2.5">
            <div className="text-[11px] text-[#465760] dark:text-[#9AA4A9]">Board Blank Area</div>
            <div className="text-sm font-mono tabular-nums font-semibold text-[#1E3340] dark:text-[#E2DED6] mt-0.5">
              {formatNum(cost.areaSqM, 4)} m²
            </div>
          </div>

          <div className="px-4 py-2.5">
            <div className="text-[11px] text-[#465760] dark:text-[#9AA4A9]">Quoted Unit Cost</div>
            <div className="text-sm font-mono tabular-nums font-semibold text-[#0E5B66] dark:text-[#4EA3AD] mt-0.5">
              ~{formatCurrency(cost.quotedPricePerUnitUsd, cost.currency, 2)}
            </div>
          </div>

          <div className="px-4 py-2.5">
            <div className="text-[11px] text-[#465760] dark:text-[#9AA4A9]">
              Batch Total ({specs.costSettings.orderQuantity.toLocaleString()})
            </div>
            <div className="text-sm font-mono tabular-nums font-semibold text-[#1E3340] dark:text-[#E2DED6] mt-0.5">
              ~{formatCurrency(cost.totalOrderQuotedUsd, cost.currency, 0)}
            </div>
          </div>

          <div className="px-4 py-2.5">
            <div className="text-[11px] text-[#465760] dark:text-[#9AA4A9]">Filled Pack Weight</div>
            <div className="text-sm font-mono tabular-nums font-semibold text-[#1E3340] dark:text-[#E2DED6] mt-0.5">
              ~{formatNum(cost.filledPackWeightKg, 2)} kg
            </div>
          </div>

          {/* Quick Production Export Tray Actions */}
          <div className="col-span-2 px-4 py-2.5 flex flex-wrap items-center justify-between lg:justify-end gap-1.5 bg-[#E4DED3] dark:bg-[#151A1D]">
            <button
              type="button"
              onClick={() => {
                if (!isGeometryValid) {
                  goToStep('structure');
                  showToast(
                    `Resolve ${errorWarnings.length} critical geometry ${
                      errorWarnings.length === 1 ? 'error' : 'errors'
                    } before exporting.`,
                    'error',
                  );
                  return;
                }
                if (!allApprovalsRecorded) {
                  goToStep('export');
                  showToast('Record all 3 local sign-offs in Export to unlock PDF.', 'error');
                  return;
                }
                handleExportPDF();
              }}
              className={`px-3 py-1.5 rounded-sm text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                allApprovalsRecorded && isGeometryValid
                  ? 'bg-[#0E5B66] hover:bg-[#176D78] border border-[#09434B] text-[#FAF8F4]'
                  : 'bg-[#F8F6F1] dark:bg-[#252E33] border border-[#B6C4C5] dark:border-[#334045] text-[#465760] dark:text-[#9AA4A9] hover:border-[#0E5B66]'
              }`}
              title={
                !isGeometryValid
                  ? `Blocked by ${errorWarnings.length} critical geometry ${
                      errorWarnings.length === 1 ? 'error' : 'errors'
                    } in step 02`
                  : allApprovalsRecorded
                  ? isProductionReady
                    ? 'Download Production 2-page PDF'
                    : 'Download Draft 2-page PDF'
                  : 'Requires 3/3 local approvals recorded in step 07'
              }
            >
              {allApprovalsRecorded && isGeometryValid ? (
                <FileDown className="w-3.5 h-3.5" />
              ) : (
                <Lock className="w-3.5 h-3.5" />
              )}
              <span>
                {allApprovalsRecorded && isGeometryValid && !isProductionReady ? 'Draft PDF' : 'PDF Spec'}
              </span>
            </button>

            <button
              type="button"
              disabled={!isGeometryValid}
              onClick={handleExportSVG}
              title={!isGeometryValid ? 'Blocked by critical geometry errors in step 02' : undefined}
              className="px-2.5 py-1.5 rounded-sm border border-[#B6C4C5] dark:border-[#334045] bg-[#F8F6F1] dark:bg-[#252E33] hover:border-[#0E5B66] dark:hover:border-[#4EA3AD] text-xs font-medium text-[#1E3340] dark:text-[#E2DED6] inline-flex items-center gap-1 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:border-[#B6C4C5] dark:disabled:hover:border-[#334045] transition-colors"
            >
              <Download className="w-3.5 h-3.5 text-[#0E5B66] dark:text-[#4EA3AD]" />
              <span>SVG</span>
            </button>

            <button
              type="button"
              disabled={!isGeometryValid}
              onClick={handleExportDXF}
              title={!isGeometryValid ? 'Blocked by critical geometry errors in step 02' : undefined}
              className="px-2.5 py-1.5 rounded-sm border border-[#B6C4C5] dark:border-[#334045] bg-[#F8F6F1] dark:bg-[#252E33] hover:border-[#0E5B66] dark:hover:border-[#4EA3AD] text-xs font-medium text-[#1E3340] dark:text-[#E2DED6] inline-flex items-center gap-1 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:border-[#B6C4C5] dark:disabled:hover:border-[#334045] transition-colors"
            >
              <FileCode className="w-3.5 h-3.5 text-[#4E7083] dark:text-[#89ACBF]" />
              <span>DXF</span>
            </button>

            <button
              type="button"
              disabled={!isGeometryValid}
              onClick={handleExportCSV}
              title={!isGeometryValid ? 'Blocked by critical geometry errors in step 02' : undefined}
              className="px-2.5 py-1.5 rounded-sm border border-[#B6C4C5] dark:border-[#334045] bg-[#F8F6F1] dark:bg-[#252E33] hover:border-[#0E5B66] dark:hover:border-[#4EA3AD] text-xs font-medium text-[#1E3340] dark:text-[#E2DED6] inline-flex items-center gap-1 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:border-[#B6C4C5] dark:disabled:hover:border-[#334045] transition-colors"
            >
              <Table className="w-3.5 h-3.5 text-[#2E6F5B] dark:text-[#6EB59E]" />
              <span>CSV</span>
            </button>

            <button
              type="button"
              disabled={isZipExporting || !isGeometryValid}
              onClick={handleZipBundle}
              title={!isGeometryValid ? 'Blocked by critical geometry errors in step 02' : undefined}
              className="px-2.5 py-1.5 rounded-sm border border-[#B6C4C5] dark:border-[#334045] bg-[#F8F6F1] dark:bg-[#252E33] hover:border-[#0E5B66] dark:hover:border-[#4EA3AD] text-xs font-medium text-[#1E3340] dark:text-[#E2DED6] inline-flex items-center gap-1 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:border-[#B6C4C5] dark:disabled:hover:border-[#334045] transition-colors"
            >
              <Archive className="w-3.5 h-3.5 text-[#0E5B66] dark:text-[#4EA3AD]" />
              <span>{isZipExporting ? 'ZIP…' : 'ZIP'}</span>
            </button>
          </div>
        </div>

        {/* Collapsible Production Notes, Business & Settings (Developer Mode hidden by default) */}
        <FooterBusinessPanel
          bmcUsername={bmcUsername}
          onChangeBmcUsername={(val) => {
            setBmcUsername(val);
            safeStorage.set('packcraft_bmc_user', val);
          }}
          contactEmail={contactEmail}
          onChangeContactEmail={(val) => {
            setContactEmail(val);
            safeStorage.set('packcraft_contact_email', val);
          }}
          socialLink={socialLink}
          onChangeSocialLink={(val) => {
            setSocialLink(val);
            safeStorage.set('packcraft_social_link', val);
          }}
          auditLog={specs.auditLog}
        />
      </section>

      {/* COMPACT MOBILE STICKY ACTION BAR */}
      <div className="fixed bottom-0 inset-x-0 z-30 lg:hidden bg-[#EAE4D9] dark:bg-[#192024] border-t border-[#9EB0B2] dark:border-[#3E4E54] px-4 py-2 flex items-center justify-between gap-3">
        <div className="text-xs font-mono text-[#465760] dark:text-[#9AA4A9] truncate tabular-nums">
          {assignedVariantsCount}/{requiredCount} variants · {recordedApprovalsCount}/3 local
        </div>
        <button
          type="button"
          onClick={() => goToStep('export')}
          className="px-3.5 py-1.5 rounded-sm bg-[#0E5B66] hover:bg-[#176D78] border border-[#09434B] text-xs font-semibold text-[#FAF8F4] shrink-0 cursor-pointer"
        >
          Review / Export
        </button>
      </div>

      {/* PRESET CONFIRMATION MODAL */}
      {pendingPreset && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="preset-modal-title"
          className="fixed inset-0 z-50 bg-[#1E3340]/45 dark:bg-[#101417]/80 flex items-center justify-center p-4"
        >
          <div className="bg-[#F8F6F1] dark:bg-[#252E33] border border-[#B6C4C5] dark:border-[#334045] rounded-sm max-w-md w-full p-5 space-y-4 shadow-lg">
            <h3 id="preset-modal-title" className="text-base font-semibold text-[#1E3340] dark:text-[#E2DED6]">
              Apply {getPresetConfig(pendingPreset).label} Preset?
            </h3>
            <p className="text-xs text-[#5D6E76] dark:text-[#9AA4A9] leading-relaxed">
              This preset will replace the current packaging, material, variant, and note settings. Continue?
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingPreset(null)}
                className="px-3.5 py-2 rounded-sm border border-[#B6C4C5] dark:border-[#334045] bg-[#F1EEE7] dark:bg-[#151A1D] text-xs font-medium text-[#1E3340] dark:text-[#E2DED6] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmPreset}
                className="px-3.5 py-2 rounded-sm bg-[#0E5B66] hover:bg-[#176D78] border border-[#09434B] text-xs font-semibold text-[#FAF8F4] cursor-pointer"
              >
                Continue
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SAVE AS MODAL */}
      {showSaveAsModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="save-as-title"
          className="fixed inset-0 z-50 bg-[#1E3340]/45 dark:bg-[#101417]/80 flex items-center justify-center p-4"
        >
          <form
            onSubmit={handleSaveAsConfirm}
            className="bg-[#F8F6F1] dark:bg-[#252E33] border border-[#B6C4C5] dark:border-[#334045] rounded-sm max-w-md w-full p-5 space-y-4 shadow-lg"
          >
            <h3 id="save-as-title" className="text-base font-semibold text-[#1E3340] dark:text-[#E2DED6]">
              Save Project As
            </h3>
            <div>
              <label htmlFor="input-save-as-name" className="block text-xs text-[#5D6E76] dark:text-[#9AA4A9] mb-1">
                New Project Name
              </label>
              <input
                id="input-save-as-name"
                type="text"
                autoFocus
                required
                value={saveAsName}
                onChange={(e) => setSaveAsName(e.target.value)}
                className="w-full bg-[#F1EEE7] dark:bg-[#1E2529] border border-[#B6C4C5] dark:border-[#334045] text-sm text-[#1E3340] dark:text-[#E2DED6] rounded-sm px-3 py-2 focus:border-[#0E5B66]"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowSaveAsModal(false)}
                className="px-3.5 py-2 rounded-sm border border-[#B6C4C5] dark:border-[#334045] bg-[#F1EEE7] dark:bg-[#151A1D] text-xs font-medium text-[#1E3340] dark:text-[#E2DED6] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-3.5 py-2 rounded-sm bg-[#0E5B66] hover:bg-[#176D78] border border-[#09434B] text-xs font-semibold text-[#FAF8F4] cursor-pointer"
              >
                Save Copy
              </button>
            </div>
          </form>
        </div>
      )}

      {/* RESET CONFIRMATION MODAL */}
      {showResetModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="reset-modal-title"
          className="fixed inset-0 z-50 bg-[#1E3340]/45 dark:bg-[#101417]/80 flex items-center justify-center p-4"
        >
          <div className="bg-[#F8F6F1] dark:bg-[#252E33] border border-[#B94A3B]/60 rounded-sm max-w-md w-full p-5 space-y-4 shadow-lg">
            <h3 id="reset-modal-title" className="text-base font-semibold text-[#1E3340] dark:text-[#E2DED6]">
              Reset Project to Factory Baseline?
            </h3>
            <p className="text-xs text-[#5D6E76] dark:text-[#9AA4A9] leading-relaxed">
              This will restore all dimensions, materials, variants, and approval draft fields to the standard 0.5L factory specification.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowResetModal(false)}
                className="px-3.5 py-2 rounded-sm border border-[#B6C4C5] dark:border-[#334045] bg-[#F1EEE7] dark:bg-[#151A1D] text-xs font-medium text-[#1E3340] dark:text-[#E2DED6] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleResetConfirm}
                className="px-3.5 py-2 rounded-sm bg-[#B94A3B] hover:bg-[#9E3D30] text-xs font-semibold text-[#FAF8F4] cursor-pointer"
              >
                Reset Specifications
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
