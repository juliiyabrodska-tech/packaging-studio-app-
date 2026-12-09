import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Briefcase,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  ExternalLink,
  FileCode,
  FileDown,
  FileImage,
  FileJson,
  FilePlus2,
  FolderOpen,
  Info,
  Layers,
  Lock,
  Mail,
  Moon,
  Redo2,
  RotateCcw,
  Save,
  Send,
  Settings,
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
import { generateSpecsPDFChecklist, exportSpecsToCSV, createSpecsPDFDocument } from './utils/pdfGenerator';
import {
  exportDielineDXF,
  exportDielineSVG,
  exportPreviewImage,
  exportProjectJSON,
  exportProjectZip,
} from './utils/exporters';
import {
  CURRENCY_RATES,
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
};

const NOTES_MIGRATION_MAP: Record<string, string> = {
  'Промо-упаковка для презентації літньої лінійки напоїв у торгових мережах. Матова ламінація, висічені отвори для пальців.':
    'Lightweight promo sleeve wrap for store introductions.',
};

function sanitizeLoadedSpecs(raw: Partial<PackagingSpecs>): PackagingSpecs {
  const merged: PackagingSpecs = {
    ...INITIAL_SPECS,
    ...raw,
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
        return {
          ...v,
          colorHex: normalizedHex,
          name: cleanFlavor(v.name, DEFAULT_VARIANTS[idx]?.name ?? ''),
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
    cartonLength: roundNum(merged.cartonLength, 2),
    cartonWidth: roundNum(merged.cartonWidth, 2),
    cartonHeight: roundNum(merged.cartonHeight, 2),
    thicknessMm: roundNum(thicknessNum, 2),
    variants,
    approvals,
    notes: cleanNotes,
  });
}

function getPresetConfig(key: PresetKey): {
  label: string;
  patch: Partial<PackagingSpecs>;
  variantNames: string[];
  variantColors: string[];
} {
  switch (key) {
    case 'premium_gloss':
      return {
        label: 'Premium Gloss',
        patch: {
          packagingType: 'closed_box_2x2',
          outerMaterial: 'solid_sulfate',
          materialWeight: '400 g/m²',
          materialThickness: '0.62 mm',
          thicknessMm: 0.62,
          printingMethod: 'offset',
          coatingOption: 'gloss',
          colorsCount: 6,
          glueFlapWidth: 1.8,
          bleedMm: 3.0,
          toleranceMm: 2.0,
          reinforcedBottom: true,
          fingerHoles: true,
          flavorDividers: true,
          moistureBarrier: true,
          tearPerforation: true,
        },
        variantNames: ['Imperial Reserve', 'Velvet Gold Stout', 'Crystal Ion Tonic', 'Midnight Botanical'],
        variantColors: ['#1A2E3B', '#D4AF37', '#4EA3AD', '#0B2545'],
      };
    case 'kraft_eco':
      return {
        label: 'Kraft Eco',
        patch: {
          packagingType: 'basket_handle',
          outerMaterial: 'pure_kraft',
          materialWeight: '380 g/m²',
          materialThickness: '0.58 mm',
          thicknessMm: 0.58,
          printingMethod: 'flexo',
          coatingOption: 'matte',
          colorsCount: 2,
          glueFlapWidth: 1.5,
          bleedMm: 2.5,
          toleranceMm: 2.5,
          reinforcedBottom: true,
          fingerHoles: true,
          flavorDividers: false,
          moistureBarrier: false,
          tearPerforation: true,
        },
        variantNames: ['Organic Honey Ale', 'Wild Blackberry Root', 'Ginger Botanical Brew', 'Heritage Cider'],
        variantColors: ['#C99B6B', '#8F372B', '#3F7D6A', '#754D22'],
      };
    case 'sleeve_promo':
      return {
        label: 'Sleeve Promo',
        patch: {
          packagingType: 'sleeve_pack',
          outerMaterial: 'recyclable_gd2',
          materialWeight: '320 g/m²',
          materialThickness: '0.45 mm',
          thicknessMm: 0.45,
          printingMethod: 'digital',
          coatingOption: 'soft_touch',
          colorsCount: 4,
          glueFlapWidth: 1.4,
          bleedMm: 2.0,
          toleranceMm: 1.5,
          reinforcedBottom: false,
          fingerHoles: false,
          flavorDividers: false,
          moistureBarrier: false,
          tearPerforation: true,
        },
        variantNames: ['Summer Fizz Zero', 'Citrus Splash Mint', 'Berry Breeze Tonic', 'Tropical Cascade'],
        variantColors: ['#3DDC97', '#E5A79C', '#89ACBF', '#B97A3D'],
      };
  }
}

