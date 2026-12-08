import { CurrencyCode, LAYOUT_CONFIG, PackagingSpecs } from '../types';
import { roundNum } from './validation';

/**
 * Static conversion rates, entered by hand and not fetched from any feed.
 * Costs are modelled in USD and converted for display only, so a quote in a
 * non-USD currency is indicative until the rate is confirmed for the order date.
 */
export const FX_RATES_AS_OF = '2026-12-08';

export const CURRENCY_RATES: Record<CurrencyCode, { symbol: string; rateFromUsd: number; label: string }> = {
  USD: { symbol: '$', rateFromUsd: 1, label: 'USD ($)' },
  EUR: { symbol: '€', rateFromUsd: 0.92, label: 'EUR (€)' },
  GBP: { symbol: '£', rateFromUsd: 0.79, label: 'GBP (£)' },
  UAH: { symbol: '₴', rateFromUsd: 41.2, label: 'UAH (₴)' },
};

export interface CostBreakdown {
  areaSqM: number;
  emptyBoardWeightKg: number;
  filledPackWeightKg: number;
  materialCostPerUnitUsd: number;
  printingCostPerUnitUsd: number;
  finishingCostPerUnitUsd: number;
  extrasCostPerUnitUsd: number;
  toolingSetupTotalUsd: number;
  toolingAmortizedPerUnitUsd: number;
  wasteCostPerUnitUsd: number;
  shippingPerUnitUsd: number;
  netCostPerUnitUsd: number;
  marginPerUnitUsd: number;
  quotedPricePerUnitUsd: number;
  totalOrderNetUsd: number;
  totalOrderQuotedUsd: number;
  currency: CurrencyCode;
  currencySymbol: string;
  rate: number;
}

export function calculateBoardAreaSqM(specs: PackagingSpecs): number {
  const { cartonLength: L, cartonWidth: W, cartonHeight: H, glueFlapWidth: G, packagingType, bleedMm } = specs;
  const bleedCm = (bleedMm || 3) / 10;
  let totalAreaSqCm = 0;

  if (packagingType === 'closed_box_2x2') {
    const unfoldedWidth = G + L * 2 + W * 2 + bleedCm * 2;
    const unfoldedHeight = H + Math.max(L, W) * 1.6 + bleedCm * 2;
    totalAreaSqCm = unfoldedWidth * unfoldedHeight;
  } else if (packagingType === 'basket_handle') {
    totalAreaSqCm = (L * 1.5 + bleedCm * 2) * (H * 2.1 + bleedCm * 2);
  } else {
    totalAreaSqCm = (L * 2 + H * 2 + G + bleedCm * 2) * (W + bleedCm * 2);
  }

  return roundNum(totalAreaSqCm / 10000, 4);
}

