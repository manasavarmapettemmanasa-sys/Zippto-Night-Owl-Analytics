export type DatasetStatus = 'empty' | 'processing' | 'ready' | 'error';

export type OrderType = 'all' | 'night' | 'day';

export type ExperimentGroupFilter = 'all' | 'treatment' | 'control' | 'unassigned';

export interface DashboardFilters {
  city?: string;
  dateFrom?: string;
  dateTo?: string;
  week?: string;
  orderType?: OrderType;
  experimentGroup?: ExperimentGroupFilter;
}

export interface FileInventoryItem {
  expectedName: string;
  matchedName: string | null;
  present: boolean;
  sizeBytes: number;
  rowCount: number | null;
  columns: string[];
  previewRows: Record<string, string>[];
}

export interface ColumnMappingEntry {
  role: string;
  detectedColumn: string | null;
  sourceFile: string;
  status: 'mapped' | 'derived' | 'missing';
  note: string;
}

export interface CitySpellingCorrection {
  rawValue: string;
  normalizedCity: string;
  rowCount: number;
  reason: string;
}

export interface TimezoneSystemSummary {
  sourceSystem: string;
  totalRows: number;
  explicitUtcCount: number;
  explicitIstCount: number;
  naiveTimestampCount: number;
  inferredTimezone: 'UTC' | 'IST' | 'Mixed';
  peakHourBeforeConversion: number | null;
  peakHourAfterConversion: number | null;
  decisionRationale: string;
  convertedRows: number;
}

export interface MissingValueEntry {
  file: string;
  column: string;
  missingCount: number;
  missingPct: number;
  handling: string;
}

export interface DataTypeIssueEntry {
  file: string;
  column: string;
  invalidCount: number;
  sampleBadValues: string[];
  handling: string;
}

export interface CleaningDecision {
  id: string;
  category: string;
  issue: string;
  action: string;
  rowsAffected: number;
  rationale: string;
}

export interface CleaningReport {
  originalOrderRows: number;
  rawDeliveredRows: number;
  rawRefundRows: number;
  rawCancelledRows: number;
  rawTestRows: number;
  duplicateRowsIdentified: number;
  duplicateRowsRemoved: number;
  duplicateBreakdown: {
    deliveredNonTest: number;
    deliveredTest: number;
    refunds: number;
    cancelledNonTest: number;
    cancelledTest: number;
    substantiveConflicts: number;
  };
  testOrdersIdentified: number;
  testOrdersRemoved: number;
  testOrdersBreakdown: {
    rawTotal: number;
    uniqueDelivered: number;
    uniqueCancelled: number;
    uniqueRefunded: number;
    regexFalsePositives: number;
  };
  refundRowsIdentified: number;
  uniqueRefundRows: number;
  refundRowsLinked: number;
  refundRowsLinkedToPostLaunch: number;
  refundRowsOrphaned: number;
  refundTotalGmvAll16Weeks: number;
  refundSampleLinks: {
    refundOrderId: string;
    originalOrderId: string;
    city: string;
    refundAmount: number;
    originalGmv: number | null;
    linked: boolean;
    orderType: 'Night' | 'Day' | 'Unknown';
  }[];
  nonDeliveredRowsExcluded: number;
  cityCorrectionsCount: number;
  cityCorrectionsRawCount: number;
  cityRawDistinctCount: number;
  cityCanonicalDistinctCount: number;
  cityCorrections: CitySpellingCorrection[];
  cityCorrectionsRaw: CitySpellingCorrection[];
  utcTimestampsIdentified: number;
  utcTimestampsConverted: number;
  timezoneBySystem: TimezoneSystemSummary[];
  missingValues: MissingValueEntry[];
  missingValuesExplained: {
    column: string;
    missingCount: number;
    missingOnDelivered: number;
    explanation: string;
  }[];
  dataTypeIssues: DataTypeIssueEntry[];
  accidentalRemovalAudit: {
    check: string;
    result: string;
    status: 'passed' | 'warning' | 'unresolved';
    detail: string;
  }[];
  finalCleanedDeliveredAll16Weeks: number;
  finalCleanedDeliveredSinceLaunch: number;
  reconciliationDiff: number;
  launchDateIst: string;
  minDateIst: string | null;
  maxDateIst: string | null;
  totalWeeksCovered: number;
  postLaunchWeeksCovered: number;
  decisions: CleaningDecision[];
  beforeAfterComparison: {
    metric: string;
    before: string;
    after: string;
    delta: string;
  }[];
}

export interface CostParameters {
  grossMarginPct: number;
  packagingCostPerOrder: number;
  nightStoreCostPerStoreNight: number;
  currency: string;
  source: 'cost_sheet.json' | 'documented_defaults_missing_file';
  rawCostSheet: Record<string, unknown> | null;
  hourlyRiderCosts: { hour: number; riderCost: number; ordersObserved?: number }[];
  riderCostSource: 'cost_rider_by_hour.csv' | 'missing';
  limitations: string[];
}

