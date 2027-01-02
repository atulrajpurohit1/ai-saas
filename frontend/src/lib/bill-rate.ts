// Bill Rate Calculator — pure pricing engine.
//
// Security-guard companies quote customers an hourly "bill rate". This derives
// that rate bottom-up from the company's own costs plus the profit margin they
// want to keep, for five service types.
//
// Margin is MARGIN ON REVENUE, not a markup on cost. The client confirmed:
// "a 20% margin means keeping $0.20 of every $1.00 of sales." So:
//
//   bill rate = total hourly cost / (1 - margin)
//
// e.g. a $20/hr cost at a 20% margin bills at $20 / 0.80 = $25.00/hr.
//
// No backend, no persistence: the page runs this in the browser and hands the
// result to the existing proposal builder. Keep this file free of React/DOM so
// the math stays independently verifiable.

export type BillRateType =
  | 'regular'
  | 'premium'
  | 'mobile_patrol'
  | 'executive_protection'
  | 'dedicated_patrol_car';

export type CostPeriod = 'week' | 'month';

export interface BillRateTypeInfo {
  key: BillRateType;
  label: string;
  blurb: string;
}

export const BILL_RATE_TYPES: BillRateTypeInfo[] = [
  {
    key: 'regular',
    label: 'Regular',
    blurb: 'Standard unarmed security officer on a fixed post.',
  },
  {
    key: 'premium',
    label: 'Premium',
    blurb: 'Armed or specialist officer with added certification and cover.',
  },
  {
    key: 'mobile_patrol',
    label: 'Mobile Patrol',
    blurb: 'Patrol vehicle shared across several stops on a route.',
  },
  {
    key: 'executive_protection',
    label: 'Executive Protection',
    blurb: 'Close-protection specialist with advanced training and equipment.',
  },
  {
    key: 'dedicated_patrol_car',
    label: 'Dedicated Mobile Patrol Car',
    blurb: 'A patrol vehicle assigned to a single client, not shared.',
  },
];

export function billRateTypeInfo(type: BillRateType): BillRateTypeInfo {
  return BILL_RATE_TYPES.find((t) => t.key === type) ?? BILL_RATE_TYPES[0];
}

// A periodic (fixed) cost the user enters per billing period. Each is spread
// across the post's billable hours to reach a per-hour figure.
export interface CostField {
  key: string;
  label: string;
  help?: string;
  // Part of the vehicle group, so it is divided across the stops a single
  // patrol car covers before being spread over the hours.
  vehicle?: boolean;
  // Which service types show this field.
  types: BillRateType[];
}

const ALL: BillRateType[] = [
  'regular',
  'premium',
  'mobile_patrol',
  'executive_protection',
  'dedicated_patrol_car',
];

const VEHICLE_TYPES: BillRateType[] = ['mobile_patrol', 'dedicated_patrol_car'];

// Ordered for display. The engine only cares about `vehicle` and the amounts;
// the page uses `types` to decide which boxes to show.
export const COST_FIELDS: CostField[] = [
  // Common operating costs — every type.
  {
    key: 'generalLiability',
    label: 'General liability insurance',
    help: 'Your insurance cost for this post.',
    types: ALL,
  },
  {
    key: 'uniformsEquipment',
    label: 'Uniforms & equipment',
    help: 'Uniforms, radios, flashlights, PPE.',
    types: ALL,
  },
  {
    key: 'trainingLicensing',
    label: 'Training & licensing',
    help: 'Guard cards, permits, ongoing training.',
    types: ALL,
  },
  {
    key: 'supervisionOverhead',
    label: 'Supervision & admin overhead',
    help: 'Field supervision, scheduling, back-office share.',
    types: ALL,
  },
  // Premium extras.
  {
    key: 'armedCertification',
    label: 'Armed / specialist certification',
    help: 'Firearms permits and specialist qualifications.',
    types: ['premium'],
  },
  {
    key: 'premiumInsurance',
    label: 'Armed-guard insurance surcharge',
    help: 'Extra liability cover an armed post carries.',
    types: ['premium'],
  },
  // Executive-protection extras.
  {
    key: 'advancedTraining',
    label: 'Advanced / specialist training',
    help: 'Close-protection and defensive training.',
    types: ['executive_protection'],
  },
  {
    key: 'protectiveEquipment',
    label: 'Protective equipment & comms',
    help: 'Body armor, secure communications, medical kit.',
    types: ['executive_protection'],
  },
  {
    key: 'epInsurance',
    label: 'Executive-protection liability insurance',
    help: 'Higher-limit cover for close-protection work.',
    types: ['executive_protection'],
  },
  // Vehicle group — mobile patrol & dedicated car.
  {
    key: 'vehicleLease',
    label: 'Vehicle lease / depreciation',
    vehicle: true,
    types: VEHICLE_TYPES,
  },
  { key: 'fuel', label: 'Fuel', vehicle: true, types: VEHICLE_TYPES },
  {
    key: 'vehicleMaintenance',
    label: 'Vehicle maintenance',
    vehicle: true,
    types: VEHICLE_TYPES,
  },
  {
    key: 'vehicleInsurance',
    label: 'Vehicle insurance',
    vehicle: true,
    types: VEHICLE_TYPES,
  },
];

const VEHICLE_KEYS = new Set(
  COST_FIELDS.filter((f) => f.vehicle).map((f) => f.key),
);

/** Cost fields shown for a given service type, in display order. */
export function costFieldsFor(type: BillRateType): CostField[] {
  return COST_FIELDS.filter((f) => f.types.includes(type));
}

