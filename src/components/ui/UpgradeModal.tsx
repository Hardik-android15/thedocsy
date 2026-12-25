import { useState } from 'react';
import { AlertCircle, Check, CreditCard, Loader2, ShieldCheck, Tag, X } from 'lucide-react';
import { PLAN_DEFINITIONS, type PlanId } from '../../lib/account/plans';
import {
  createBillingOrder,
  openRazorpayCheckout,
  verifyBillingPayment,
  type CreateOrderResponse,
} from '../../lib/account/razorpay';
import { formatINRCompact } from '../../lib/business/calc';

interface UpgradeModalProps {
  open: boolean;
  reason?: string | null;
  currentPlan: PlanId;
  userEmail?: string;
  userName?: string;
  onClose: () => void;
  onPaymentSuccess: (result: {
    plan: PlanId;
    billingCycle: 'monthly' | 'annual';
    amountInr: number;
    couponCode?: string;
    externalId: string;
    creditsAllowance: number;
    creditsAdded?: number;
    creditsRemaining?: number;
    idempotent?: boolean;
  }) => void;
  onPaymentFailed?: (message: string) => void;
}

export function UpgradeModal({
  open,
  reason,
  currentPlan,
  userEmail,
  userName,
  onClose,
  onPaymentSuccess,
  onPaymentFailed,
}: UpgradeModalProps) {
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'annual'>('monthly');
  const [selectedPlan, setSelectedPlan] = useState<PlanId>('PRO');
  const [couponInput, setCouponInput] = useState('');
  const [appliedOrderPreview, setAppliedOrderPreview] = useState<{
    code: string;
    discountInr: number;
    planId: PlanId;
    billingCycle: 'monthly' | 'annual';
  } | null>(null);
  const [couponError, setCouponError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [simulatedOrder, setSimulatedOrder] = useState<CreateOrderResponse | null>(null);

  if (!open) return null;

  const getPlanPrice = (planId: PlanId): number => {
    const def = PLAN_DEFINITIONS.find((p) => p.id === planId);
    if (!def) return 0;
    if (billingCycle === 'annual' && planId === 'PRO' && def.annualPriceInr) {
      return def.annualPriceInr;
    }
    return def.monthlyPriceInr;
  };

  const basePrice = getPlanPrice(selectedPlan);
  const activeDiscount =
    appliedOrderPreview &&
    appliedOrderPreview.planId === selectedPlan &&
    appliedOrderPreview.billingCycle === billingCycle
      ? appliedOrderPreview.discountInr
      : 0;
  const finalPrice = Math.max(0, basePrice - activeDiscount);

  const handleSelectPlanCard = (planId: PlanId) => {
    setSelectedPlan(planId);
    setCheckoutError(null);
    setCouponError(null);
  };

  const handleCheckCoupon = async () => {
    const code = couponInput.trim().toUpperCase();
    if (!code) {
      setAppliedOrderPreview(null);
      setCouponError(null);
      return;
    }
    if (selectedPlan === 'FREE') {
      setCouponError('Select a paid plan to apply a promo coupon.');
      return;
    }

    setCouponError(null);
    setLoading(true);
    try {
      const order = await createBillingOrder({
        planId: selectedPlan,
        billingCycle,
        couponCode: code,
      });
      setAppliedOrderPreview({
        code: order.couponCode || code,
        discountInr: order.discountAppliedInr,
        planId: selectedPlan,
        billingCycle,
      });
    } catch (err) {
      setAppliedOrderPreview(null);
      setCouponError(err instanceof Error ? err.message : 'Invalid coupon code.');
    } finally {
      setLoading(false);
    }
  };

  const handleStartCheckout = async () => {
    if (selectedPlan === 'FREE') {
      onClose();
      return;
    }

    setCheckoutError(null);
    setCouponError(null);
    setLoading(true);
    try {
      const order = await createBillingOrder({
        planId: selectedPlan,
        billingCycle,
        couponCode: couponInput.trim().toUpperCase() || undefined,
      });

      if (order.testMode) {
        setSimulatedOrder(order);
        setLoading(false);
        return;
      }

      const rzpResult = await openRazorpayCheckout(order, {
        name: userName,
        email: userEmail,
      });

      const verified = await verifyBillingPayment({
        orderId: rzpResult.orderId,
        paymentId: rzpResult.paymentId,
        signature: rzpResult.signature,
        planId: order.planId,
        billingCycle: order.billingCycle,
        amountInr: order.amountInr,
        couponCode: order.couponCode,
        testMode: false,
      });

      onPaymentSuccess({
        plan: verified.plan,
        billingCycle: order.billingCycle,
        amountInr: verified.amountInr,
        couponCode: verified.couponCode,
        externalId: verified.externalId,
        creditsAllowance: verified.creditsAllowance,
        creditsAdded: verified.creditsAdded,
        creditsRemaining: verified.creditsRemaining,
        idempotent: verified.idempotent,
      });
      onClose();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Checkout could not be completed.';
      setCheckoutError(msg);
      onPaymentFailed?.(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmSimulatedPayment = async (simulateFailure = false) => {
    if (!simulatedOrder) return;
    setLoading(true);
    setCheckoutError(null);
    try {
      const verified = await verifyBillingPayment({
        orderId: simulatedOrder.orderId,
        paymentId: `pay_test_${Date.now().toString(36)}`,
        signature: 'local_test_signature',
        planId: simulatedOrder.planId,
        billingCycle: simulatedOrder.billingCycle,
        amountInr: simulatedOrder.amountInr,
        couponCode: simulatedOrder.couponCode,
        testMode: true,
        simulatedFailure: simulateFailure,
      });

      if (simulateFailure || verified.status === 'FAILED') {
        setSimulatedOrder(null);
        const msg = 'Payment could not be completed. Please try again.';
        setCheckoutError(msg);
        onPaymentFailed?.(msg);
        return;
      }

      setSimulatedOrder(null);
      onPaymentSuccess({
        plan: verified.plan,
        billingCycle: simulatedOrder.billingCycle,
        amountInr: verified.amountInr,
        couponCode: verified.couponCode,
        externalId: verified.externalId,
        creditsAllowance: verified.creditsAllowance,
        creditsAdded: verified.creditsAdded,
        creditsRemaining: verified.creditsRemaining,
        idempotent: verified.idempotent,
      });
      onClose();
    } catch (err) {
      setCheckoutError(err instanceof Error ? err.message : 'Could not verify test payment.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="animate-modal-backdrop fixed inset-0 z-50 flex items-center justify-center bg-[#0B0A0F]/85 p-3 sm:p-4 backdrop-blur-sm overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Upgrade TheDocsy plan"
      onClick={onClose}
    >
      <div
        className="animate-modal-panel glass-mauve my-auto w-full max-w-3xl rounded-2xl p-5 sm:p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-[#261F2E] pb-4">
          <div>
            <h2 className="font-display text-xl font-bold text-[#ECE5F2]">
              Upgrade to continue
            </h2>
            <p className="mt-1 text-xs text-[#9C92A6]">
              {reason || 'Choose a transparent monthly or annual plan to unlock more AI credits.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close upgrade modal"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#9C92A6] hover:bg-[#1B1622] hover:text-[#ECE5F2]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Simulated local Razorpay test step */}
        {simulatedOrder ? (
          <div className="mt-5 space-y-4">
            <div className="rounded-xl border border-[#D4A5FF]/40 bg-[#1B1622] p-5 space-y-3 text-xs">
              <div className="flex items-center gap-2 text-[#D4A5FF] font-semibold">
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                <span>Razorpay Simulated Checkout (Test Mode)</span>
              </div>
              <p className="text-[#9C92A6] leading-relaxed">
                Online payment checkout is currently running in test mode. Confirm below to activate your plan and update your AI credits immediately.
              </p>
              <div className="grid grid-cols-2 gap-3 rounded-lg border border-[#261F2E] bg-[#0B0A0F] p-3 font-mono">
                <div>
                  <span className="text-[#9C92A6] block text-[10px]">ORDER ID</span>
                  <span className="text-[#ECE5F2]">{simulatedOrder.orderId}</span>
                </div>
                <div className="text-right">
                  <span className="text-[#9C92A6] block text-[10px]">PAYABLE</span>
                  <span className="text-[#D4A5FF] font-bold">
                    {formatINRCompact(simulatedOrder.amountInr)}
                  </span>
                </div>
              </div>
              {simulatedOrder.couponCode && (
                <p className="text-[11px] text-[#D4A5FF]">
                  Coupon {simulatedOrder.couponCode} applied (−{formatINRCompact(simulatedOrder.discountAppliedInr)})
                </p>
              )}
            </div>

            {checkoutError && (
              <div role="alert" className="flex items-center gap-2 rounded-lg border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">
                <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" aria-hidden="true" />
                <span>{checkoutError}</span>
              </div>
            )}

            <div className="flex flex-wrap justify-end gap-2">
              <button
                type="button"
                disabled={loading}
                onClick={() => void handleConfirmSimulatedPayment(true)}
                className="h-10 rounded-lg border border-[#261F2E] bg-[#0B0A0F] px-4 text-xs font-medium text-[#9C92A6] hover:text-[#ECE5F2] disabled:opacity-50"
              >
                Simulate Failed Payment
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={() => void handleConfirmSimulatedPayment(false)}
                className="btn-mauve-primary inline-flex h-10 items-center gap-2 rounded-xl px-5 text-xs font-semibold disabled:opacity-50"
              >
                {loading && <Loader2 className="h-3.5 w-3.5 motion-safe:animate-spin" aria-hidden="true" />}
                Confirm Test Payment ({formatINRCompact(simulatedOrder.amountInr)})
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-5 space-y-5">
            {/* Cycle Toggle */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex rounded-lg border border-[#261F2E] bg-[#0B0A0F] p-1 text-xs">
                <button
                  type="button"
                  onClick={() => setBillingCycle('monthly')}
                  className={`h-8 rounded px-3 font-medium ${
                    billingCycle === 'monthly' ? 'bg-[#1B1622] text-[#ECE5F2]' : 'text-[#9C92A6]'
                  }`}
                >
                  Monthly
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setBillingCycle('annual');
                    setSelectedPlan('PRO');
                    setAppliedOrderPreview(null);
                    setCouponError(null);
                  }}
                  className={`h-8 rounded px-3 font-medium ${
                    billingCycle === 'annual' ? 'bg-[#1B1622] text-[#D4A5FF]' : 'text-[#9C92A6]'
                  }`}
                >
                  Annual (Pro ₹799/yr)
                </button>
              </div>
              <span className="text-[11px] text-[#9C92A6]">
                Current plan: <strong className="text-[#ECE5F2]">{currentPlan}</strong>
              </span>
            </div>

            {/* Plan Cards — Annual shows ONLY the ₹799 annual plan centered */}
            <div
              key={billingCycle}
              className={`grid gap-3 ${
                billingCycle === 'annual'
                  ? 'mx-auto max-w-sm grid-cols-1'
                  : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4'
              }`}
            >
              {(billingCycle === 'annual'
                ? PLAN_DEFINITIONS.filter((tier) => Boolean(tier.annualPriceInr))
                : PLAN_DEFINITIONS
              ).map((tier) => {
                const isSelected = selectedPlan === tier.id;
                const price = getPlanPrice(tier.id);
                const cadence =
                  tier.monthlyPriceInr === 0
                    ? 'forever'
                    : billingCycle === 'annual' && tier.id === 'PRO'
                      ? '/ yr'
                      : '/ mo';

                return (
                  <button
                    key={tier.id}
                    type="button"
                    onClick={() => handleSelectPlanCard(tier.id)}
                    className={`flex flex-col rounded-xl border p-4 text-left transition-colors ${
                      isSelected
                        ? 'border-[#D4A5FF] bg-[#1B1622]'
                        : 'border-[#261F2E] bg-[#0B0A0F] hover:border-[#E288B8]/60'
                    }`}
                  >
                    <div className="flex w-full items-center justify-between gap-1">
                      <span className="font-display text-sm font-bold text-[#ECE5F2]">
                        {tier.name}
                      </span>
                      {isSelected && <Check className="h-4 w-4 text-[#D4A5FF]" aria-hidden="true" />}
                    </div>
                    <div className="mt-2 flex items-baseline gap-1">
                      <span className="font-display text-xl font-bold text-[#ECE5F2] tabular-nums">
                        {formatINRCompact(price)}
                      </span>
                      <span className="text-[11px] text-[#9C92A6]">{cadence}</span>
                    </div>
                    <p className="mt-1.5 font-mono text-[10px] text-[#D4A5FF]">
                      {tier.aiQuotaLabel}
                    </p>
                  </button>
                );
              })}
            </div>

            {/* Coupon Input (validated server-side against PostgreSQL) */}
            <div className="rounded-xl border border-[#261F2E] bg-[#0B0A0F] p-4">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <div className="flex flex-1 items-center gap-2 min-w-0">
                  <Tag className="h-4 w-4 shrink-0 text-[#D4A5FF]" aria-hidden="true" />
                  <input
                    type="text"
                    value={couponInput}
                    onChange={(e) => {
                      setCouponInput(e.target.value.toUpperCase());
                      setAppliedOrderPreview(null);
                      setCouponError(null);
                    }}
                    placeholder="Enter promo coupon code"
                    className="h-9 min-w-0 flex-1 rounded-lg border border-[#261F2E] bg-[#16121B] px-3 font-mono text-xs text-[#ECE5F2] placeholder:text-[#9C92A6] focus:border-[#D4A5FF] focus:outline-none"
                  />
                </div>
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => void handleCheckCoupon()}
                  className="h-9 shrink-0 rounded-lg border border-[#D4A5FF]/45 bg-[#D4A5FF]/10 px-4 text-xs font-semibold text-[#D4A5FF] hover:bg-[#D4A5FF]/20 disabled:opacity-50"
                >
                  Apply Coupon
                </button>
              </div>
              {couponError && (
                <p className="mt-2 text-[11px] text-rose-400" role="alert">
                  {couponError}
                </p>
              )}
              {appliedOrderPreview && activeDiscount > 0 && !couponError && (
                <p className="mt-2 text-[11px] text-[#D4A5FF]">
                  Verified <strong>{appliedOrderPreview.code}</strong> — saved{' '}
                  {formatINRCompact(activeDiscount)}.
                </p>
              )}
            </div>

            {checkoutError && (
              <div role="alert" className="flex items-center gap-2 rounded-lg border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">
                <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" aria-hidden="true" />
                <span>{checkoutError}</span>
              </div>
            )}

            {/* Pay Now Footer */}
            <div className="flex flex-col gap-3 border-t border-[#261F2E] pt-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="text-xs text-[#9C92A6]">
                Total payable:{' '}
                <span className="font-mono text-base font-bold text-[#ECE5F2] tabular-nums">
                  {formatINRCompact(finalPrice)}
                </span>
                <span className="ml-2 text-[11px]">UPI · Cards · Netbanking · Wallets</span>
                <p className="mt-1 text-[10px] text-[#9C92A6]/80">
                  Existing AI credits roll over · Powered by EarthInfo System
                </p>
              </div>
              <button
                type="button"
                disabled={loading}
                onClick={() => void handleStartCheckout()}
                className="btn-mauve-primary inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-5 text-xs font-semibold disabled:opacity-50"
              >
                {loading ? (
                  <Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden="true" />
                ) : (
                  <CreditCard className="h-4 w-4" aria-hidden="true" />
                )}
                {selectedPlan === 'FREE' ? 'Continue on Free Plan' : 'Pay Now (Razorpay)'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