export interface ExecutiveKpis {
  totalDeliveredOrders: number;
  totalGmv: number;
  totalDiscounts: number;
  totalDeliveryFees: number;
  totalRefunds: number;
  netGmv: number;
  nightOrders: number;
  dayOrders: number;
  nightOrderPct: number;
  dayOrderPct: number;
  nightNetRevenue: number;
  dayNetRevenue: number;
  nightRiderCost: number;
  dayRiderCost: number;
  nightPackagingCost: number;
  dayPackagingCost: number;
  nightStoreOverhead: number;
  zeroOrderStoreNightsCost: number;
  totalStoreNights: number;
  zeroOrderStoreNights: number;
  activeStoreNights: number;
  nightContributionMargin: number;
  dayContributionMargin: number;
  nightCmPerOrder: number;
  dayCmPerOrder: number;
  nightRepeatRate: number;
  averageOrderValue: number;
  nightAov: number;
  dayAov: number;
  nightOnTimePct: number;
  dayOnTimePct: number;
  overallOnTimePct: number;
  nightRefundRatePct: number;
  dayRefundRatePct: number;
  overallRefundRatePct: number;
  hasDeliveryFeeData: boolean;
  hasDiscountData: boolean;
  hasOnTimeData: boolean;
  hasRefundData: boolean;
}

export interface SegmentComparisonRow {
  segment: 'Night' | 'Day';
  orders: number;
  sharePct: number;
  gmv: number;
  refunds: number;
  netGmv: number;
  discounts: number;
  deliveryFees: number;
  netRevenue: number;
  riderCost: number;
  packagingCost: number;
  nightStoreCost: number;
  contributionMargin: number;
  cmPerOrder: number;
  aov: number;
  onTimePct: number | null;
  refundRatePct: number;
}

export interface HourlyMetricRow {
  hour: number;
  hourLabel: string;
  isNight: boolean;
  orders: number;
  gmv: number;
  netGmv: number;
  aov: number;
  netRevenue: number;
  riderCostUnit: number;
  riderCostTotal: number;
  packagingCostTotal: number;
  storeOverheadAllocated: number;
  contributionMargin: number;
  cmPerOrder: number;
  onTimePct: number | null;
  refundRatePct: number;
}

export interface CityMetricRow {
  rank: number;
  city: string;
  totalOrders: number;
  nightOrders: number;
  dayOrders: number;
  nightSharePct: number;
  gmv: number;
  refunds: number;
  netGmv: number;
  nightNetRevenue: number;
  dayNetRevenue: number;
  nightRiderCost: number;
  nightPackagingCost: number;
  nightStoresEnabled: number;
  storeNights: number;
  zeroOrderStoreNights: number;
  nightStoreOverhead: number;
  nightContributionMargin: number;
  dayContributionMargin: number;
  totalContributionMargin: number;
  nightCmPerOrder: number;
  dayCmPerOrder: number;
  nightAov: number;
  dayAov: number;
  onTimePct: number | null;
  refundRatePct: number;
}

export interface StoreNightRow {
  storeId: string;
  city: string;
  nightEnabled: boolean;
  storeNights: number;
  activeNights: number;
  zeroOrderNights: number;
  nightOrders: number;
  avgOrdersPerNight: number;
  nightGmv: number;
  nightNetRevenue: number;
  nightRiderCost: number;
  nightPackagingCost: number;
  nightStoreOverhead: number;
  contributionMargin: number;
  cmPerOrder: number;
  utilizationPct: number;
}

export interface WeeklyTrendRow {
  week: string;
  weekStart: string;
  isPostLaunch: boolean;
  totalOrders: number;
  nightOrders: number;
  dayOrders: number;
  nightSharePct: number;
  gmv: number;
  netGmv: number;
  nightCm: number;
  dayCm: number;
  nightCmPerOrder: number;
  activeNightCustomers: number;
}

export interface CustomerAnalytics {
  totalUniqueCustomers: number;
  customersWithNightOrder: number;
  customersWithTwoPlusNightOrders: number;
  nightRepeatRatePct: number;
  returningCustomerRatePct: number;
  avgOrdersPerCustomer: number;
  avgNightOrdersPerNightCustomer: number;
  behaviorSegments: {
    segment: string;
    customers: number;
    sharePct: number;
    orders: number;
    gmv: number;
    avgOrdersPerUser: number;
  }[];
  frequencyDistribution: {
    bucket: string;
    nightCustomers: number;
    allCustomers: number;
  }[];
  cohortRetention: {
    cohortWeek: string;
    customers: number;
    week0: number;
    week1: number | null;
    week2: number | null;
    week3: number | null;
    week4: number | null;
  }[];
}

