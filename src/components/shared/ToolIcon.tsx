import {
  BadgeCheck,
  Calculator,
  CalendarDays,
  CaseSensitive,
  ClipboardList,
  FileImage,
  FilePlus2,
  FileSpreadsheet,
  FileText,
  FileUp,
  Image,
  Languages,
  Layers,
  LayoutGrid,
  MessageSquareText,
  Minimize2,
  Palette,
  PenTool,
  QrCode,
  ReceiptText,
  RotateCw,
  Scissors,
  ShieldAlert,
  Smile,
  TableProperties,
  Trash2,
  Type,
  UserCheck,
  type LucideProps,
} from 'lucide-react';

const ICON_MAP: Record<string, React.ComponentType<LucideProps>> = {
  Layers,
  Scissors,
  RotateCw,
  Minimize2,
  Trash2,
  LayoutGrid,
  FileImage,
  Image,
  FileUp,
  FilePlus2,
  MessageSquareText,
  FileText,
  TableProperties,
  Languages,
  UserCheck,
  ShieldAlert,
  ReceiptText,
  FileSpreadsheet,
  ClipboardList,
  BadgeCheck,
  Calculator,
  Smile,
  Type,
  Palette,
  PenTool,
  QrCode,
  CaseSensitive,
  CalendarDays,
};

interface ToolIconProps extends LucideProps {
  name: string;
}

export function ToolIcon({ name, className = 'h-4 w-4', ...props }: ToolIconProps) {
  const Icon = ICON_MAP[name] ?? FileText;
  return <Icon className={className} aria-hidden="true" {...props} />;
}