export function calculateCostBreakdown(specs: PackagingSpecs): CostBreakdown {
  const areaSqM = calculateBoardAreaSqM(specs);
  const { count } = LAYOUT_CONFIG[specs.packLayout] || LAYOUT_CONFIG['2x2'];
  const qty = Math.max(1, specs.costSettings?.orderQuantity || 1000);
  const currency = specs.costSettings?.currency || 'USD';
  const wastePct = Math.max(0, specs.costSettings?.wastePercent ?? 5) / 100;
  const shippingTotalUsd = Math.max(0, specs.costSettings?.shippingCost ?? 140);
  const marginPct = Math.max(0, specs.costSettings?.marginPercent ?? 15) / 100;

  // Extract numeric GSM weight
  const gsmMatch = specs.materialWeight.match(/\d+/);
  const gsm = gsmMatch ? parseInt(gsmMatch[0], 10) : 380;
  const emptyBoardWeightKg = roundNum((areaSqM * gsm) / 1000, 3);
  const activeVariants = specs.variants.slice(0, count);
  const totalLiters = activeVariants.reduce((sum, v) => sum + (v.volumeLiters || 0.5), 0);
  const emptyCansWeightKg = count * 0.015; // ~15g per 500ml aluminum shell
  const filledPackWeightKg = roundNum(totalLiters * 1.01 + emptyCansWeightKg + emptyBoardWeightKg, 2);

  // Material base price per m² (approximate planning index)
  let materialPricePerSqM = 1.05;
  if (specs.outerMaterial === 'solid_sulfate') materialPricePerSqM = 1.65;
  else if (specs.outerMaterial === 'pure_kraft') materialPricePerSqM = 1.45;
  else if (specs.outerMaterial === 'sbb_kraft') materialPricePerSqM = 1.35;
  else if (specs.outerMaterial === 'recyclable_gd2') materialPricePerSqM = 0.85;

  const materialCostPerUnitUsd = areaSqM * materialPricePerSqM;

  // Printing cost per unit
  let printBase = 0.04;
  if (specs.printingMethod === 'offset') printBase = 0.055;
  else if (specs.printingMethod === 'flexo') printBase = 0.042;
  else if (specs.printingMethod === 'digital') printBase = 0.14;

  // Volume discount on print run
  const volumeScale = qty >= 10000 ? 0.72 : qty >= 5000 ? 0.84 : qty >= 2500 ? 0.92 : 1.0;
  const printingCostPerUnitUsd = (printBase + specs.colorsCount * 0.012) * volumeScale;

  // Finishing cost
  let finishAdd = 0;
  if (specs.coatingOption === 'soft_touch') finishAdd = 0.095;
  else if (specs.coatingOption === 'uv_selective') finishAdd = 0.07;
  else if (specs.coatingOption === 'gloss' || specs.coatingOption === 'matte') finishAdd = 0.032;
  const finishingCostPerUnitUsd = finishAdd * volumeScale;

  // Extras
  const extrasCount =
    (specs.reinforcedBottom ? 1 : 0) +
    (specs.fingerHoles ? 1 : 0) +
    (specs.flavorDividers ? 1 : 0) +
    (specs.moistureBarrier ? 1 : 0) +
    (specs.tearPerforation ? 1 : 0);
  const extrasCostPerUnitUsd = extrasCount * 0.025 + (specs.flavorDividers ? 0.03 : 0);

  // Tooling / setup cost (dies + plates)
  let dieCost = 220;
  if (specs.packagingType === 'basket_handle') dieCost = 280;
  else if (specs.packagingType === 'sleeve_pack') dieCost = 140;

  const platesCost = specs.printingMethod === 'digital' ? 35 : specs.colorsCount * 55;
  const toolingSetupTotalUsd = dieCost + platesCost;
  const toolingAmortizedPerUnitUsd = toolingSetupTotalUsd / qty;

  const subtotalBeforeWaste =
    materialCostPerUnitUsd + printingCostPerUnitUsd + finishingCostPerUnitUsd + extrasCostPerUnitUsd;
  const wasteCostPerUnitUsd = subtotalBeforeWaste * wastePct;
  const shippingPerUnitUsd = shippingTotalUsd / qty;

  const netCostPerUnitUsd =
    subtotalBeforeWaste + wasteCostPerUnitUsd + toolingAmortizedPerUnitUsd + shippingPerUnitUsd;
  const marginPerUnitUsd = netCostPerUnitUsd * marginPct;
  const quotedPricePerUnitUsd = netCostPerUnitUsd + marginPerUnitUsd;

  const rateInfo = CURRENCY_RATES[currency] || CURRENCY_RATES.USD;

  return {
    areaSqM,
    emptyBoardWeightKg,
    filledPackWeightKg,
    materialCostPerUnitUsd,
    printingCostPerUnitUsd,
    finishingCostPerUnitUsd,
    extrasCostPerUnitUsd,
    toolingSetupTotalUsd,
    toolingAmortizedPerUnitUsd,
    wasteCostPerUnitUsd,
    shippingPerUnitUsd,
    netCostPerUnitUsd,
    marginPerUnitUsd,
    quotedPricePerUnitUsd,
    totalOrderNetUsd: netCostPerUnitUsd * qty,
    totalOrderQuotedUsd: quotedPricePerUnitUsd * qty,
    currency,
    currencySymbol: rateInfo.symbol,
    rate: rateInfo.rateFromUsd,
  };
}

export function formatCurrency(amountUsd: number, currency: CurrencyCode, decimals = 2): string {
  const info = CURRENCY_RATES[currency] || CURRENCY_RATES.USD;
  const converted = amountUsd * info.rateFromUsd;
  return `${info.symbol}${converted.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}`;
}

export interface PresetComparisonRow {
  presetName: string;
  key: 'premium_gloss' | 'kraft_eco' | 'sleeve_promo';
  unit1000: number;
  unit5000: number;
  unit10000: number;
}

export function buildPresetComparison(baseSpecs: PackagingSpecs): PresetComparisonRow[] {
  const presets: { key: PresetComparisonRow['key']; presetName: string; patch: Partial<PackagingSpecs> }[] = [
    {
      key: 'premium_gloss',
      presetName: 'Premium Gloss (Closed 2×2, SBB)',
      patch: {
        packagingType: 'closed_box_2x2',
        outerMaterial: 'solid_sulfate',
        materialWeight: '400 g/m²',
        printingMethod: 'offset',
        colorsCount: 6,
        coatingOption: 'soft_touch',
        reinforcedBottom: true,
        fingerHoles: true,
        flavorDividers: true,
      },
    },
    {
      key: 'kraft_eco',
      presetName: 'Kraft Eco (Basket Handle, Kraft)',
      patch: {
        packagingType: 'basket_handle',
        outerMaterial: 'pure_kraft',
        materialWeight: '380 g/m²',
        printingMethod: 'flexo',
        colorsCount: 2,
        coatingOption: 'none',
        reinforcedBottom: true,
        fingerHoles: true,
        flavorDividers: false,
      },
    },
    {
      key: 'sleeve_promo',
      presetName: 'Sleeve Promo (Wrap, Recycled GD2)',
      patch: {
        packagingType: 'sleeve_pack',
        outerMaterial: 'recyclable_gd2',
        materialWeight: '350 g/m²',
        printingMethod: 'digital',
        colorsCount: 4,
        coatingOption: 'matte',
        reinforcedBottom: false,
        fingerHoles: true,
        flavorDividers: false,
      },
    },
  ];

  return presets.map((p) => {
    const calc = (qty: number) =>
      calculateCostBreakdown({
        ...baseSpecs,
        ...p.patch,
        costSettings: { ...baseSpecs.costSettings, orderQuantity: qty },
      }).quotedPricePerUnitUsd;

    return {
      presetName: p.presetName,
      key: p.key,
      unit1000: calc(1000),
      unit5000: calc(5000),
      unit10000: calc(10000),
    };
  });
}