export interface ExperimentGroupStats {
  group: 'treatment' | 'control';
  label: string;
  assignedUsers: number;
  convertingUsers: number;
  conversionRatePct: number;
  nightOrders: number;
  dayOrders: number;
  nightOrdersPerUser: number;
  avgOrdersPerConverter: number;
  nightGmv: number;
  nightNetRevenue: number;
  nightAov: number;
  nightContributionMargin: number;
  cmPerAssignedUser: number;
  cmPerOrder: number;
  deliveryFeesCollected: number;
  avgUserVariance: number;
}

export interface ExperimentAnalysis {
  available: boolean;
  unitOfAnalysis: string;
  treatmentLabel: string;
  controlLabel: string;
  treatment: ExperimentGroupStats | null;
  control: ExperimentGroupStats | null;
  absoluteLiftOrdersPerUser: number | null;
  relativeLiftPct: number | null;
  conversionLiftPctPts: number | null;
  aovDiff: number | null;
  cmPerUserDiff: number | null;
  ordersPerUserTest: {
    testName: string;
    statistic: number;
    df: number;
    pValue: number;
    ci95Low: number;
    ci95High: number;
    significantAt05: boolean;
  } | null;
  conversionRateTest: {
    testName: string;
    statistic: number;
    pValue: number;
    ci95Low: number;
    ci95High: number;
    significantAt05: boolean;
  } | null;
  cmPerUserTest: {
    testName: string;
    statistic: number;
    df: number;
    pValue: number;
    ci95Low: number;
    ci95High: number;
    significantAt05: boolean;
  } | null;
  randomizationChecks: {
    check: string;
    metric: string;
    treatmentValue: string;
    controlValue: string;
    pValue: number | null;
    status: 'balanced' | 'warning' | 'unavailable';
    note: string;
  }[];
  weeklyTrends: {
    week: string;
    weekIndex: number;
    treatmentOrdersPerUser: number;
    controlOrdersPerUser: number;
    liftPct: number;
    treatmentCmPerUser: number;
    controlCmPerUser: number;
  }[];
  noveltyAssessment: string;
  profitabilityVerdict: string;
  limitations: string[];
}

export interface SqlQuestionResult {
  id: string;
  number: number;
  question: string;
  scope: string;
  explanation: string;
  beginnerExplanation?: string;
  businessInsight?: string;
  validationStatus?: 'verified' | 'fixed' | 'unresolved' | 'pending';
  validationNotes?: string;
  pythonCrossCheck?: string;
  bugFoundAndFixed?: string | null;
  sql: string;
  answerHeadline: string;
  answerDetail: string;
  available: boolean;
  columns: string[];
  rows: Record<string, string | number | null>[];
  chartType: 'bar' | 'horizontalBar' | 'pie' | 'line' | 'none';
  chartKeys?: { x: string; y: string; y2?: string; label?: string };
}

export interface ForecastResult {
  available: boolean;
  method: string;
  assumptions: string[];
  limitations: string[];
  weeklyForecast: {
    label: string;
    isForecast: boolean;
    actualNightOrders: number | null;
    forecastNightOrders: number | null;
    ciLow: number | null;
    ciHigh: number | null;
    forecastNightCm: number | null;
  }[];
  hourlyProjection: {
    hour: number;
    hourLabel: string;
    historicalAvgOrders: number;
    projectedOrdersPerDay: number;
    isNight: boolean;
  }[];
  repeatRateProjection: {
    period: string;
    isForecast: boolean;
    repeatRatePct: number;
  }[];
}

export interface ValidationCheckItem {
  id: string;
  area: string;
  expectedLogic: string;
  actualResult: string;
  status: 'passed' | 'warning' | 'unresolved' | 'pending';
  notes: string;
}

export interface CfoReportSummary {
  available: boolean;
  decision: 'CONTINUE' | 'MODIFY' | 'STOP' | 'PENDING_DATA';
  decisionTitle: string;
  executiveSummary: string;
  keyInsights: { title: string; evidence: string; implication: string }[];
  risks: { risk: string; severity: 'High' | 'Medium' | 'Low'; mitigation: string }[];
  actionPlan: { phase: string; action: string; targetMetric: string }[];
  limitations: string[];
}

export interface UnitEconomicsPnlSummary {
  orders: number;
  grossGmv: number;
  discounts: number;
  deliveryFees: number;
  refundsGmv: number;
  netGmv: number;
  goodsGrossMarginLiteral: number;
  goodsGrossMarginAdj: number;
  refundMarginImpact: number;
  netRevenueLiteral: number;
  netRevenueAdj: number;
  netRevenueFullRefundHypothetical: number;
  riderCost: number;
  riderCostPerOrder: number;
  packagingCost: number;
  packagingCostPerOrder: number;
  totalVariableCost: number;
  totalFixedCost: number;
  totalOperatingCost: number;
  cmBeforeStoreLiteral: number;
  cmBeforeStoreAdj: number;
  cmBeforeStorePerOrderLiteral: number;
  cmBeforeStorePerOrderAdj: number;
  contributionMarginLiteral: number;
  contributionMarginAdj: number;
  cmPerOrderLiteral: number;
  cmPerOrderAdj: number;
  aovGross: number;
  avgDiscountPerOrder: number;
  avgDeliveryFeePerOrder: number;
  refundRatePct: number;
  ordersPerStoreNight: number | null;
}

