import { CloudUpload, HardDrive, ShieldCheck } from 'lucide-react';
import type { PrivacyLabel } from '../../data/tools';

interface PrivacyBadgeProps {
  label: PrivacyLabel;
  className?: string;
}

const BADGE_STYLES: Record<
  PrivacyLabel,
  {
    icon: typeof ShieldCheck;
    wrapper: string;
    iconClass: string;
  }
> = {
  'Processed on your device': {
    icon: ShieldCheck,
    wrapper: 'border-[#D4A5FF]/28 bg-[#D4A5FF]/10 text-[#D4A5FF]',
    iconClass: 'text-[#D4A5FF]',
  },
  'Sent to AI provider for processing': {
    icon: CloudUpload,
    wrapper: 'border-[#E288B8]/32 bg-[#E288B8]/12 text-[#F0A5D6]',
    iconClass: 'text-[#E288B8]',
  },
  'Saved to your account': {
    icon: HardDrive,
    wrapper: 'border-[#261F2E] bg-[#1B1622] text-[#ECE5F2]',
    iconClass: 'text-[#D4A5FF]',
  },
};

export function PrivacyBadge({ label, className = '' }: PrivacyBadgeProps) {
  const style = BADGE_STYLES[label];
  const Icon = style.icon;

  return (
    <div
      className={`inline-flex max-w-full items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium leading-tight ${style.wrapper} ${className}`}
      role="status"
      aria-label={`Privacy runtime: ${label}`}
    >
      <Icon className={`h-3.5 w-3.5 shrink-0 ${style.iconClass}`} aria-hidden="true" />
      <span className="truncate">{label}</span>
    </div>
  );
}
