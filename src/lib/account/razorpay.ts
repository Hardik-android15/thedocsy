import type { PlanId } from './plans';

export interface CreateOrderResponse {
  orderId: string;
  amountInr: number;
  amountPaise: number;
  currency: 'INR';
  planId: PlanId;
  billingCycle: 'monthly' | 'annual';
  discountAppliedInr: number;
  couponCode?: string;
  keyId?: string;
  testMode: boolean;
  notice?: string;
}

export interface VerifyPaymentResponse {
  verified: boolean;
  persisted: boolean;
  idempotent?: boolean;
  testMode?: boolean;
  status: 'CAPTURED' | 'FAILED';
  plan: PlanId;
  amountInr: number;
  creditsAdded?: number;
  creditsRemaining?: number;
  creditsAllowance: number;
  externalId: string;
  couponCode?: string;
  error?: string;
}

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => {
      open: () => void;
      on: (event: string, cb: (res: unknown) => void) => void;
    };
  }
}

let razorpayScriptPromise: Promise<boolean> | null = null;

/**
 * Dynamically loads the official Razorpay Checkout script only when live checkout is initiated.
 */
export function loadRazorpayScript(): Promise<boolean> {
  if (typeof window === 'undefined') return Promise.resolve(false);
  if (window.Razorpay) return Promise.resolve(true);
  if (razorpayScriptPromise) return razorpayScriptPromise;

  razorpayScriptPromise = new Promise<boolean>((resolve) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://checkout.razorpay.com/v1/checkout.js"]'
    );
    if (existing) {
      existing.addEventListener('load', () => resolve(true));
      existing.addEventListener('error', () => resolve(false));
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });

  return razorpayScriptPromise;
}

export async function createBillingOrder(payload: {
  planId: PlanId;
  billingCycle: 'monthly' | 'annual';
  couponCode?: string;
}): Promise<CreateOrderResponse> {
  const res = await fetch('/api/billing/create-order', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    throw new Error(
      typeof data.error === 'string'
        ? data.error
        : 'Could not initialize payment order. Please try again.'
    );
  }
  return data as unknown as CreateOrderResponse;
}

export async function verifyBillingPayment(payload: {
  orderId: string;
  paymentId: string;
  signature: string;
  planId: PlanId;
  billingCycle: 'monthly' | 'annual';
  amountInr: number;
  couponCode?: string;
  testMode?: boolean;
  simulatedFailure?: boolean;
}): Promise<VerifyPaymentResponse> {
  const res = await fetch('/api/billing/verify', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      orderId: payload.orderId,
      paymentId: payload.paymentId,
      signature: payload.signature,
      plan: payload.planId,
      billingCycle: payload.billingCycle,
      amountInr: payload.amountInr,
      couponCode: payload.couponCode,
      testMode: payload.testMode,
      simulatedFailure: payload.simulatedFailure,
    }),
  });
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    throw new Error(
      typeof data.error === 'string'
        ? data.error
        : 'Payment verification failed.'
    );
  }
  return data as unknown as VerifyPaymentResponse;
}

export async function openRazorpayCheckout(
  order: CreateOrderResponse,
  prefill: { name?: string; email?: string }
): Promise<{ orderId: string; paymentId: string; signature: string }> {
  const loaded = await loadRazorpayScript();
  if (!loaded || !window.Razorpay || !order.keyId) {
    throw new Error('Could not load Razorpay Checkout. Check your connection and try again.');
  }

  return new Promise((resolve, reject) => {
    const rzp = new window.Razorpay!({
      key: order.keyId,
      amount: order.amountPaise,
      currency: order.currency,
      name: 'TheDocsy',
      description: `${order.planId} Plan (${order.billingCycle}) · by EarthInfo System`,
      order_id: order.orderId,
      prefill: {
        name: prefill.name || '',
        email: prefill.email || '',
      },
      theme: { color: '#D4A5FF' },
      handler: (response: {
        razorpay_order_id: string;
        razorpay_payment_id: string;
        razorpay_signature: string;
      }) => {
        resolve({
          orderId: response.razorpay_order_id,
          paymentId: response.razorpay_payment_id,
          signature: response.razorpay_signature,
        });
      },
      modal: {
        ondismiss: () => reject(new Error('Checkout dismissed before completing payment.')),
      },
    });

    rzp.on('payment.failed', () => {
      reject(new Error('Payment failed or was declined. No amount was captured.'));
    });

    rzp.open();
  });
}