export interface UnitEconomicsCityRow {
  city: string;
  nightStoresEnabled: number;
  storeNights: number;
  activeStoreNights: number;
  zeroOrderStoreNights: number;
  nightOrders: number;
  dayOrders: number;
  ordersPerStoreNight: number;
  nightGrossGmv: number;
  nightDiscounts: number;
  nightDeliveryFees: number;
  nightRefundsGmv: number;
  nightNetRevenueAdj: number;
  nightNetRevenueLiteral: number;
  nightRiderCost: number;
  nightPackagingCost: number;
  nightVariableCost: number;
  nightFixedOverhead: number;
  nightTotalOpCost: number;
  nightCmAdj: number;
  nightCmLiteral: number;
  nightCmPerOrderAdj: number;
  nightCmPerOrderLiteral: number;
  nightCmBeforeStorePerOrderAdj: number;
  nightCmBeforeStorePerOrderLiteral: number;
  breakEvenOrdersPerSnAdj: number | null;
  breakEvenOrdersPerSnLiteral: number | null;
  additionalOrdersNeededPerSnAdj: number | null;
  additionalOrdersNeededPerSnLiteral: number | null;
  dayGrossGmv: number;
  dayNetRevenueAdj: number;
  dayNetRevenueLiteral: number;
  dayVariableCost: number;
  dayCmAdj: number;
  dayCmLiteral: number;
  dayCmPerOrderAdj: number;
  dayCmPerOrderLiteral: number;
  nightProfitRank: number;
}

export interface UnitEconomicsStoreRow {
  profitRank: number;
  storeId: string;
  city: string;
  nightEnabled: boolean;
  storeNights: number;
  activeNights: number;
  zeroOrderNights: number;
  utilizationPct: number;
  nightOrders: number;
  ordersPerNight: number;
  nightGrossGmv: number;
  nightDiscounts: number;
  nightDeliveryFees: number;
  nightRefundsGmv: number;
  nightNetRevenueAdj: number;
  nightNetRevenueLiteral: number;
  nightRiderCost: number;
  nightPackagingCost: number;
  nightVariableCost: number;
  nightFixedOverhead: number;
  nightTotalOpCost: number;
  nightCmAdj: number;
  nightCmLiteral: number;
  nightCmPerOrderAdj: number;
  nightCmPerOrderLiteral: number;
  cmBeforeStorePerOrderAdj: number;
  breakEvenOrdersPerNightAdj: number | null;
  additionalOrdersNeededPerNightAdj: number | null;
  isProfitableAdj: boolean;
  isProfitableLiteral: boolean;
}

export interface UnitEconomicsFeeCohortRow {
  cohort: string;
  orders: number;
  shareOfNightPct: number;
  avgDeliveryFee: number;
  totalDeliveryFees: number;
  avgDiscount: number;
  cmBeforeStorePerOrderAdj: number;
  cmBeforeStorePerOrderLiteral: number;
  breakEvenOrdersPerSnAdj: number | null;
  breakEvenOrdersPerSnLiteral: number | null;
}

export interface UnitEconomicsSensitivityRow {
  ordersPerStoreNight: number;
  label: string;
  projectedNightOrders: number;
  cmBeforeStorePerOrderAdj: number;
  totalNightCmAdj: number;
  cmPerOrderAdj: number;
  totalNightCmLiteral: number;
  cmPerOrderLiteral: number;
  isProfitableAdj: boolean;
}

export interface UnitEconomicsWeeklyRow {
  week: string;
  weekStart: string;
  isPostLaunch: boolean;
  daysInRange: number;
  storeNights: number;
  nightOrders: number;
  dayOrders: number;
  ordersPerStoreNight: number;
  nightNetRevenueAdj: number;
  nightNetRevenueLiteral: number;
  nightVariableCost: number;
  nightFixedOverhead: number;
  nightTotalOpCost: number;
  nightCmAdj: number;
  nightCmLiteral: number;
  nightCmPerOrderAdj: number;
  nightCmPerOrderLiteral: number;
  dayNetRevenueAdj: number;
  dayVariableCost: number;
  dayCmAdj: number;
  dayCmPerOrderAdj: number;
}

export interface UnitEconomicsValidationCheck {
  id: string;
  metric: string;
  formula: string;
  appValue: string;
  sqlReference: string;
  difference: string;
  status: 'passed' | 'warning' | 'unresolved';
  notes: string;
}

