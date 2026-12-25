import { useState } from 'react';
import { Loader2, Lock, Shield, X } from 'lucide-react';
import {
  upsertAccount,
  type UpsertAccountResponse,
} from '../../lib/account/api';

interface SignInModalProps {
  open: boolean;
  onClose: () => void;
  onSignedIn: (response: UpsertAccountResponse) => void;
}

export function SignInModal({ open, onClose, onSignedIn }: SignInModalProps) {
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [referralCode, setReferralCode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = email.trim();
    if (!cleaned || !cleaned.includes('@')) {
      setError('Please enter a valid email address.');
      return;
    }

    setError(null);
    setSubmitting(true);
    try {
      const response = await upsertAccount({
        email: cleaned,
        name: mode === 'signup' ? name.trim() || undefined : undefined,
        referralCode: mode === 'signup' ? referralCode.trim() || undefined : undefined,
      });
      setName('');
      setReferralCode('');
      onSignedIn(response);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not sign in right now. Please try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="animate-modal-backdrop fixed inset-0 z-50 flex items-center justify-center bg-[#0B0A0F]/82 px-4 backdrop-blur-sm overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Sign in to TheDocsy"
      onClick={onClose}
    >
      <div
        className="animate-modal-panel glass-mauve my-auto w-full max-w-md rounded-2xl p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="font-display text-xl font-semibold text-[#ECE5F2]">
              {mode === 'signin' ? 'Sign in to TheDocsy' : 'Create your workspace'}
            </h2>
            <p className="mt-1 text-sm text-[#9C92A6]">
              Manage saved documents, plans, and AI credits in one place.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-[#9C92A6] hover:bg-[#1B1622] hover:text-[#ECE5F2] shrink-0"
            aria-label="Close sign in dialog"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Mode Switcher */}
        <div className="mt-5 grid grid-cols-2 gap-1 rounded-full border border-[#261F2E] bg-[#120F16] p-1">
          <button
            type="button"
            onClick={() => {
              setMode('signin');
              setError(null);
            }}
            className={`h-9 rounded-full text-xs font-semibold transition-all ${
              mode === 'signin'
                ? 'pill-active-glow text-[#ECE5F2]'
                : 'text-[#9C92A6] hover:text-[#ECE5F2]'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('signup');
              setError(null);
            }}
            className={`h-9 rounded-full text-xs font-semibold transition-all ${
              mode === 'signup'
                ? 'pill-active-glow text-[#ECE5F2]'
                : 'text-[#9C92A6] hover:text-[#ECE5F2]'
            }`}
          >
            Create Account
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="mt-4 space-y-3">
          {mode === 'signup' && (
            <div>
              <label htmlFor="signin-name" className="block text-xs font-medium text-[#ECE5F2]">
                Full name
              </label>
              <input
                id="signin-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Aarav Sharma"
                disabled={submitting}
                className="mt-1.5 h-10 w-full rounded-xl border border-[#261F2E] bg-[#0B0A0F] px-3.5 text-sm text-[#ECE5F2] placeholder:text-[#9C92A6] focus:border-[#D4A5FF]/60 focus:outline-none disabled:opacity-60"
              />
            </div>
          )}

          <div>
            <label htmlFor="signin-email" className="block text-xs font-medium text-[#ECE5F2]">
              Work or personal email
            </label>
            <input
              id="signin-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@example.com"
              disabled={submitting}
              className="mt-1.5 h-10 w-full rounded-xl border border-[#261F2E] bg-[#0B0A0F] px-3.5 text-sm text-[#ECE5F2] placeholder:text-[#9C92A6] focus:border-[#D4A5FF]/60 focus:outline-none disabled:opacity-60"
            />
          </div>

          {mode === 'signup' && (
            <div>
              <label htmlFor="signin-referral" className="block text-xs font-medium text-[#ECE5F2]">
                Referral code (optional)
              </label>
              <input
                id="signin-referral"
                type="text"
                value={referralCode}
                onChange={(e) => setReferralCode(e.target.value.toUpperCase())}
                placeholder="Enter invite code"
                disabled={submitting}
                className="mt-1.5 h-10 w-full rounded-xl border border-[#261F2E] bg-[#0B0A0F] px-3.5 font-mono text-xs text-[#ECE5F2] placeholder:text-[#9C92A6] focus:border-[#D4A5FF]/60 focus:outline-none disabled:opacity-60"
              />
            </div>
          )}

          {error && (
            <p className="text-xs text-rose-400" role="alert">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="btn-mauve-primary flex h-11 w-full items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold disabled:opacity-60"
          >
            {submitting && (
              <Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden="true" />
            )}
            {mode === 'signin' ? 'Continue with Email' : 'Create Account'}
          </button>
        </form>

        <div className="mt-5 space-y-2.5 border-t border-[#261F2E] pt-4 text-[11px] text-[#9C92A6]">
          <div className="flex items-start gap-2.5 rounded-xl border border-[#261F2E] bg-[#120F16] p-3">
            <Shield className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#E288B8]" aria-hidden="true" />
            <span>
              Administrators automatically receive <code className="font-mono text-[#ECE5F2]">/admin</code> access when signing in with the server-configured admin email.
            </span>
          </div>
          <div className="flex items-start gap-2.5 rounded-xl border border-[#261F2E] bg-[#120F16] p-3">
            <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#D4A5FF]" aria-hidden="true" />
            <span>
              Your session is protected with secure, encrypted sign-in cookies.
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