export function App() {
  const [activeTab, setActiveTab] = useState<'studio' | 'about'>('studio');
  const [activeStep, setActiveStep] = useState<WorkflowStep>('project');
  const [activeViewport, setActiveViewport] = useState<'2d_dieline' | '3d_prev'>('3d_prev');
  const [isOverrideEnabled, setIsOverrideEnabled] = useState(false);

  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    return (localStorage.getItem('packcraft_theme') as 'light' | 'dark') || 'light';
  });

  useEffect(() => {
    localStorage.setItem('packcraft_theme', theme);
    if (theme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [theme]);

  const [specs, setSpecs] = useState<PackagingSpecs>(() => {
    const saved = localStorage.getItem(STORAGE_ACTIVE_KEY);
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        return sanitizeLoadedSpecs(parsed);
      } catch {
        // Fallback
      }
    }
    return INITIAL_SPECS;
  });

  const [saveStatus, setSaveStatus] = useState<'saved' | 'saving'>('saved');

  useEffect(() => {
    setSaveStatus('saving');
    const timer = setTimeout(() => {
      localStorage.setItem(STORAGE_ACTIVE_KEY, JSON.stringify(specs));
      setSaveStatus('saved');
    }, 350);
    return () => clearTimeout(timer);
  }, [specs]);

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
    () => localStorage.getItem('packcraft_bmc_user') || ''
  );
  const [contactEmail, setContactEmail] = useState(
    () => localStorage.getItem('packcraft_contact_email') || ''
  );
  const [socialLink, setSocialLink] = useState(
    () => localStorage.getItem('packcraft_social_link') || ''
  );

  const showToast = (text: string, type: 'info' | 'error' = 'info') => {
    setStatusToast({ text, type });
  };

  useEffect(() => {
    if (!statusToast) return;
    const t = setTimeout(() => setStatusToast(null), 4000);
    return () => clearTimeout(t);
  }, [statusToast]);

  const applySpecsUpdate = (
    updater: (prev: PackagingSpecs) => PackagingSpecs,
    options?: { skipHistory?: boolean; forceOverrideOff?: boolean }
  ) => {
    setSpecs((prev) => {
      if (!options?.skipHistory) {
        setUndoStack((u) => [...u.slice(-24), prev]);
        setRedoStack([]);
      }
      const updated = updater(prev);
      const forcedOff = options?.forceOverrideOff ? false : isOverrideEnabled;
      if (!forcedOff) {
        const autoDims = computeAutoDimensions({
          packLayout: updated.packLayout,
          canDiameter: updated.canDiameter,
          canHeight: updated.canHeight,
          toleranceMm: updated.toleranceMm,
          thicknessMm: updated.thicknessMm,
        });
        return {
          ...updated,
          ...autoDims,
        };
      }
      return updated;
    });
  };

  const bumpConfigVersion = () => {
    applySpecsUpdate((prev) => {
      const parts = (prev.configVersion || 'v1.0').replace('v', '').split('.');
      const maj = parseInt(parts[0], 10) || 1;
      const min = (parseInt(parts[1], 10) || 0) + 1;
      const nextVer = `v${maj}.${min}`;
      const log: AuditLogEntry = {
        id: `log-${Date.now()}`,
        timestamp: new Date().toISOString(),
        actor: 'User',
        action: `Bumped version to ${nextVer}`,
        version: nextVer,
      };
      return {
        ...prev,
        configVersion: nextVer,
        lastSavedAt: new Date().toISOString(),
        auditLog: [log, ...prev.auditLog.slice(0, 29)],
      };
    });
    showToast('Configuration version bumped.');
  };

  const handleLayoutChange = (layout: PackLayout) => {
    const { count: required } = LAYOUT_CONFIG[layout] || LAYOUT_CONFIG['2x2'];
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
        const updated = { ...item, ...patch };
        if (updated.status === 'Approved' && !updated.date?.trim()) {
          updated.date = new Date().toISOString().slice(0, 10);
        }
        return updated;
      });
      const log: AuditLogEntry = {
        id: `log-${Date.now()}`,
        timestamp: new Date().toISOString(),
        actor: 'User',
        action: `Updated local sign-off for ${id}`,
        version: prev.configVersion,
      };
      return {
        ...prev,
        approvals: nextApprovals,
        auditLog: [log, ...prev.auditLog.slice(0, 29)],
      };
    });
  };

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

  const recordedApprovalsCount = specs.approvals.filter(
    (a) => a.status === 'Approved' && Boolean(a.personName?.trim())
  ).length;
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
  const missingApprovals = specs.approvals.filter((a) => a.status !== 'Approved' || !a.personName?.trim());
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
    showToast(`Applied "${cfg.label}" configuration preset.`);
  };

  const handleUndoPreset = () => {
    if (!presetUndoSnapshot) return;
    setSpecs(presetUndoSnapshot.specs);
    setPresetUndoSnapshot(null);
    showToast('Restored state before preset.');
  };

  const handleExportPDF = () => {
    try {
      const doc = createSpecsPDFDocument(specs);
      const pdfBlob = doc.output('blob');
      const url = URL.createObjectURL(pdfBlob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `packcraft-${specs.projectId || specs.packagingType}-spec.pdf`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      showToast('Generated & downloaded Production 2-page PDF specification sheet.');
    } catch (err) {
      console.error(err);
      showToast('Failed to generate PDF specification sheet.', 'error');
    }
  };

  const handleExportSVG = () => {
    try {
      exportDielineSVG(specs);
      showToast('Exported 2D CAD Dieline SVG.');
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
      showToast('Exported Bill of Materials CSV.');
    } catch {
      showToast('Failed to export CSV.', 'error');
    }
  };

  const handleExportJSON = () => {
    try {
      exportProjectJSON(specs);
      showToast('Exported project state JSON.');
    } catch {
      showToast('Failed to export JSON.', 'error');
    }
  };

  const handleExportPreviewImage = async (format: 'png' | 'jpeg') => {
    try {
      await exportPreviewImage(specs, format);
      showToast(`Exported 3D assembly preview snapshot (${format.toUpperCase()}).`);
    } catch {
      showToast('Failed to export preview snapshot.', 'error');
    }
  };

  const handleZipBundle = async () => {
    setIsZipExporting(true);
    try {
      await exportProjectZip(specs);
      showToast('Generated & downloaded complete production zip bundle.');
    } catch {
      showToast('Failed to generate zip bundle.', 'error');
    } finally {
      setIsZipExporting(false);
    }
  };

  const handleNewProject = () => {
    setSpecs(INITIAL_SPECS);
    setUndoStack([]);
    setRedoStack([]);
    showToast('Created new project workspace.');
  };

  const handleSaveProjectAs = () => {
    const name = saveAsName.trim();
    if (!name) return;
    const pid = `PC-${new Date().getFullYear()}-${Math.floor(10 + Math.random() * 90)}X`;
    applySpecsUpdate((prev) => ({
      ...prev,
      projectId: pid,
      projectName: name,
      lastSavedAt: new Date().toISOString(),
    }));
    setShowSaveAsModal(false);
    setSaveAsName('');
    showToast(`Project saved as "${name}" (${pid}).`);
  };

  const handleImportJsonFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const text = evt.target?.result as string;
        const parsed = JSON.parse(text);
        const sanitized = sanitizeLoadedSpecs(parsed);
        setSpecs(sanitized);
        setUndoStack([]);
        setRedoStack([]);
        showToast('Successfully imported project specification JSON.');
      } catch {
        showToast('Invalid JSON file format.', 'error');
      }
    };
    reader.readAsText(file);
    if (jsonImportRef.current) {
      jsonImportRef.current.value = '';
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
    setActiveTab('studio');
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
              className="px-2.5 py-1 rounded-sm border border-[#B6C4C5] dark:border-[#334045] bg-[#F8F6F1] dark:bg-[#252E33] hover:border-[#0B2545] dark:hover:border-[#3DDC97] text-xs font-mono text-[#1E3340] dark:text-[#E2DED6] shrink-0 cursor-pointer transition-colors"
              title="Increment configuration version"
            >
              {specs.configVersion || 'v1.0'} ↑
            </button>
          </div>

          <div className="space-y-3">
            <div>
              <label htmlFor="input-project-name" className="block text-xs font-medium text-[#1E3340] dark:text-[#E2DED6] mb-1">
                Project Title
              </label>
              <input
                id="input-project-name"
                type="text"
                value={specs.projectName}
                onChange={(e) => {
                  const val = e.target.value;
                  applySpecsUpdate((p) => ({ ...p, projectName: val }));
                }}
                className="w-full bg-[#F8F6F1] dark:bg-[#252E33] border border-[#B6C4C5] dark:border-[#334045] text-xs text-[#1E3340] dark:text-[#E2DED6] rounded-sm px-2.5 py-2 focus:border-[#0B2545]"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label htmlFor="input-project-id" className="block text-xs font-medium text-[#1E3340] dark:text-[#E2DED6] mb-1">
                  Project ID Code
                </label>
                <input
                  id="input-project-id"
                  type="text"
                  value={specs.projectId}
                  onChange={(e) => applySpecsUpdate((p) => ({ ...p, projectId: e.target.value }))}
                  className="w-full bg-[#F8F6F1] dark:bg-[#252E33] border border-[#B6C4C5] dark:border-[#334045] text-xs font-mono text-[#1E3340] dark:text-[#E2DED6] rounded-sm px-2.5 py-2 focus:border-[#0B2545]"
                />
              </div>

              <div>
                <label htmlFor="select-pack-layout" className="block text-xs font-medium text-[#1E3340] dark:text-[#E2DED6] mb-1">
                  Pack Layout (Grid)
                </label>
                <select
                  id="select-pack-layout"
                  value={specs.packLayout}
                  onChange={(e) => handleLayoutChange(e.target.value as PackLayout)}
                  className="w-full bg-[#F8F6F1] dark:bg-[#252E33] border border-[#B6C4C5] dark:border-[#334045] text-xs font-mono text-[#1E3340] dark:text-[#E2DED6] rounded-sm px-2.5 py-2 focus:border-[#0B2545]"
                >
                  {Object.entries(LAYOUT_CONFIG).map(([key, meta]) => (
                    <option key={key} value={key}>
                      {meta.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="select-packaging-type" className="block text-xs font-medium text-[#1E3340] dark:text-[#E2DED6] mb-1">
                Structure Format
              </label>
              <select
                id="select-packaging-type"
                value={specs.packagingType}
                onChange={(e) =>
                  applySpecsUpdate((p) => ({
                    ...p,
                    packagingType: e.target.value as PackagingType,
                  }))
                }
                className="w-full bg-[#F8F6F1] dark:bg-[#252E33] border border-[#B6C4C5] dark:border-[#334045] text-xs text-[#1E3340] dark:text-[#E2DED6] rounded-sm px-2.5 py-2 focus:border-[#0B2545]"
              >
                <option value="closed_box_2x2">Closed Box Carton with Tuck Flaps</option>
                <option value="basket_handle">Basket Carrier with Top Handle Slot</option>
                <option value="sleeve_pack">Tension Sleeve Wrap</option>
              </select>
            </div>
          </div>

          <div className="border-t border-[#B6C4C5] dark:border-[#334045] pt-3 space-y-2">
            <div className="text-xs font-semibold text-[#1E3340] dark:text-[#E2DED6]">
              Workspace Actions
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleNewProject}
                className="px-3 py-2 rounded-sm border border-[#B6C4C5] dark:border-[#334045] bg-[#F8F6F1] dark:bg-[#252E33] hover:border-[#0B2545] text-xs font-medium text-[#1E3340] dark:text-[#E2DED6] inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <FilePlus2 className="w-3.5 h-3.5 text-[#0B2545]" />
                <span>New Project</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setSaveAsName(specs.projectName);
                  setShowSaveAsModal(true);
                }}
                className="px-3 py-2 rounded-sm border border-[#B6C4C5] dark:border-[#334045] bg-[#F8F6F1] dark:bg-[#252E33] hover:border-[#0B2545] text-xs font-medium text-[#1E3340] dark:text-[#E2DED6] inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5 text-[#2E6F5B]" />
                <span>Save As…</span>
              </button>
              <button
                type="button"
                onClick={() => jsonImportRef.current?.click()}
                className="px-3 py-2 rounded-sm border border-[#B6C4C5] dark:border-[#334045] bg-[#F8F6F1] dark:bg-[#252E33] hover:border-[#0B2545] text-xs font-medium text-[#1E3340] dark:text-[#E2DED6] inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5 text-[#4E7083]" />
                <span>Import JSON</span>
              </button>
              <input
                ref={jsonImportRef}
                type="file"
                accept=".json"
                onChange={handleImportJsonFile}
                className="hidden"
              />
              <button
                type="button"
                onClick={handleExportJSON}
                className="px-3 py-2 rounded-sm border border-[#B6C4C5] dark:border-[#334045] bg-[#F8F6F1] dark:bg-[#252E33] hover:border-[#0B2545] text-xs font-medium text-[#1E3340] dark:text-[#E2DED6] inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-[#0B2545]" />
                <span>Export JSON</span>
              </button>
            </div>
          </div>
        </div>
      );
    }

    if (stepId === 'structure') {
      return (
        <div className="space-y-4">
          <div className="flex items-start justify-between gap-2">
            <p className="text-xs text-[#5D6E76] dark:text-[#9AA4A9] leading-relaxed">
              Configure canister dimensions and folding tolerances. Auto-calculates exterior box panel measurements.
            </p>
            <label className="flex items-center gap-1.5 text-xs text-[#1E3340] dark:text-[#E2DED6] cursor-pointer shrink-0">
              <span className="font-medium">Manual Overrides</span>
              <input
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
              <span className="w-9 h-5 bg-[#B6C4C5] dark:bg-[#334045] rounded-full peer peer-checked:bg-[#0B2545] after:content-[''] after:absolute after:top-0.5 after:left-0.5 after:bg-[#FAF8F4] after:rounded-full after:h-4 after:w-4 after:transition-transform peer-checked:after:translate-x-4" />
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
                disabled={!isOverrideEnabled}
                value={roundNum(specs.cartonLength, 2)}
                onChange={(e) =>
                  applySpecsUpdate((p) => ({
                    ...p,
                    cartonLength: roundNum(parseFloat(e.target.value) || 1, 2),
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
                disabled={!isOverrideEnabled}
                value={roundNum(specs.cartonWidth, 2)}
                onChange={(e) =>
                  applySpecsUpdate((p) => ({
                    ...p,
                    cartonWidth: roundNum(parseFloat(e.target.value) || 1, 2),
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
                disabled={!isOverrideEnabled}
                value={roundNum(specs.cartonHeight, 2)}
                onChange={(e) =>
                  applySpecsUpdate((p) => ({
                    ...p,
                    cartonHeight: roundNum(parseFloat(e.target.value) || 1, 2),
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
                className="accent-[#0B2545] dark:accent-[#3DDC97]"
              />
              <span>Show Cut Lines</span>
            </label>
            <label className="inline-flex items-center gap-2 text-[#1E3340] dark:text-[#E2DED6] cursor-pointer">
              <input
                id="cb-crease-lines"
                type="checkbox"
                checked={specs.showCreaseLines}
                onChange={(e) => applySpecsUpdate((p) => ({ ...p, showCreaseLines: e.target.checked }))}
                className="accent-[#3DDC97]"
              />
              <span>Show Crease Lines</span>
            </label>
          </div>

          {/* Structural extras */}
          <div className="border-t border-[#B6C4C5] dark:border-[#334045] pt-3 space-y-2">
            <div className="text-xs font-semibold text-[#1E3340] dark:text-[#E2DED6]">
              Structural Features
            </div>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <label className="inline-flex items-center gap-2 cursor-pointer text-[#1E3340] dark:text-[#E2DED6]">
                <input
                  type="checkbox"
                  checked={specs.reinforcedBottom}
                  onChange={(e) => applySpecsUpdate((p) => ({ ...p, reinforcedBottom: e.target.checked }))}
                  className="accent-[#0B2545]"
                />
                <span>Reinforced Base</span>
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer text-[#1E3340] dark:text-[#E2DED6]">
                <input
                  type="checkbox"
                  checked={specs.fingerHoles}
                  onChange={(e) => applySpecsUpdate((p) => ({ ...p, fingerHoles: e.target.checked }))}
                  className="accent-[#0B2545]"
                />
                <span>Carry Finger Holes</span>
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer text-[#1E3340] dark:text-[#E2DED6]">
                <input
                  type="checkbox"
                  checked={specs.flavorDividers}
                  onChange={(e) => applySpecsUpdate((p) => ({ ...p, flavorDividers: e.target.checked }))}
                  className="accent-[#0B2545]"
                />
                <span>Internal Dividers</span>
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer text-[#1E3340] dark:text-[#E2DED6]">
                <input
                  type="checkbox"
                  checked={specs.moistureBarrier}
                  onChange={(e) => applySpecsUpdate((p) => ({ ...p, moistureBarrier: e.target.checked }))}
                  className="accent-[#0B2545]"
                />
                <span>Moisture Barrier</span>
              </label>
            </div>
          </div>

          <div>
            <label htmlFor="input-engineering-notes" className="block text-xs font-medium text-[#1E3340] dark:text-[#E2DED6] mb-1">
              Engineering Notes
            </label>
            <textarea
              id="input-engineering-notes"
              rows={3}
              value={specs.notes}
              onChange={(e) => applySpecsUpdate((p) => ({ ...p, notes: e.target.value }))}
              className="w-full bg-[#F8F6F1] dark:bg-[#252E33] border border-[#B6C4C5] dark:border-[#334045] text-xs text-[#1E3340] dark:text-[#E2DED6] rounded-sm p-2 focus:border-[#0B2545]"
            />
          </div>
        </div>
      );
    }

    if (stepId === 'materials') {
      return (
        <div className="space-y-4">
          <p className="text-xs text-[#5D6E76] dark:text-[#9AA4A9] leading-relaxed">
            Select sustainable folding boxboard and configure batch order parameters and cost estimates.
          </p>

          <div className="space-y-2.5">
            <label className="block text-xs font-semibold text-[#1E3340] dark:text-[#E2DED6]">
              Board Grade Stock
            </label>
            <div className="grid grid-cols-2 gap-2">
              {MATERIAL_SWATCHES.map((swatch) => {
                const isActive = specs.outerMaterial === swatch.id;
                return (
                  <button
                    key={swatch.id}
                    type="button"
                    onClick={() =>
                      applySpecsUpdate((p) => ({
                        ...p,
                        outerMaterial: swatch.id,
                        materialWeight: swatch.spec.split('·')[0].trim(),
                        materialThickness: swatch.spec.split('·')[1].trim(),
                        thicknessMm: parseFloat(swatch.spec.split('·')[1].replace(/[^\d.]/g, '')) || 0.58,
                      }))
                    }
                    className={`p-2.5 rounded-sm border text-left transition-colors cursor-pointer flex flex-col justify-between gap-1.5 ${
                      isActive
                        ? 'bg-[#0B2545] text-white border-[#0B2545] dark:bg-[#0B2545] dark:border-[#3DDC97]'
                        : 'bg-[#F8F6F1] dark:bg-[#252E33] border-[#B6C4C5] dark:border-[#334045] hover:border-[#0B2545] text-[#1E3340] dark:text-[#E2DED6]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs font-semibold truncate">{swatch.name}</span>
                      <span
                        className="w-3 h-3 rounded-full shrink-0 border border-black/20"
                        style={{ backgroundColor: swatch.swatchHex }}
                      />
                    </div>
                    <span className={`text-[10px] font-mono ${isActive ? 'text-white/80' : 'text-[#5D6E76] dark:text-[#9AA4A9]'}`}>
                      {swatch.spec}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-[#B6C4C5] dark:border-[#334045]">
            <div>
              <label htmlFor="input-material-weight" className="block text-xs font-medium text-[#5D6E76] dark:text-[#9AA4A9] mb-1">
                Grammage
              </label>
              <input
                id="input-material-weight"
                type="text"
                value={specs.materialWeight}
                onChange={(e) => applySpecsUpdate((p) => ({ ...p, materialWeight: e.target.value }))}
                className="w-full bg-[#F8F6F1] dark:bg-[#252E33] border border-[#B6C4C5] dark:border-[#334045] text-xs font-mono text-[#1E3340] dark:text-[#E2DED6] rounded-sm px-2.5 py-2"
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
                className="w-full bg-[#F8F6F1] dark:bg-[#252E33] border border-[#B6C4C5] dark:border-[#334045] text-xs font-mono tabular-nums text-[#1E3340] dark:text-[#E2DED6] rounded-sm px-2.5 py-2"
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
                className="w-full bg-[#F8F6F1] dark:bg-[#252E33] border border-[#B6C4C5] dark:border-[#334045] text-xs text-[#1E3340] dark:text-[#E2DED6] rounded-sm px-2.5 py-2"
              >
                <option value="offset">Litho Offset (High Detail)</option>
                <option value="flexo">High-Speed Flexography</option>
                <option value="digital">Digital Latex (Short Run)</option>
              </select>
            </div>

            <div>
              <label htmlFor="range-colors-count" className="block text-xs font-medium text-[#5D6E76] dark:text-[#9AA4A9] mb-1">
                Ink Stations (1–8):{' '}
                <span className="font-mono font-semibold text-[#0B2545] dark:text-[#3DDC97]">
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
                className="w-full accent-[#0B2545] dark:accent-[#3DDC97]"
              />
            </div>
          </div>

          {/* Cost Calculation Controls */}
          <div className="border-t border-[#B6C4C5] dark:border-[#334045] pt-3 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold text-[#1E3340] dark:text-[#E2DED6]">
                Batch Cost Estimator
              </h3>
              <span className="text-[11px] font-mono text-[#5D6E76] dark:text-[#9AA4A9]">
                Planning estimate
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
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
              </div>
            </div>
          </div>
        </div>
      );
    }

    if (stepId === 'artwork') {
      return (
        <ArtworkManager
          specs={specs}
          onUpdateSpecs={applySpecsUpdate}
          selectedTargetId={selectedArtworkTargetId}
          onSelectTargetId={setSelectedArtworkTargetId}
        />
      );
    }

    if (stepId === 'variants') {
      return (
        <VariantsManager
          specs={specs}
          onUpdateSpecs={applySpecsUpdate}
          focusedVariantId={focusedVariantId}
          onFocusVariantId={setFocusedVariantId}
        />
      );
    }

    if (stepId === 'preview') {
      return (
        <div className="space-y-4">
          <p className="text-xs text-[#5D6E76] dark:text-[#9AA4A9] leading-relaxed">
            Inspect the folded 3D carton assembly or 2D dieline blueprints with folding creases and bleed zones.
          </p>

          <div className="flex items-center gap-1 p-1 bg-[#F8F6F1] dark:bg-[#1E2529] rounded-sm border border-[#B6C4C5] dark:border-[#334045]">
            <button
              type="button"
              onClick={() => setActiveViewport('3d_prev')}
              className={`flex-1 py-1.5 text-xs font-medium rounded-sm transition-colors cursor-pointer ${
                activeViewport === '3d_prev'
                  ? 'bg-[#0B2545] text-white dark:bg-[#0B2545] dark:text-white shadow-xs font-semibold'
                  : 'text-[#5D6E76] dark:text-[#9AA4A9] hover:text-[#1E3340]'
              }`}
            >
              3D Assembly View
            </button>
            <button
              type="button"
              onClick={() => setActiveViewport('2d_dieline')}
              className={`flex-1 py-1.5 text-xs font-medium rounded-sm transition-colors cursor-pointer ${
                activeViewport === '2d_dieline'
                  ? 'bg-[#0B2545] text-white dark:bg-[#0B2545] dark:text-white shadow-xs font-semibold'
                  : 'text-[#5D6E76] dark:text-[#9AA4A9] hover:text-[#1E3340]'
              }`}
            >
              2D CAD Blueprint
            </button>
          </div>

          <button
            type="button"
            onClick={() => goToStep('export')}
            className="w-full py-2.5 px-4 rounded-sm bg-[#0B2545] hover:bg-[#133863] border border-[#0B2545] text-xs font-semibold text-white inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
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
                ? 'text-[#235747] dark:text-[#3DDC97] font-semibold'
                : 'text-[#5D6E76] dark:text-[#9AA4A9]'
            }`}
          >
            {localApprovalSummaryLabelText}
          </span>
        </div>

        {/* Local Approval Draft Notice */}
        <div className="bg-[#F8F6F1] dark:bg-[#1E2529] border border-[#B6C4C5] dark:border-[#334045] rounded-sm p-3 text-xs text-[#465760] dark:text-[#9AA4A9] leading-relaxed">
          <strong className="text-[#1E3340] dark:text-[#E2DED6]">Local Approval Draft:</strong> Approval data saved locally for workflow tracking and sample PDF output. No external identity verification; no legal or contractual approval.
        </div>

        {/* 3 Role Sign-Off Rows */}
        <div className="border border-[#B6C4C5] dark:border-[#334045] rounded-sm divide-y divide-[#B6C4C5] dark:divide-[#334045] bg-[#F8F6F1] dark:bg-[#252E33]">
          {specs.approvals.map((entry) => {
            const summaryLabel = getLocalApprovalSummaryLabel(entry);
            const statusTextClass =
              entry.status === 'Approved' && Boolean(entry.personName?.trim())
                ? 'text-[#235747] dark:text-[#3DDC97]'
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
                    {entry.status === 'Approved' && Boolean(entry.personName?.trim()) && <CheckCircle2 className="w-3 h-3 shrink-0" aria-hidden="true" />}
                    <span>{summaryLabel}</span>
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <div>
                    <label htmlFor={`approval-name-${entry.id}`} className="block text-[11px] text-[#5D6E76] dark:text-[#9AA4A9] mb-1">
                      Reviewer Name (Required)
                    </label>
                    <input
                      id={`approval-name-${entry.id}`}
                      type="text"
                      value={entry.personName}
                      placeholder="Enter full name"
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
                      Sign-Off Date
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
                  <input
                    type="text"
                    value={entry.comment}
                    placeholder="Review comment or notes..."
                    onChange={(e) => updateApprovalEntry(entry.id, { comment: e.target.value })}
                    className="w-full bg-[#F1EEE7] dark:bg-[#1E2529] border border-[#B6C4C5] dark:border-[#334045] text-xs text-[#1E3340] dark:text-[#E2DED6] rounded-sm px-2.5 py-1.5"
                  />
                </div>
              </div>
            );
          })}
        </div>

        {/* Export Readiness Notice */}
        {!allApprovalsRecorded ? (
          <div className="bg-[#F4E3DF] dark:bg-[#B94A3B]/15 border border-[#B94A3B]/55 rounded-sm p-3 flex items-start gap-2.5 text-xs">
            <Lock className="w-4 h-4 text-[#8F372B] dark:text-[#E5A79C] shrink-0 mt-0.5" />
            <div className="space-y-1">
              <div className="font-semibold text-[#8F372B] dark:text-[#E2DED6]">
                PDF Export Locked · {recordedApprovalsCount}/3 local approvals recorded with reviewer names
              </div>
              <p className="text-[#465760] dark:text-[#9AA4A9] leading-relaxed">
                Complete reviewer names for all 3 sign-off roles (BOM Manager, Finance Lead, Marketing Lead) to unlock PDF generation.
              </p>
            </div>
          </div>
        ) : (
          <div className="bg-[#DCECE6] dark:bg-[#3DDC97]/15 border border-[#3DDC97]/55 rounded-sm p-3 flex items-start gap-2.5 text-xs">
            <Unlock className="w-4 h-4 text-[#235747] dark:text-[#3DDC97] shrink-0 mt-0.5" />
            <div>
              <div className="font-semibold text-[#235747] dark:text-[#3DDC97]">
                Ready for PDF Export · 3/3 local sign-offs recorded
              </div>
              <p className="text-[#465760] dark:text-[#9AA4A9]">
                Local approval draft · Geometry valid ({specs.configVersion}). No external identity verification; no legal or contractual approval.
              </p>
            </div>
          </div>
        )}

        {/* Primary PDF CTA */}
        <button
          id="btn-export-pdf"
          type="button"
          disabled={!allApprovalsRecorded}
          onClick={handleExportPDF}
          className={`w-full py-2.5 px-4 rounded-sm text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors ${
            allApprovalsRecorded
              ? 'bg-[#0B2545] hover:bg-[#133863] border border-[#0B2545] text-white cursor-pointer'
              : 'bg-[#E4DED3] dark:bg-[#151A1D] border border-[#B6C4C5] dark:border-[#334045] text-[#465760] dark:text-[#9AA4A9] opacity-85 cursor-not-allowed'
          }`}
        >
          <FileDown className="w-4 h-4" />
          <span>
            {allApprovalsRecorded ? 'Download Specification PDF (2 Pages)' : 'PDF Locked (Requires 3 Sign-Off Names)'}
          </span>
        </button>

        {/* Secondary Export Trays */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-2 border-t border-[#B6C4C5] dark:border-[#334045]">
          <button
            id="btn-export-svg"
            type="button"
            onClick={handleExportSVG}
            className="py-2 px-3 rounded-sm bg-[#F8F6F1] dark:bg-[#252E33] hover:border-[#0B2545] border border-[#B6C4C5] dark:border-[#334045] text-xs font-medium text-[#1E3340] dark:text-[#E2DED6] inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
          >
            <Download className="w-3.5 h-3.5 text-[#0B2545] dark:text-[#3DDC97]" />
            <span>2D SVG Blueprint</span>
          </button>

          <button
            id="btn-export-dxf"
            type="button"
            onClick={handleExportDXF}
            className="py-2 px-3 rounded-sm bg-[#F8F6F1] dark:bg-[#252E33] hover:border-[#0B2545] border border-[#B6C4C5] dark:border-[#334045] text-xs font-medium text-[#1E3340] dark:text-[#E2DED6] inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
          >
            <FileCode className="w-3.5 h-3.5 text-[#4E7083] dark:text-[#89ACBF]" />
            <span>DXF CAD</span>
          </button>

          <button
            id="btn-export-csv"
            type="button"
            onClick={handleExportCSV}
            className="py-2 px-3 rounded-sm bg-[#F8F6F1] dark:bg-[#252E33] hover:border-[#0B2545] border border-[#B6C4C5] dark:border-[#334045] text-xs font-medium text-[#1E3340] dark:text-[#E2DED6] inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
          >
            <Table className="w-3.5 h-3.5 text-[#2E6F5B]" />
            <span>BOM CSV</span>
          </button>

          <button
            type="button"
            onClick={() => handleExportPreviewImage('png')}
            className="py-2 px-3 rounded-sm bg-[#F8F6F1] dark:bg-[#252E33] hover:border-[#0B2545] border border-[#B6C4C5] dark:border-[#334045] text-xs font-medium text-[#1E3340] dark:text-[#E2DED6] inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
          >
            <FileImage className="w-3.5 h-3.5 text-[#0B2545] dark:text-[#3DDC97]" />
            <span>PNG Preview</span>
          </button>

          <button
            type="button"
            onClick={() => handleExportPreviewImage('jpeg')}
            className="py-2 px-3 rounded-sm bg-[#F8F6F1] dark:bg-[#252E33] hover:border-[#0B2545] border border-[#B6C4C5] dark:border-[#334045] text-xs font-medium text-[#1E3340] dark:text-[#E2DED6] inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
          >
            <FileImage className="w-3.5 h-3.5 text-[#5D6E76]" />
            <span>JPG Preview</span>
          </button>

          <button
            type="button"
            onClick={handleExportJSON}
            className="py-2 px-3 rounded-sm bg-[#F8F6F1] dark:bg-[#252E33] hover:border-[#0B2545] border border-[#B6C4C5] dark:border-[#334045] text-xs font-medium text-[#1E3340] dark:text-[#E2DED6] inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
          >
            <FileJson className="w-3.5 h-3.5 text-[#5D6E76]" />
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
          {/* Left Zone: Brand Mark + Navigation Tabs */}
          <div className="flex items-center justify-between gap-4 min-w-0">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-8 h-8 rounded-sm bg-[#0B2545] text-[#3DDC97] flex items-center justify-center shrink-0 font-bold text-sm">
                PC
              </div>
              <div className="min-w-0">
                <div className="flex items-baseline gap-2 flex-wrap">
                  <h1 className="text-sm font-semibold tracking-tight text-[#1E3340] dark:text-[#E2DED6] whitespace-nowrap">
                    PackCraft Studio
                  </h1>
                </div>
                <div className="text-[11px] font-mono text-[#5D6E76] dark:text-[#9AA4A9] tabular-nums">
                  {specs.packLayout} · {requiredCount} units · {specs.configVersion}
                </div>
              </div>
            </div>

            {/* Navigation Tabs (Studio | About) */}
            <nav className="flex items-center gap-1 bg-[#F1EEE7] dark:bg-[#151A1D] p-1 rounded-sm border border-[#B6C4C5] dark:border-[#334045]">
              <button
                type="button"
                onClick={() => setActiveTab('studio')}
                className={`px-3 py-1 rounded-sm text-xs font-semibold transition-colors cursor-pointer ${
                  activeTab === 'studio'
                    ? 'bg-[#0B2545] text-white shadow-xs'
                    : 'text-[#5D6E76] dark:text-[#9AA4A9] hover:text-[#1E3340]'
                }`}
              >
                Studio
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('about')}
                className={`px-3 py-1 rounded-sm text-xs font-semibold transition-colors cursor-pointer ${
                  activeTab === 'about'
                    ? 'bg-[#0B2545] text-white shadow-xs'
                    : 'text-[#5D6E76] dark:text-[#9AA4A9] hover:text-[#1E3340]'
                }`}
              >
                About
              </button>
            </nav>
          </div>

          {/* Right Zone: Presets, Theme Toggle, Review/Export */}
          <div className="flex items-center justify-between sm:justify-end gap-2">
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar max-w-full">
              <button
                type="button"
                aria-pressed={isPremiumGlossActive}
                onClick={() => setPendingPreset('premium_gloss')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-sm border text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  isPremiumGlossActive
                    ? 'bg-[#DCEAEA] dark:bg-[#0B2545] border-[#0B2545] dark:border-[#3DDC97] text-[#0B2545] dark:text-[#3DDC97] font-semibold'
                    : 'bg-[#F1EEE7] dark:bg-[#222B30] border-[#B6C4C5] dark:border-[#334045] text-[#1E3340] dark:text-[#E2DED6] hover:border-[#0B2545]'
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
                    : 'bg-[#F1EEE7] dark:bg-[#222B30] border-[#B6C4C5] dark:border-[#334045] text-[#1E3340] dark:text-[#E2DED6] hover:border-[#B9824A]'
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
                    ? 'bg-[#DCEAEA] dark:bg-[#0B2545] border-[#0B2545] dark:border-[#3DDC97] text-[#0B2545] dark:text-[#3DDC97] font-semibold'
                    : 'bg-[#F1EEE7] dark:bg-[#222B30] border-[#B6C4C5] dark:border-[#334045] text-[#1E3340] dark:text-[#E2DED6] hover:border-[#0B2545]'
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
              className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-sm border border-[#B6C4C5] dark:border-[#334045] bg-[#F1EEE7] dark:bg-[#252E33] hover:border-[#0B2545] text-xs font-medium text-[#1E3340] dark:text-[#E2DED6] whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            >
              {theme === 'light' ? <Moon className="w-3.5 h-3.5 text-[#5D6E76]" /> : <Sun className="w-3.5 h-3.5 text-[#3DDC97]" />}
            </button>
          </div>
        </div>
      </header>

      {/* FEEDBACK NOTICES */}
      {(presetUndoSnapshot || statusToast) && (
        <div className="border-b border-[#B6C4C5] dark:border-[#334045] bg-[#E4DED3] dark:bg-[#151A1D] px-4 md:px-5 py-2 space-y-2">
          {presetUndoSnapshot && (
            <div className="flex items-center justify-between gap-3 bg-[#0B2545] text-white rounded-sm px-3.5 py-2 text-xs">
              <span>Applied <strong>{presetUndoSnapshot.label}</strong> preset.</span>
              <button
                type="button"
                onClick={handleUndoPreset}
                className="underline font-semibold cursor-pointer bg-transparent border-0 text-white"
              >
                Restore
              </button>
            </div>
          )}
          {statusToast && (
            <div
              className={`flex items-center justify-between gap-3 px-3.5 py-2 rounded-sm text-xs font-medium border ${
                statusToast.type === 'error'
                  ? 'bg-[#F4E3DF] text-[#8F372B] border-[#8F372B]/40'
                  : 'bg-[#DCEAEA] text-[#0B2545] border-[#0B2545]/30 dark:bg-[#1A393F] dark:text-[#3DDC97]'
              }`}
            >
              <span>{statusToast.text}</span>
              <button
                type="button"
                onClick={() => setStatusToast(null)}
                aria-label="Dismiss notification"
                className="cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      )}

      {/* MAIN VIEWPORT (STUDIO OR ABOUT) */}
      {activeTab === 'about' ? (
        <main className="flex-1 overflow-y-auto p-4 md:p-8 max-w-4xl mx-auto space-y-6">
          <div className="bg-[#F8F6F1] dark:bg-[#1E2529] border border-[#B6C4C5] dark:border-[#334045] rounded-sm p-6 md:p-8 space-y-6">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-sm bg-[#0B2545] text-[#3DDC97] flex items-center justify-center font-bold text-lg">
                PC
              </div>
              <div>
                <h2 className="text-xl font-bold tracking-tight text-[#1E3340] dark:text-[#E2DED6]">
                  About PackCraft Studio
                </h2>
                <p className="text-xs font-mono text-[#5D6E76] dark:text-[#9AA4A9]">
                  Parametric Packaging Engineering Workbench & Dieline Generator · Version {specs.configVersion}
                </p>
              </div>
            </div>

            <div className="space-y-4 text-xs text-[#465760] dark:text-[#9AA4A9] leading-relaxed">
              <p>
                PackCraft Studio is a production-grade, client-side parametric engineering tool built for packaging designers, brand founders, and structural technicians. It calculates precise unfolded 2D dielines, renders real-time 3D folding simulations with Three.js, models batch material and printing costs, and exports production-ready PDF specifications, DXF CAD vectors, SVG dielines, and BOM CSVs.
              </p>
              <p>
                Created with a strong emphasis on mathematical rigor, clean typographic hierarchy, and zero external telemetry or cloud latency. All project data resides securely within local browser storage.
              </p>
            </div>

            <div className="border-t border-[#B6C4C5] dark:border-[#334045] pt-6 space-y-4">
              <h3 className="text-sm font-semibold text-[#1E3340] dark:text-[#E2DED6]">
                Author & Professional Contacts
              </h3>
              <p className="text-xs text-[#5D6E76] dark:text-[#9AA4A9]">
                Configured inquiry email and profile links from Settings:
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="bg-[#F1EEE7] dark:bg-[#151A1D] p-3 rounded-sm border border-[#B6C4C5] dark:border-[#334045]">
                  <div className="text-[11px] text-[#5D6E76] dark:text-[#9AA4A9] mb-1">Inquiry Email</div>
                  <div className="text-xs font-mono font-medium text-[#1E3340] dark:text-[#E2DED6]">
                    {contactEmail.trim() ? contactEmail : 'Not configured in Settings'}
                  </div>
                </div>

                <div className="bg-[#F1EEE7] dark:bg-[#151A1D] p-3 rounded-sm border border-[#B6C4C5] dark:border-[#334045]">
                  <div className="text-[11px] text-[#5D6E76] dark:text-[#9AA4A9] mb-1">Profile Link</div>
                  <div className="text-xs font-mono font-medium text-[#1E3340] dark:text-[#E2DED6] truncate">
                    {socialLink.trim() ? socialLink : 'Not configured in Settings'}
                  </div>
                </div>
              </div>

              <div className="pt-2 flex gap-3">
                <button
                  type="button"
                  onClick={() => setActiveTab('studio')}
                  className="px-4 py-2 rounded-sm bg-[#0B2545] text-white text-xs font-semibold hover:bg-[#133863] transition-colors cursor-pointer"
                >
                  Return to Studio Workbench
                </button>
              </div>
            </div>
          </div>
        </main>
      ) : (
        <main className="flex-1 flex flex-col lg:flex-row min-h-0 p-2.5 lg:p-3 gap-2.5 lg:gap-3 bg-[#E4DED3] dark:bg-[#151A1D]">
          {/* 1. LEFT VERTICAL NUMBERED WORKFLOW RAIL */}
          <aside
            aria-label="Packaging workflow rail"
            className="hidden lg:flex lg:w-56 xl:w-60 shrink-0 flex-col justify-between bg-[#F8F6F1] dark:bg-[#1E2529] border border-[#B6C4C5] dark:border-[#334045] rounded-sm overflow-hidden"
          >
            <div>
              <div className="px-4 py-2.5 border-b border-[#B6C4C5] dark:border-[#334045] flex items-center justify-between">
                <span className="text-xs font-semibold text-[#1E3340] dark:text-[#E2DED6]">
                  Workflow Stages
                </span>
                <span className="text-[11px] font-mono text-[#5D6E76] dark:text-[#9AA4A9] tabular-nums">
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
                          ? 'bg-[#0B2545] text-white font-semibold'
                          : 'bg-[#F8F6F1] dark:bg-[#1E2529] text-[#1E3340] dark:text-[#E2DED6] hover:bg-[#F1EEE7]'
                      }`}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <span
                          className={`font-mono text-[11px] tabular-nums shrink-0 ${
                            isCurrent ? 'text-white font-bold' : 'text-[#5D6E76] dark:text-[#9AA4A9]'
                          }`}
                        >
                          {step.num}.
                        </span>
                        <span className="text-xs truncate">{step.label}</span>
                      </span>
                      <span
                        className={`text-[10px] font-mono shrink-0 inline-flex items-center gap-1 ${
                          isCurrent
                            ? 'text-white'
                            : isDone
                            ? 'text-[#235747] dark:text-[#3DDC97]'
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
                          'Pending'
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="p-3 border-t border-[#B6C4C5] dark:border-[#334045] bg-[#F1EEE7] dark:bg-[#151A1D]">
              <div className="text-[11px] font-mono text-[#5D6E76] dark:text-[#9AA4A9] truncate">
                ID: {specs.projectId}
              </div>
            </div>
          </aside>

          {/* 2. CENTER TECHNICAL VIEWPORT (2D / 3D Canvas) */}
          <section
            aria-label="Interactive packaging viewport"
            className="flex-1 flex flex-col bg-[#F8F6F1] dark:bg-[#1E2529] border border-[#B6C4C5] dark:border-[#334045] rounded-sm overflow-hidden min-h-[460px]"
          >
            {/* Viewport Toolbar */}
            <div className="px-4 py-2.5 bg-[#F1EEE7] dark:bg-[#151A1D] border-b border-[#B6C4C5] dark:border-[#334045] flex items-center justify-between gap-3 flex-wrap">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-[#1E3340] dark:text-[#E2DED6]">
                  {activeViewport === '3d_prev' ? '3D Assembly Simulation' : '2D Unfolded Dieline Blueprint'}
                </span>
                <span className="text-xs text-[#B6C4C5] dark:text-[#334045]" aria-hidden="true">·</span>
                <span className="text-xs font-mono text-[#5D6E76] dark:text-[#9AA4A9]">
                  {specs.packLayout} ({assignedVariantsCount}/{requiredCount} assigned)
                </span>
              </div>

              <div className="flex items-center gap-2">
                <div className="flex items-center bg-[#F8F6F1] dark:bg-[#1E2529] p-0.5 rounded-sm border border-[#B6C4C5] dark:border-[#334045]">
                  <button
                    type="button"
                    onClick={() => setActiveViewport('3d_prev')}
                    className={`px-3 py-1 rounded-sm text-xs font-medium transition-colors cursor-pointer ${
                      activeViewport === '3d_prev'
                        ? 'bg-[#0B2545] text-white shadow-xs font-semibold'
                        : 'text-[#5D6E76] dark:text-[#9AA4A9] hover:text-[#1E3340]'
                    }`}
                  >
                    3D View
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveViewport('2d_dieline')}
                    className={`px-3 py-1 rounded-sm text-xs font-medium transition-colors cursor-pointer ${
                      activeViewport === '2d_dieline'
                        ? 'bg-[#0B2545] text-white shadow-xs font-semibold'
                        : 'text-[#5D6E76] dark:text-[#9AA4A9] hover:text-[#1E3340]'
                    }`}
                  >
                    2D Blueprint
                  </button>
                </div>
              </div>
            </div>

            {/* Viewport Canvas Body */}
            <div className="flex-1 relative flex items-center justify-center p-3 overflow-hidden bg-[#EAE4D9]/40 dark:bg-[#12171A]">
              {activeViewport === '3d_prev' ? (
                <CansAssortmentPreview specs={specs} />
              ) : (
                <div className="w-full h-full overflow-auto flex items-center justify-center p-2">
                  <PackagingDielineSVG specs={specs} />
                </div>
              )}
            </div>

            {/* Quick Warning Footer Banner inside Viewport */}
            {warnings.length > 0 && (
              <div className="px-4 py-2 bg-[#F1EEE7] dark:bg-[#151A1D] border-t border-[#B6C4C5] dark:border-[#334045] flex items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <AlertTriangle className="w-3.5 h-3.5 text-[#754D22] dark:text-[#D9A46C] shrink-0" />
                  <span className="truncate text-[#465760] dark:text-[#9AA4A9]">
                    {warnings.length} manufacturing warning(s) detected. Check structure parameters.
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => goToStep('structure')}
                  className="text-[#0B2545] dark:text-[#3DDC97] hover:underline font-medium shrink-0 cursor-pointer bg-transparent border-0"
                >
                  Inspect →
                </button>
              </div>
            )}
          </section>

          {/* 3. RIGHT CONTEXTUAL PROPERTIES INSPECTOR */}
          <aside
            aria-label="Contextual properties inspector"
            className="w-full lg:w-[370px] xl:w-[410px] shrink-0 bg-[#F1EEE7] dark:bg-[#1A2125] border border-[#B6C4C5] dark:border-[#334045] rounded-sm overflow-hidden flex flex-col justify-between"
          >
            <div className="hidden lg:flex flex-col flex-1 min-h-0">
              <div className="px-4 py-2.5 bg-[#F8F6F1] dark:bg-[#1E2529] border-b border-[#B6C4C5] dark:border-[#334045] flex items-center justify-between">
                <h2 className="text-sm font-semibold text-[#1E3340] dark:text-[#E2DED6]">
                  {currentStepMeta.editorialTitle}
                </h2>
                <span className="text-[11px] font-mono text-[#5D6E76] dark:text-[#9AA4A9]">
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
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm border border-[#B6C4C5] dark:border-[#334045] bg-[#F8F6F1] dark:bg-[#252E33] hover:border-[#0B2545] text-xs font-medium text-[#1E3340] dark:text-[#E2DED6] disabled:opacity-40 cursor-pointer transition-colors"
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
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-sm bg-[#0B2545] hover:bg-[#133863] border border-[#0B2545] text-xs font-semibold text-white cursor-pointer transition-colors"
                  >
                    <span>Next: {WORKFLOW_STEPS[currentStepIndex + 1].shortLabel}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                ) : (
                  <span className="text-xs font-medium text-[#235747] dark:text-[#3DDC97] inline-flex items-center gap-1">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>Final Stage</span>
                  </span>
                )}
              </div>
            </div>
          </aside>
        </main>
      )}

      {/* FOOTER BUSINESS & SETTINGS PANEL */}
      <FooterBusinessPanel
        bmcUsername={bmcUsername}
        onChangeBmcUsername={(val) => {
          setBmcUsername(val);
          localStorage.setItem('packcraft_bmc_user', val);
        }}
        contactEmail={contactEmail}
        onChangeContactEmail={(val) => {
          setContactEmail(val);
          localStorage.setItem('packcraft_contact_email', val);
        }}
        socialLink={socialLink}
        onChangeSocialLink={(val) => {
          setSocialLink(val);
          localStorage.setItem('packcraft_social_link', val);
        }}
        auditLog={specs.auditLog}
        onExportPDF={handleExportPDF}
        canExportPDF={isGeometryValid && allApprovalsRecorded}
        exportLockReason={!isGeometryValid ? 'Blocking geometry error' : recordedApprovalsCount < 3 ? `${recordedApprovalsCount}/3 local approvals recorded (missing reviewer name)` : 'Variants missing'}
        onOpenAbout={() => setActiveTab('about')}
      />

      {/* MOBILE STICKY ACTION BAR */}
      <div className="fixed bottom-0 inset-x-0 z-30 lg:hidden bg-[#EAE4D9] dark:bg-[#192024] border-t border-[#9EB0B2] dark:border-[#3E4E54] px-4 py-2 flex items-center justify-between gap-3">
        <div className="text-xs font-mono text-[#465760] dark:text-[#9AA4A9] truncate tabular-nums">
          {assignedVariantsCount}/{requiredCount} variants · {recordedApprovalsCount}/3 sign-offs
        </div>
        <button
          type="button"
          onClick={() => goToStep('export')}
          className="px-3.5 py-1.5 rounded-sm bg-[#0B2545] hover:bg-[#133863] border border-[#0B2545] text-xs font-semibold text-white shrink-0 cursor-pointer"
        >
          Review / Export
        </button>
      </div>

      {/* SAVE AS MODAL */}
      {showSaveAsModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-[#F8F6F1] dark:bg-[#1E2529] border border-[#B6C4C5] dark:border-[#334045] rounded-sm p-5 w-full max-w-md space-y-4 shadow-xl">
            <h3 className="text-sm font-semibold text-[#1E3340] dark:text-[#E2DED6]">
              Save Project As…
            </h3>
            <input
              type="text"
              value={saveAsName}
              onChange={(e) => setSaveAsName(e.target.value)}
              placeholder="Enter project title..."
              className="w-full bg-[#F1EEE7] dark:bg-[#151A1D] border border-[#B6C4C5] dark:border-[#334045] text-xs text-[#1E3340] dark:text-[#E2DED6] rounded-sm px-3 py-2"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowSaveAsModal(false)}
                className="px-3 py-1.5 rounded-sm border border-[#B6C4C5] text-xs font-medium cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveProjectAs}
                className="px-3 py-1.5 rounded-sm bg-[#0B2545] text-white text-xs font-semibold cursor-pointer"
              >
                Save
              </button>
            </div>
          </div>
        </div>
      )}

      {/* PRESET CONFIRM MODAL */}
      {pendingPreset && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-[#F8F6F1] dark:bg-[#1E2529] border border-[#B6C4C5] dark:border-[#334045] rounded-sm p-5 w-full max-w-md space-y-4 shadow-xl">
            <h3 className="text-sm font-semibold text-[#1E3340] dark:text-[#E2DED6]">
              Apply Configuration Preset?
            </h3>
            <p className="text-xs text-[#5D6E76] dark:text-[#9AA4A9] leading-relaxed">
              This will update the structure, board grade, coating, and variant defaults for <strong>{getPresetConfig(pendingPreset).label}</strong>.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingPreset(null)}
                className="px-3 py-1.5 rounded-sm border border-[#B6C4C5] text-xs font-medium cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmPreset}
                className="px-3 py-1.5 rounded-sm bg-[#0B2545] text-white text-xs font-semibold cursor-pointer"
              >
                Apply Preset
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