export interface UnitEconomicsReport {
  available: boolean;
  dateFrom: string | null;
  dateTo: string | null;
  operatingDays: number;
  nightEnabledStoresCount: number;
  dayOnlyStoresCount: number;
  totalStoresCount: number;
  totalStoreNights: number;
  activeStoreNights: number;
  zeroOrderStoreNights: number;
  nightOrdersOnDisabledStores: number;
  edgeCases: {
    ordersRefundGtGmv: number;
    ordersNetAfterRefundDiscountNegative: number;
    ordersGrossAfterDiscountNegative: number;
  };
  costInputs: {
    grossMarginPct: number;
    packagingCostPerOrder: number;
    nightStoreCostPerStoreNight: number;
    riderCostNight: number;
    riderCostShoulder: number;
    riderCostDay: number;
    sourceCostSheet: string;
    sourceRiderCsv: string;
  };
  night: UnitEconomicsPnlSummary;
  day: UnitEconomicsPnlSummary;
  combined: UnitEconomicsPnlSummary;
  cities: UnitEconomicsCityRow[];
  stores: UnitEconomicsStoreRow[];
  bestStore: UnitEconomicsStoreRow | null;
  worstStore: UnitEconomicsStoreRow | null;
  feeCohorts: UnitEconomicsFeeCohortRow[];
  dayAvgDeliveryFee: number;
  breakEven: {
    currentOrdersPerStoreNight: number;
    breakEvenOrdersPerSnAdj: number | null;
    additionalOrdersNeededPerSnAdj: number | null;
    breakEvenOrdersPerSnLiteral: number | null;
    additionalOrdersNeededPerSnLiteral: number | null;
    controlFeeBreakEvenOrdersPerSnAdj: number | null;
    freeDeliveryBreakEvenOrdersPerSnAdj: number | null;
    volumeLiftRequiredPctAdj: number | null;
    totalAdditionalNightOrdersNeededAdj: number | null;
    sensitivity: UnitEconomicsSensitivityRow[];
  };
  weekly: UnitEconomicsWeeklyRow[];
  validationChecks: UnitEconomicsValidationCheck[];
  unresolvedIssues: { severity: 'high' | 'medium' | 'info'; area: string; issue: string; impact: string }[];
  costDrivers: { driver: string; amountInr: number; shareOfOpCostPct: number; perNightOrder: number; explanation: string }[];
  businessExplanation: {
    verdict: string;
    whyParagraphs: string[];
    levers: { lever: string; evidence: string; estimatedImpact: string }[];
  };
}

export interface ExperimentDetailedGroupMetrics {
  group: 'treatment' | 'control';
  label: string;
  assignedUsers: number;
  convertingUsers: number;
  conversionRatePct: number;
  repeatNightUsers: number;
  repeatRateAmongConvertersPct: number;
  repeatRateAmongAssignedPct: number;
  nightOrders: number;
  nightOrdersPerUser: number;
  avgOrdersPerConverter: number;
  dayOrdersPerUser: number;
  nightGmv: number;
  gmvPerAssignedUser: number;
  nightAov: number;
  discounts: number;
  deliveryFeesCollected: number;
  refundsGmv: number;
  refundRatePct: number;
  netRevenueAdj: number;
  netRevenuePerUserAdj: number;
  netRevenueLiteral: number;
  riderCost: number;
  packagingCost: number;
  contributionMarginAdj: number;
  cmPerAssignedUserAdj: number;
  cmPerOrderAdj: number;
  contributionMarginLiteral: number;
  cmPerAssignedUserLiteral: number;
}

export interface ExperimentStatTestRow {
  metric: string;
  testName: string;
  treatmentValue: string;
  controlValue: string;
  diffLabel: string;
  diffNumeric: number;
  statisticLabel: string;
  pValue: number;
  ci95Low: number;
  ci95High: number;
  ci95Unit: string;
  effectSizeLabel: string;
  achievedPowerPct: number;
  mdeLabel: string;
  significantAt05: boolean;
  interpretation: string;
}

export interface ExperimentWeeklyRow {
  week: string;
  weekStart: string;
  weekIndex: number;
  treatmentOrders: number;
  controlOrders: number;
  treatmentOrdersPerUser: number;
  controlOrdersPerUser: number;
  liftPct: number;
  treatmentConvPct: number;
  controlConvPct: number;
  treatmentNrPerUser: number;
  controlNrPerUser: number;
  treatmentCmPerUser: number;
  controlCmPerUser: number;
}

export interface ExperimentSliceRow {
  segment: string;
  treatmentUsers: number;
  controlUsers: number;
  treatmentOrders: number;
  controlOrders: number;
  treatmentOpu: number;
  controlOpu: number;
  relativeLiftPct: number;
  treatmentConvPct: number;
  controlConvPct: number;
  treatmentCmPerUser: number;
  controlCmPerUser: number;
  cmPerUserDiff: number;
  opuPValue: number;
  significantAt05: boolean;
}

