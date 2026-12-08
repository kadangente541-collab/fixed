export type ScenarioCode =
  | 'BASE_CASE'
  | 'BULL_CASE'
  | 'BEAR_CASE'
  | 'STRESS_TEST'
  | 'RECOVERY_CASE';

export interface ScenarioParameters {
  scenario: ScenarioCode;
  label: string;
  description: string;
  capexGrowthMultiplier: number; // Scales asset acquisition costs
  costSkewSigma: number; // Log-normal sigma controlling right-skewness
  utilizationAlpha: number; // Beta(alpha, beta) for utilization rates
  utilizationBeta: number;
  maintenancePoissonLambda: number; // Expected maintenance WOs per cycle
  downtimeRateMultiplier: number; // Multiplier for corrective downtime
  impairmentProbability: number; // Probability of PSAK 48 impairment trigger
  revaluationProbability: number; // Probability of fair value uplift
  disposalProbability: number; // Probability of retirement / sale
  leaseIbrAnnualBasePct: number; // PSAK 116 Incremental Borrowing Rate %
  paymentDelayProbability: number; // Delinquent / rescheduled lease or AP event prob
  seasonalityAmplitude: number; // Seasonal cyclical wave amplitude
  shockIntensity: number; // Stress/recovery mid-series shock factor
}

export const SCENARIO_PRESETS: Record<ScenarioCode, ScenarioParameters> = {
  BASE_CASE: {
    scenario: 'BASE_CASE',
    label: 'Base Case (Steady Operations)',
    description: 'Normal enterprise CAPEX expansion, historical failure rates, and stable 8.8% PSAK 116 borrowing costs.',
    capexGrowthMultiplier: 1.0,
    costSkewSigma: 0.72,
    utilizationAlpha: 7.2,
    utilizationBeta: 1.8,
    maintenancePoissonLambda: 0.35,
    downtimeRateMultiplier: 1.0,
    impairmentProbability: 0.04,
    revaluationProbability: 0.05,
    disposalProbability: 0.06,
    leaseIbrAnnualBasePct: 8.8,
    paymentDelayProbability: 0.05,
    seasonalityAmplitude: 0.14,
    shockIntensity: 0.0,
  },
  BULL_CASE: {
    scenario: 'BULL_CASE',
    label: 'Bull Case (Aggressive Expansion)',
    description: 'High CAPEX deployment (+32%), elevated utilization (~88%), lower downtime, and upward asset revaluations.',
    capexGrowthMultiplier: 1.32,
    costSkewSigma: 0.85,
    utilizationAlpha: 9.5,
    utilizationBeta: 1.3,
    maintenancePoissonLambda: 0.28,
    downtimeRateMultiplier: 0.72,
    impairmentProbability: 0.015,
    revaluationProbability: 0.14,
    disposalProbability: 0.04,
    leaseIbrAnnualBasePct: 7.6,
    paymentDelayProbability: 0.02,
    seasonalityAmplitude: 0.18,
    shockIntensity: 0.12,
  },
  BEAR_CASE: {
    scenario: 'BEAR_CASE',
    label: 'Bear Case (Macro Contraction)',
    description: 'Compressed CAPEX (-24%), lower fleet utilization (~64%), elevated borrowing rates (10.5%), and higher impairment.',
    capexGrowthMultiplier: 0.76,
    costSkewSigma: 0.65,
    utilizationAlpha: 4.5,
    utilizationBeta: 2.6,
    maintenancePoissonLambda: 0.48,
    downtimeRateMultiplier: 1.35,
    impairmentProbability: 0.14,
    revaluationProbability: 0.02,
    disposalProbability: 0.11,
    leaseIbrAnnualBasePct: 10.5,
    paymentDelayProbability: 0.14,
    seasonalityAmplitude: 0.12,
    shockIntensity: -0.18,
  },
  STRESS_TEST: {
    scenario: 'STRESS_TEST',
    label: 'Stress Test (Extreme Shock & Outliers)',
    description: 'Heavy-tail cost spikes, severe operational downtime, 25% CGU impairment probability, and 12.2% IBR stress.',
    capexGrowthMultiplier: 0.65,
    costSkewSigma: 1.15,
    utilizationAlpha: 3.1,
    utilizationBeta: 3.2,
    maintenancePoissonLambda: 0.82,
    downtimeRateMultiplier: 2.1,
    impairmentProbability: 0.25,
    revaluationProbability: 0.01,
    disposalProbability: 0.18,
    leaseIbrAnnualBasePct: 12.2,
    paymentDelayProbability: 0.26,
    seasonalityAmplitude: 0.28,
    shockIntensity: -0.35,
  },
  RECOVERY_CASE: {
    scenario: 'RECOVERY_CASE',
    label: 'Recovery Case (V-Shape Rebound)',
    description: 'Early-period dip followed by strong Q3–Q4 turnaround in utilization, backlog clearance, and asset optimization.',
    capexGrowthMultiplier: 1.14,
    costSkewSigma: 0.78,
    utilizationAlpha: 6.4,
    utilizationBeta: 1.9,
    maintenancePoissonLambda: 0.42,
    downtimeRateMultiplier: 0.9,
    impairmentProbability: 0.06,
    revaluationProbability: 0.09,
    disposalProbability: 0.07,
    leaseIbrAnnualBasePct: 9.1,
    paymentDelayProbability: 0.07,
    seasonalityAmplitude: 0.22,
    shockIntensity: 0.25,
  },
};

export function resolveScenarioParams(
  scenario: ScenarioCode,
  overrides?: Partial<ScenarioParameters>
): ScenarioParameters {
  const base = SCENARIO_PRESETS[scenario] || SCENARIO_PRESETS.BASE_CASE;
  return {
    ...base,
    ...(overrides || {}),
    scenario: base.scenario,
  };
}

/**
 * Evaluates temporal scenario shock curve at progressRatio in [0, 1].
 */
export function scenarioShockMultiplier(params: ScenarioParameters, progressRatio: number): number {
  if (params.scenario === 'STRESS_TEST') {
    // Sharp crisis trough around progress 0.45-0.65
    const dist = Math.abs(progressRatio - 0.55);
    const shockDrop = dist < 0.25 ? 1 + params.shockIntensity * (1 - dist / 0.25) : 1;
    return Math.max(0.45, shockDrop);
  }
  if (params.scenario === 'RECOVERY_CASE') {
    // Early contraction (-15%) recovering to +20% by end of horizon
    return progressRatio < 0.35
      ? 0.85 + 0.15 * (progressRatio / 0.35)
      : 1.0 + params.shockIntensity * ((progressRatio - 0.35) / 0.65);
  }
  if (params.scenario === 'BULL_CASE') {
    return 1 + params.shockIntensity * progressRatio;
  }
  if (params.scenario === 'BEAR_CASE') {
    return Math.max(0.65, 1 + params.shockIntensity * progressRatio);
  }
  return 1.0;
}