/** Whether this type shares its vehicle across multiple stops. */
export function sharesVehicle(type: BillRateType): boolean {
  return type === 'mobile_patrol';
}

export interface BillRateInput {
  type: BillRateType;
  payRate: number; // guard pay, $/hour
  burdenPct: number; // payroll burden as % of pay (taxes, comp, benefits)
  marginPct: number; // desired profit margin, % of the bill rate
  period: CostPeriod; // the period the fixed costs and hours are entered in
  billableHours: number; // hours the post is covered in that period
  sharedStops: number; // stops one patrol car covers (mobile patrol); else 1
  costs: Record<string, number>; // fixed costs per period, keyed by CostField.key
}

export interface BillRateResult {
  valid: boolean;
  error?: string;
  payPerHour: number; // guard pay
  burdenPerHour: number; // payroll burden
  laborPerHour: number; // pay + burden
  fixedTotalPerPeriod: number; // all spread costs for the period (after sharing)
  vehiclePerPeriod: number; // vehicle portion after sharing, for the breakdown
  fixedPerHour: number; // fixed costs spread over the hours
  costPerHour: number; // total hourly cost
  profitPerHour: number; // margin in dollars per hour
  billRate: number; // the answer, $/hour
}

function num(value: number | undefined | null): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0
    ? value
    : 0;
}

export function calculateBillRate(input: BillRateInput): BillRateResult {
  const payPerHour = num(input.payRate);
  const burdenPct = num(input.burdenPct);
  const marginPct = num(input.marginPct);
  const billableHours = num(input.billableHours);
  const sharedStops = sharesVehicle(input.type)
    ? Math.max(1, Math.floor(num(input.sharedStops) || 1))
    : 1;

  const empty: BillRateResult = {
    valid: false,
    payPerHour,
    burdenPerHour: 0,
    laborPerHour: payPerHour,
    fixedTotalPerPeriod: 0,
    vehiclePerPeriod: 0,
    fixedPerHour: 0,
    costPerHour: payPerHour,
    profitPerHour: 0,
    billRate: 0,
  };

  if (marginPct >= 100) {
    return {
      ...empty,
      error: 'Profit margin must be below 100%.',
    };
  }

  // Sum the fixed costs, splitting the vehicle group off so it can be shared
  // across stops before everything is spread over the hours.
  let fixedNonVehicle = 0;
  let vehicleRaw = 0;
  for (const field of costFieldsFor(input.type)) {
    const amount = num(input.costs?.[field.key]);
    if (VEHICLE_KEYS.has(field.key)) vehicleRaw += amount;
    else fixedNonVehicle += amount;
  }
  const vehiclePerPeriod = vehicleRaw / sharedStops;
  const fixedTotalPerPeriod = fixedNonVehicle + vehiclePerPeriod;

  if (fixedTotalPerPeriod > 0 && billableHours <= 0) {
    return {
      ...empty,
      fixedTotalPerPeriod,
      vehiclePerPeriod,
      error:
        'Enter the billable hours so fixed costs can be spread across them.',
    };
  }

  const burdenPerHour = payPerHour * (burdenPct / 100);
  const laborPerHour = payPerHour + burdenPerHour;
  const fixedPerHour =
    billableHours > 0 ? fixedTotalPerPeriod / billableHours : 0;
  const costPerHour = laborPerHour + fixedPerHour;
  const billRate = costPerHour / (1 - marginPct / 100);
  const profitPerHour = billRate - costPerHour;

  return {
    valid: costPerHour > 0,
    payPerHour,
    burdenPerHour,
    laborPerHour,
    fixedTotalPerPeriod,
    vehiclePerPeriod,
    fixedPerHour,
    costPerHour,
    profitPerHour,
    billRate,
  };
}

function money(value: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
  }).format(Number.isFinite(value) ? value : 0);
}

/**
 * A Markdown pricing block to drop into a proposal. `breakdown` controls
 * whether the full cost build-up is shown or just the headline bill rate —
 * mirroring the toggle on the calculator.
 */
export function buildPricingMarkdown(
  input: BillRateInput,
  result: BillRateResult,
  breakdown: boolean,
): string {
  const label = billRateTypeInfo(input.type).label;
  const periodWord = input.period === 'week' ? 'week' : 'month';

  // A plain Markdown list, not a table: the proposal viewer renders basic
  // Markdown only, so a table collapses into raw "|" text. A heading, bold
  // lines and "- " bullets render cleanly everywhere.
  const lines: string[] = [
    '## Proposed Pricing',
    '',
    `**${label} service**`,
    '',
    `Bill rate: **${money(result.billRate)} per hour**`,
    '',
    `Billed on an estimated ${num(input.billableHours)} hours per ${periodWord}.`,
  ];

  if (breakdown) {
    lines.push(
      '',
      'How this hourly rate is made up:',
      '',
      `- Officer pay: ${money(result.payPerHour)}`,
      `- Payroll taxes & benefits (${num(input.burdenPct)}%): ${money(result.burdenPerHour)}`,
      `- Insurance, equipment & overhead: ${money(result.fixedPerHour)}`,
      `- **Cost to deliver, per hour: ${money(result.costPerHour)}**`,
      `- Profit margin (${num(input.marginPct)}%): ${money(result.profitPerHour)}`,
      `- **Bill rate: ${money(result.billRate)} per hour**`,
    );
  }

  return lines.join('\n');
}