export interface ExperimentFullReport {
  available: boolean;
  unitOfAnalysis: string;
  dateFrom: string | null;
  dateTo: string | null;
  weeksObserved: number;
  dataValidation: {
    totalAssignmentRows: number;
    uniqueAssignedCustomers: number;
    treatmentCount: number;
    controlCount: number;
    duplicateCustomerRows: number;
    multiGroupConflicts: number;
    missingCustomerIds: number;
    missingGroupValues: number;
    invalidGroupValues: number;
    assignedDates: { date: string; count: number }[];
    assignedNotInCustomers: number;
    customersNotInAssignment: number;
    unassignedDeliveredOrders: number;
    allChecksClean: boolean;
  };
  treatment: ExperimentDetailedGroupMetrics;
  control: ExperimentDetailedGroupMetrics;
  headline: {
    absoluteLiftOpu: number;
    relativeLiftPct: number;
    conversionLiftPctPts: number;
    repeatRateLiftPctPts: number;
    aovDiff: number;
    gmvPerUserDiff: number;
    nrPerUserDiff: number;
    cmPerUserDiffAdj: number;
    cmPerUserDiffLiteral: number;
    refundRateDiffPctPts: number;
  };
  statisticalTests: ExperimentStatTestRow[];
  randomizationChecks: {
    check: string;
    metric: string;
    treatmentValue: string;
    controlValue: string;
    pValue: number | null;
    status: 'balanced' | 'warning' | 'unavailable';
    note: string;
  }[];
  weekly: ExperimentWeeklyRow[];
  novelty: {
    earlyAvgLiftPct: number;
    lateAvgLiftPct: number;
    decayPctPts: number;
    week1LiftPct: number;
    finalWeekLiftPct: number;
    sufficientDurationForLongTerm: boolean;
    assessment: string;
  };
  financialImpact: {
    normalizedArmSize: number;
    controlFeePerOrder: number;
    expectedControlOrdersNormalized: number;
    actualTreatmentOrders: number;
    incrementalOrders: number;
    feesWaivedAllTreatmentOrders: number;
    feesWaivedBaselineOrdersOnly: number;
    controlFeesCollectedActual: number;
    incrementalGmv: number;
    incrementalGoodsMarginNetOfDiscRef: number;
    incrementalNetRevenueAdj: number;
    incrementalRiderCost: number;
    incrementalPackagingCost: number;
    incrementalRefundGmv: number;
    cmGainFromIncrementalOrdersExFee: number;
    netIncrementalCmAdj: number;
    netIncrementalCmLiteral: number;
    breakEvenIncrementalOrdersNeeded: number | null;
    breakEvenLiftPctNeeded: number | null;
    compensatesForFeeWaiver: boolean;
    waterfall: { step: string; value: number; kind: 'loss' | 'gain' | 'net' }[];
  };
  cityBreakdown: ExperimentSliceRow[];
  preLaunchSegments: ExperimentSliceRow[];
  validationChecks: {
    id: string;
    check: string;
    appValue: string;
    reference: string;
    difference: string;
    status: 'passed' | 'warning' | 'unresolved';
    notes: string;
  }[];
  unresolvedIssues: { severity: 'high' | 'medium' | 'info'; area: string; issue: string; impact: string }[];
  recommendations: {
    growthVerdict: string;
    financialVerdict: string;
    decision: 'STOP_BLANKET_FREE_DELIVERY' | 'TARGETED_TEST' | 'CONTINUE' | 'INCONCLUSIVE';
    decisionTitle: string;
    summary: string;
    actions: { title: string; evidence: string; recommendation: string }[];
  };
}

export interface ForecastingHistoricalWeek {
  weekLabel: string;
  weekStart: string;
  phase: 'pre_launch' | 'post_launch';
  daysObserved: number;
  dayOrders: number;
  nightOrders: number;
  nightGmv: number;
  nightDiscounts: number;
  nightFees: number;
  nightRefunds: number;
  nightAov: number;
  nightRiderCost: number;
  avgRiderCostPerOrder: number;
  nightPackagingCost: number;
  nightFixedOverhead: number;
  nightNetRevenueAdj: number;
  nightNetRevenueLiteral: number;
  nightCmAdj: number;
  nightCmLiteral: number;
  nightCmPerOrderAdj: number;
  refundRatePct: number;
  activeNightCustomers: number;
  repeatNightCustomers: number;
  repeatRatePct: number;
}

export interface ForecastingDailyPoint {
  date: string;
  dayOfWeek: string;
  nightOrders: number;
  ma7: number | null;
}

export interface ForecastingModelMetric {
  modelId: 'ma3' | 'ses_05' | 'linear' | 'dow_seasonal' | 'daily_ma7';
  modelName: string;
  granularity: 'weekly' | 'daily';
  trainPeriod: string;
  testPeriod: string;
  trainCount: number;
  testCount: number;
  mae: number;
  rmse: number;
  mapePct: number;
  isChampion: boolean;
  note: string;
  testPoints: { period: string; actual: number; predicted: number; absError: number; pctError: number }[];
}

