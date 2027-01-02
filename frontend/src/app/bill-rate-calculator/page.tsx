'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import DashboardLayout from '@/components/DashboardLayout';
import PageHeader from '@/components/PageHeader';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from '@/components/ui/card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import api from '@/lib/api';
import { getApiErrorMessage } from '@/lib/api-error';
import {
  BILL_RATE_TYPES,
  BillRateType,
  CostPeriod,
  billRateTypeInfo,
  buildPricingMarkdown,
  calculateBillRate,
  costFieldsFor,
  sharesVehicle,
} from '@/lib/bill-rate';
import {
  Calculator,
  Copy,
  FileText,
  Loader2,
  Info,
  Wand2,
} from 'lucide-react';

function money(value: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
  }).format(Number.isFinite(value) ? value : 0);
}

// Inputs are held as strings so a field can be cleared while editing; parse
// leniently to a non-negative number for the engine.
function toNumber(value: string): number {
  const n = parseFloat(value);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

// Realistic sample figures (monthly basis, US market) so a user can see a
// worked example for each type and then edit it to their own numbers.
interface ExamplePreset {
  payRate: number;
  burdenPct: number;
  marginPct: number;
  billableHours: number;
  sharedStops?: number;
  costs: Record<string, number>;
}

const COMMON_COSTS = {
  generalLiability: 120,
  uniformsEquipment: 60,
  trainingLicensing: 40,
  supervisionOverhead: 300,
};

const EXAMPLES: Record<BillRateType, ExamplePreset> = {
  regular: {
    payRate: 18,
    burdenPct: 28,
    marginPct: 20,
    billableHours: 173, // ~40 hrs/week
    costs: { ...COMMON_COSTS },
  },
  premium: {
    payRate: 24,
    burdenPct: 30,
    marginPct: 22,
    billableHours: 173,
    costs: { ...COMMON_COSTS, armedCertification: 80, premiumInsurance: 200 },
  },
  mobile_patrol: {
    payRate: 20,
    burdenPct: 28,
    marginPct: 25,
    billableHours: 730, // 24/7 route
    sharedStops: 8,
    costs: {
      ...COMMON_COSTS,
      vehicleLease: 600,
      fuel: 500,
      vehicleMaintenance: 150,
      vehicleInsurance: 250,
    },
  },
  executive_protection: {
    payRate: 45,
    burdenPct: 30,
    marginPct: 25,
    billableHours: 173,
    costs: {
      ...COMMON_COSTS,
      advancedTraining: 300,
      protectiveEquipment: 200,
      epInsurance: 500,
    },
  },
  dedicated_patrol_car: {
    payRate: 20,
    burdenPct: 28,
    marginPct: 25,
    billableHours: 730,
    costs: {
      ...COMMON_COSTS,
      vehicleLease: 600,
      fuel: 500,
      vehicleMaintenance: 150,
      vehicleInsurance: 250,
    },
  },
};

export default function BillRateCalculatorPage() {
  return (
    <DashboardLayout
      requiredModule="LEAD_GEN"
      requiredPermissions="proposals.view"
    >
      <BillRateCalculatorBody />
    </DashboardLayout>
  );
}

// The calculator itself, without the dashboard chrome, so it can also be
// rendered on its own (e.g. a preview) without the auth-gated layout.
export function BillRateCalculatorBody() {
  const [type, setType] = useState<BillRateType>('regular');
  const [payRate, setPayRate] = useState('');
  const [burdenPct, setBurdenPct] = useState('');
  const [marginPct, setMarginPct] = useState('');
  const [period, setPeriod] = useState<CostPeriod>('month');
  const [billableHours, setBillableHours] = useState('');
  const [sharedStops, setSharedStops] = useState('');
  const [costs, setCosts] = useState<Record<string, string>>({});
  const [showBreakdown, setShowBreakdown] = useState(true);
  const [savingDraft, setSavingDraft] = useState(false);

  const fields = useMemo(() => costFieldsFor(type), [type]);
  const info = billRateTypeInfo(type);

  const input = useMemo(
    () => ({
      type,
      payRate: toNumber(payRate),
      burdenPct: toNumber(burdenPct),
      marginPct: toNumber(marginPct),
      period,
      billableHours: toNumber(billableHours),
      sharedStops: toNumber(sharedStops) || 1,
      costs: Object.fromEntries(
        Object.entries(costs).map(([k, v]) => [k, toNumber(v)]),
      ),
    }),
    [type, payRate, burdenPct, marginPct, period, billableHours, sharedStops, costs],
  );

  const result = useMemo(() => calculateBillRate(input), [input]);

  const hasEntries =
    toNumber(payRate) > 0 || toNumber(marginPct) > 0;
  const periodWord = period === 'week' ? 'week' : 'month';

  const setCost = (key: string, value: string) =>
    setCosts((prev) => ({ ...prev, [key]: value }));

  const loadExample = () => {
    const ex = EXAMPLES[type];
    setPayRate(String(ex.payRate));
    setBurdenPct(String(ex.burdenPct));
    setMarginPct(String(ex.marginPct));
    setPeriod('month');
    setBillableHours(String(ex.billableHours));
    setSharedStops(ex.sharedStops ? String(ex.sharedStops) : '');
    setCosts(
      Object.fromEntries(
        Object.entries(ex.costs).map(([k, v]) => [k, String(v)]),
      ),
    );
    setShowBreakdown(true);
  };

  const copyForProposal = async () => {
    if (!result.valid) return;
    try {
      await navigator.clipboard.writeText(
        buildPricingMarkdown(input, result, showBreakdown),
      );
      toast.success('Pricing copied — paste it into a proposal.');
    } catch {
      toast.error('Could not copy. Your browser may block clipboard access.');
    }
  };

  const saveAsDraft = async () => {
    if (!result.valid || savingDraft) return;
    setSavingDraft(true);
    try {
      await api.post('proposals', {
        title: `Bill Rate — ${info.label}`,
        content: buildPricingMarkdown(input, result, showBreakdown),
        status: 'draft',
      });
      toast.success('Draft proposal created with this pricing.');
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Could not create the draft.'));
    } finally {
      setSavingDraft(false);
    }
  };

  return (
    <>
      <PageHeader
        icon={Calculator}
        title="Bill Rate Calculator"
        description="Enter your costs and the profit margin you want to keep, and get the hourly bill rate to put in a proposal."
        actions={
          <Button variant="outline" type="button" onClick={loadExample}>
            <Wand2 size={16} className="mr-2" />
            Load example
          </Button>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        {/* ---- Inputs ---- */}
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Service type</CardTitle>
              <CardDescription>{info.blurb}</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="flex flex-wrap gap-2">
                {BILL_RATE_TYPES.map((t) => (
                  <button
                    key={t.key}
                    type="button"
                    onClick={() => setType(t.key)}
                    className={`rounded-full border px-4 py-2 text-sm font-medium transition ${
                      type === t.key
                        ? 'border-primary bg-primary/10 text-primary'
                        : 'border-input text-muted-foreground hover:bg-muted/60'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Labor</CardTitle>
              <CardDescription>
                What you pay the officer, per hour.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2">
              <Field
                label="Officer pay rate ($/hour)"
                value={payRate}
                onChange={setPayRate}
                prefix="$"
              />
              <Field
                label="Payroll taxes & benefits (%)"
                help="Payroll taxes, workers' comp, and benefits as a % on top of pay."
                value={burdenPct}
                onChange={setBurdenPct}
                suffix="%"
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Coverage</CardTitle>
              <CardDescription>
                Used to spread the costs below across the hours you bill.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label className="text-sm font-medium text-foreground">
                  Enter costs as
                </label>
                <Select
                  value={period}
                  onValueChange={(v) => setPeriod(v as CostPeriod)}
                >
                  <SelectTrigger className="h-10">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="week">Weekly amounts</SelectItem>
                    <SelectItem value="month">Monthly amounts</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <Field
                label={`Billable hours per ${periodWord}`}
                help={`Hours this post is covered each ${periodWord} (e.g. 40/week, or 730 for round-the-clock).`}
                value={billableHours}
                onChange={setBillableHours}
              />
              {sharesVehicle(type) && (
                <Field
                  label="Stops the car covers"
                  help="How many stops share this patrol vehicle. The vehicle cost is split across them."
                  value={sharedStops}
                  onChange={setSharedStops}
                />
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                Costs ({periodWord === 'week' ? 'weekly' : 'monthly'})
              </CardTitle>
              <CardDescription>
                Enter each as a {periodWord} figure. Annual ÷ 12 for monthly, ÷
                52 for weekly.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2">
              {fields.map((f) => (
                <Field
                  key={f.key}
                  label={f.label}
                  help={f.help}
                  value={costs[f.key] ?? ''}
                  onChange={(v) => setCost(f.key, v)}
                  prefix="$"
                />
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Profit</CardTitle>
              <CardDescription>
                The share of the final bill rate you want to keep as profit.
              </CardDescription>
            </CardHeader>
            <CardContent className="sm:max-w-xs">
              <Field
                label="Profit margin (%)"
                help="Margin on revenue. A 20% margin means keeping $0.20 of every $1.00 billed."
                value={marginPct}
                onChange={setMarginPct}
                suffix="%"
              />
            </CardContent>
          </Card>
        </div>

        {/* ---- Result ---- */}
        <div className="lg:sticky lg:top-6 lg:self-start">
          <Card className="border-primary/30">
            <CardHeader>
              <CardTitle className="text-base">
                {info.label} bill rate
              </CardTitle>
              <CardDescription>Price to quote, per hour.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              <div>
                <div className="text-4xl font-bold tracking-tight text-foreground">
                  {result.valid ? money(result.billRate) : '—'}
                  {result.valid && (
                    <span className="text-base font-medium text-muted-foreground">
                      {' '}
                      /hour
                    </span>
                  )}
                </div>
                {result.error && (
                  <p className="mt-2 flex items-start gap-1.5 text-sm text-amber-600">
                    <Info size={15} className="mt-0.5 shrink-0" />
                    {result.error}
                  </p>
                )}
                {!result.valid && !result.error && (
                  <p className="mt-2 text-sm text-muted-foreground">
                    Enter a pay rate and profit margin to see the rate.
                  </p>
                )}
              </div>

              {result.valid && (
                <>
                  <div className="flex items-center justify-between rounded-md bg-muted/50 px-3 py-2">
                    <span className="text-sm font-medium text-foreground">
                      Show cost breakdown
                    </span>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={showBreakdown}
                      onClick={() => setShowBreakdown((v) => !v)}
                      className={`relative h-6 w-11 rounded-full transition ${
                        showBreakdown ? 'bg-primary' : 'bg-input'
                      }`}
                    >
                      <span
                        className={`absolute top-0.5 size-5 rounded-full bg-white shadow transition ${
                          showBreakdown ? 'left-5.5' : 'left-0.5'
                        }`}
                      />
                    </button>
                  </div>

                  {showBreakdown && (
                    <dl className="space-y-2 text-sm">
                      <Row label="Officer pay" value={money(result.payPerHour)} />
                      <Row
                        label={`Payroll taxes & benefits (${toNumber(burdenPct)}%)`}
                        value={money(result.burdenPerHour)}
                      />
                      <Row
                        label="Insurance, equipment & overhead"
                        value={money(result.fixedPerHour)}
                      />
                      <Row
                        label="Total cost"
                        value={money(result.costPerHour)}
                        strong
                      />
                      <Row
                        label={`Profit (${toNumber(marginPct)}% margin)`}
                        value={money(result.profitPerHour)}
                      />
                      <div className="border-t border-border pt-2">
                        <Row
                          label="Bill rate"
                          value={money(result.billRate)}
                          strong
                        />
                      </div>
                    </dl>
                  )}

                  <div className="space-y-2 pt-1">
                    <p className="text-xs text-muted-foreground">
                      The proposal will include{' '}
                      {showBreakdown ? (
                        <span className="font-medium text-foreground">
                          the full cost breakdown (your costs and margin are
                          shown to the client)
                        </span>
                      ) : (
                        <span className="font-medium text-foreground">
                          only the bill rate
                        </span>
                      )}
                      . Use the toggle above to change this.
                    </p>
                    <Button
                      className="w-full"
                      onClick={copyForProposal}
                      type="button"
                    >
                      <Copy size={16} className="mr-2" />
                      Copy for proposal
                    </Button>
                    <Button
                      variant="outline"
                      className="w-full"
                      onClick={saveAsDraft}
                      disabled={savingDraft}
                      type="button"
                    >
                      {savingDraft ? (
                        <Loader2 size={16} className="mr-2 animate-spin" />
                      ) : (
                        <FileText size={16} className="mr-2" />
                      )}
                      Save as proposal draft
                    </Button>
                    <Link
                      href="/proposals"
                      className="block text-center text-xs text-muted-foreground underline-offset-2 hover:underline"
                    >
                      Go to Proposals
                    </Link>
                  </div>
                </>
              )}
            </CardContent>
          </Card>
          {!hasEntries && (
            <p className="mt-3 px-1 text-xs text-muted-foreground">
              Nothing you enter here is saved — it is a quick calculator. Use
              the buttons to carry the result into a proposal.
            </p>
          )}
        </div>
      </div>
    </>
  );
}

function Field({
  label,
  help,
  value,
  onChange,
  prefix,
  suffix,
}: {
  label: string;
  help?: string;
  value: string;
  onChange: (value: string) => void;
  prefix?: string;
  suffix?: string;
}) {
  return (
    <div className="space-y-1.5">
      <label className="text-sm font-medium text-foreground">{label}</label>
      <div className="relative">
        {prefix && (
          <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">
            {prefix}
          </span>
        )}
        <Input
          type="number"
          inputMode="decimal"
          min={0}
          step="any"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="0"
          className={`${prefix ? 'pl-7' : ''} ${suffix ? 'pr-8' : ''}`}
        />
        {suffix && (
          <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">
            {suffix}
          </span>
        )}
      </div>
      {help && <p className="text-xs text-muted-foreground">{help}</p>}
    </div>
  );
}

function Row({
  label,
  value,
  strong,
}: {
  label: string;
  value: string;
  strong?: boolean;
}) {
  return (
    <div className="flex items-center justify-between">
      <dt
        className={
          strong ? 'font-semibold text-foreground' : 'text-muted-foreground'
        }
      >
        {label}
      </dt>
      <dd
        className={
          strong
            ? 'font-semibold text-foreground'
            : 'tabular-nums text-foreground'
        }
      >
        {value}
      </dd>
    </div>
  );
}