export interface ForecastingWeekProjection {
  label: string;
  weekStart: string;
  isForecast: boolean;
  actualNightOrders: number | null;
  ma3Forecast: number | null;
  sesForecast: number | null;
  linearForecast: number | null;
  championForecast: number | null;
  ci95Low: number | null;
  ci95High: number | null;
  forecastNetRevenueAdj: number | null;
  forecastTotalCost: number | null;
  forecastCmAdj: number | null;
  forecastCmLiteral: number | null;
  forecastRiderCost: number | null;
  forecastPackagingCost: number | null;
  forecastFixedOverhead: number | null;
  forecastRefundImpact: number | null;
}

export interface ForecastingHorizonSummary {
  horizonWeeks: 4 | 8 | 12;
  forecastOrders: number;
  ci95LowOrders: number;
  ci95HighOrders: number;
  storeNights: number;
  ordersPerStoreNight: number;
  grossGmv: number;
  discounts: number;
  deliveryFees: number;
  refundsGmv: number;
  netRevenueAdj: number;
  netRevenueLiteral: number;
  riderCost: number;
  packagingCost: number;
  fixedOverhead: number;
  totalOperatingCost: number;
  cmAdj: number;
  cmLiteral: number;
  cmPerOrderAdj: number;
  cmPerOrderLiteral: number;
  isProfitableAdj: boolean;
}

export interface ForecastingCityRow {
  city: string;
  nightEnabledStores: number;
  currentOrdersPerSn: number;
  breakEvenOrdersPerSnAdj: number | null;
  additionalOrdersNeededPerSnAdj: number | null;
  forecast4wOrders: number;
  forecast8wOrders: number;
  forecast12wOrders: number;
  forecast8wCmAdj: number;
  forecast8wCmLiteral: number;
  weeklySeries: number[];
  recommendedAction: string;
  priority: 'keep_optimize' | 'fix_pricing' | 'pause_or_consolidate';
}

export interface ForecastingStoreRow {
  storeId: string;
  city: string;
  historical8wOrders: number;
  currentOrdersPerNight: number;
  historical8wCmAdj: number;
  forecast4wOrders: number;
  forecast8wOrders: number;
  forecast12wOrders: number;
  forecast8wCmAdj: number;
  forecast8wCmLiteral: number;
  breakEvenOrdersPerNightAdj: number | null;
  status: 'near_breakeven' | 'moderate_loss' | 'severe_loss';
}

export interface ForecastingScenarioRow {
  id: string;
  code: string;
  name: string;
  description: string;
  isHypothetical: boolean;
  horizonWeeks: number;
  activeStores: number;
  storeNights: number;
  orders: number;
  ordersPerStoreNight: number;
  grossGmv: number;
  discounts: number;
  deliveryFees: number;
  refundsGmv: number;
  netRevenueAdj: number;
  netRevenueLiteral: number;
  riderCost: number;
  packagingCost: number;
  fixedOverhead: number;
  totalOperatingCost: number;
  cmAdj: number;
  cmLiteral: number;
  cmPerOrderAdj: number;
  cmDeltaVsBaselineAdj: number;
  isProfitableAdj: boolean;
  isProfitableLiteral: boolean;
  assumptionsNote: string;
}

export interface ForecastingFullReport {
  available: boolean;
  dateFrom: string | null;
  dateTo: string | null;
  preLaunchWeeks: number;
  postLaunchWeeks: number;
  postLaunchDays: number;
  nightEnabledStoresCount: number;
  historicalWeeks: ForecastingHistoricalWeek[];
  dailyNightSeries: ForecastingDailyPoint[];
  cityWeeklyTrends: { weekLabel: string; weekStart: string; [city: string]: string | number }[];
  modelComparison: ForecastingModelMetric[];
  championModelId: 'ma3' | 'ses_05' | 'linear';
  championModelName: string;
  seasonalityAudit: {
    lag7Autocorrelation: number;
    dowAverages: { dow: string; avgOrders: number; observations: number }[];
    ma7TestMapePct: number;
    dowSeasonalTestMapePct: number;
    reliableSeasonalityDetected: boolean;
    assessment: string;
  };
  timelineSeries: ForecastingWeekProjection[];
  horizons: ForecastingHorizonSummary[];
  cityForecasts: ForecastingCityRow[];
  storeForecasts: ForecastingStoreRow[];
  scenarios: ForecastingScenarioRow[];
  bestScenarioId: string;
  worstScenarioId: string;
  baselineUnitParams: {
    horizonWeeks: number;
    daysInHorizon: number;
    activeStores: number;
    baselineOrders: number;
    baselineAov: number;
    baselineDiscountPctOfGmv: number;
    baselineRefundPctOfGmv: number;
    baselineAvgDeliveryFee: number;
    controlDeliveryFee: number;
    baselineAvgRiderCost: number;
    packagingCostPerOrder: number;
    grossMarginPct: number;
    storeNightOverhead: number;
    targetedFreeDeliverySharePct: number;
    storesOrderedWorstFirst: {
      storeId: string;
      city: string;
      orders8w: number;
      gmv8w: number;
      discounts8w: number;
      fees8w: number;
      refunds8w: number;
      rider8w: number;
      pkg8w: number;
      overhead8w: number;
      cmAdj8w: number;
      cmLit8w: number;
    }[];
  };
  breakEvenCurve: { ordersPerStoreNight: number; projectedOrders8w: number; cmAdj8w: number; cmAdjWithFee8w: number; cmAdjTop8Stores8w: number }[];
  validationChecks: { id: string; check: string; result: string; status: 'passed' | 'warning' | 'info'; notes: string }[];
  assumptions: string[];
  limitations: string[];
  strategicRecommendation: {
    headline: string;
    canGrowthAloneFixProfitability: boolean;
    growthAnswer: string;
    winningCombination: string;
    steps: { priority: string; action: string; estimated8wImpact: string; rationale: string }[];
  };
}

export interface AnalyticsSnapshotResponse {
  status: DatasetStatus;
  error: string | null;
  processingMessage: string | null;
  datasetMeta: {
    uploadedAt: string | null;
    sourceLabel: string | null;
    readmeExcerpt: string | null;
    questionsExcerpt: string | null;
    fileInventory: FileInventoryItem[];
    columnMappings: ColumnMappingEntry[];
    availableCities: string[];
    availableWeeks: string[];
    minDate: string | null;
    maxDate: string | null;
  };
  filtersApplied: DashboardFilters;
  costParams: CostParameters;
  cleaningReport: CleaningReport | null;
  kpis: ExecutiveKpis | null;
  segmentComparison: SegmentComparisonRow[];
  hourlyMetrics: HourlyMetricRow[];
  cityMetrics: CityMetricRow[];
  storeMetrics: StoreNightRow[];
  weeklyTrends: WeeklyTrendRow[];
  customerAnalytics: CustomerAnalytics | null;
  experiment: ExperimentAnalysis | null;
  experimentReport?: ExperimentFullReport | null;
  sqlQuestions: SqlQuestionResult[];
  unitEconomics?: UnitEconomicsReport | null;
  forecast: ForecastResult | null;
  forecastReport?: ForecastingFullReport | null;
  cfoReport: CfoReportSummary | null;
  validationChecks: ValidationCheckItem[];
}

export interface ExplorerResponse {
  total: number;
  page: number;
  pageSize: number;
  rows: {
    orderId: string;
    customerId: string;
    storeId: string;
    city: string;
    orderDateIst: string;
    hourIst: number;
    week: string;
    orderType: 'Night' | 'Day';
    experimentGroup: string;
    gmv: number;
    discount: number;
    deliveryFee: number;
    refundAmount: number;
    netRevenue: number;
    riderCost: number;
    packagingCost: number;
    contributionMargin: number;
    onTime: boolean | null;
    sourceSystem: string;
    wasUtcConverted: boolean;
  }[];
}

export interface PowerBiDaxMeasure {
  name: string;
  table: string;
  format: string;
  formula: string;
  definition: string;
  validatedValue: string;
}

export interface PowerBiTableMeta {
  name: string;
  role: 'Fact' | 'Dimension' | 'Summary';
  grain: string;
  primaryKey: string;
  foreignKeys: string[];
  estimatedRows: number;
  description: string;
}

export interface PowerBiRelationshipMeta {
  fromTable: string;
  fromColumn: string;
  toTable: string;
  toColumn: string;
  cardinality: string;
  crossFilter: 'Single' | 'Both';
  active: boolean;
  note: string;
}

export interface PowerBiPageSpec {
  pageNumber: number;
  title: string;
  objective: string;
  kpis: string[];
  slicers: string[];
  pageFilters: string[];
  visuals: {
    visualType: string;
    title: string;
    dataset: string;
    axis: string;
    values: string;
    notes: string;
  }[];
  businessExplanation: string;
}

export interface PowerBiDataDictionaryRow {
  table: string;
  column: string;
  dataType: string;
  keyRole: string;
  description: string;
}

export interface PowerBiReconciliationRow {
  metric: string;
  powerBiDaxFormula: string;
  appValidatedValue: string;
  starSchemaValue: string;
  difference: string;
  status: 'matched' | 'note';
}

export interface PowerBiMetadataResponse {
  pbixNotice: string;
  tables: PowerBiTableMeta[];
  relationships: PowerBiRelationshipMeta[];
  daxMeasures: PowerBiDaxMeasure[];
  dataDictionary: PowerBiDataDictionaryRow[];
  dashboardPages: PowerBiPageSpec[];
  reconciliation: PowerBiReconciliationRow[];
  mermaidDiagram: string;
}

