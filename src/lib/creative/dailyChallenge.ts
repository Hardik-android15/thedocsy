export interface DailyCreativePrompt {
  id: string;
  title: string;
  category: 'Typography' | 'Color & Access' | 'Layout' | 'Visual Craft' | 'Information Design';
  brief: string;
  constraint: string;
  estimatedMinutes: number;
}

export const CREATIVE_PROMPTS: DailyCreativePrompt[] = [
  {
    id: 'prompt-invoice-header',
    title: 'Two-Weight Typographic Invoice',
    category: 'Typography',
    brief:
      'Design a clean client invoice header using only Regular (400) and SemiBold (600) weights. Rely on generous vertical spacing and alignment instead of borders or background boxes.',
    constraint: 'Maximum 2 colors + neutral background.',
    estimatedMinutes: 15,
  },
  {
    id: 'prompt-wcag-alert',
    title: 'WCAG AA Dark-Mode Alert Card',
    category: 'Color & Access',
    brief:
      'Pick a muted slate background and choose an amber warning text shade that maintains at least a 4.5:1 contrast ratio. Pair the color with a concise icon and unambiguous wording.',
    constraint: 'Test contrast inside Color Playground.',
    estimatedMinutes: 10,
  },
  {
    id: 'prompt-exec-summary',
    title: 'Single-Page Executive Summary',
    category: 'Information Design',
    brief:
      'Condense a 5-paragraph technical announcement into three crisp takeaways under 18 words each. Ensure a reader scanning only the first three words of each line gets the story.',
    constraint: 'No decorative emojis or pill badges.',
    estimatedMinutes: 12,
  },
  {
    id: 'prompt-signature-mark',
    title: 'Monoline Brand Signature Mark',
    category: 'Visual Craft',
    brief:
      'Sketch a balanced initials signature inside Signature Creator using a consistent 2.5px stroke. Aim for a recognizable horizontal baseline you could place at the bottom of a contract.',
    constraint: 'Export on a transparent background.',
    estimatedMinutes: 8,
  },
  {
    id: 'prompt-mobile-card',
    title: 'Clear Mobile Document Card',
    category: 'Layout',
    brief:
      'Lay out a 320px-wide summary card showing document title, date, file size, and one download action with zero horizontal scrolling and generous touch padding.',
    constraint: 'At least 44px height on the primary button.',
    estimatedMinutes: 15,
  },
  {
    id: 'prompt-qr-quiet-zone',
    title: 'QR Print Placement Study',
    category: 'Visual Craft',
    brief:
      'Generate a high-contrast QR code for a portfolio URL and reserve a crisp quiet zone around all four borders so phone cameras lock onto it instantly in dim lighting.',
    constraint: 'Keep foreground-to-background contrast above 7:1.',
    estimatedMinutes: 10,
  },
  {
    id: 'prompt-tabular-compare',
    title: 'Tabular Financial Comparison Row',
    category: 'Information Design',
    brief:
      'Compare three project quote options side by side using aligned tabular figures for hours, tax, and net payable INR total so decimals sit cleanly on the same vertical axis.',
    constraint: 'Zero nested boxes inside rows.',
    estimatedMinutes: 15,
  },
  {
    id: 'prompt-empty-state',
    title: 'Calm Empty-State Microcopy',
    category: 'Information Design',
    brief:
      'Rewrite a blank-folder screen so a first-time user understands in one sentence what belongs there and sees exactly one clear next action without playful filler.',
    constraint: 'Under 20 words total.',
    estimatedMinutes: 10,
  },
  {
    id: 'prompt-mono-palette',
    title: 'Monochromatic Elevation Scale',
    category: 'Color & Access',
    brief:
      'Build a 5-step monochromatic surface scale in Color Playground that separates base canvas, card, elevated drawer, border, and subtle caption text without using pure black or pure white.',
    constraint: 'Keep body text above 4.5:1 on every surface.',
    estimatedMinutes: 12,
  },
  {
    id: 'prompt-reading-measure',
    title: 'Comfortable Reading Measure',
    category: 'Typography',
    brief:
      'Tune a long-form paragraph in Font Playground until line length sits around 60–72 characters with relaxed line-height that makes scanning across lines effortless.',
    constraint: 'Adjust only size, line-height, and letter-spacing.',
    estimatedMinutes: 8,
  },
  {
    id: 'prompt-consent-banner',
    title: 'Honest Privacy Consent Notice',
    category: 'Information Design',
    brief:
      'Draft a two-sentence data-handling notice explaining precisely what leaves the device, why it is sent, and how the user confirms before anything executes.',
    constraint: 'No hidden fine print or dark patterns.',
    estimatedMinutes: 12,
  },
  {
    id: 'prompt-grid-poster',
    title: 'Swiss Grid Event Announcement',
    category: 'Layout',
    brief:
      'Arrange a workshop title, date, location, and URL on a strict two-column left-aligned grid using only horizontal divider lines to group related information.',
    constraint: 'No centered text anywhere.',
    estimatedMinutes: 15,
  },
  {
    id: 'prompt-form-labels',
    title: 'Accessible Form Label Audit',
    category: 'Layout',
    brief:
      'Sketch a 4-field billing address form where every input keeps a visible label above the field, clear focus ring, and inline validation message beneath it.',
    constraint: 'Do not rely on placeholders as labels.',
    estimatedMinutes: 10,
  },
  {
    id: 'prompt-diagram-caption',
    title: 'Plain-Language Error Message',
    category: 'Information Design',
    brief:
      'Translate a cryptic technical error ("ERR_ENCRYPTED_STREAM_42") into a helpful two-part message: what happened in plain language, and what the user can do next.',
    constraint: 'Zero blame or robotic jargon.',
    estimatedMinutes: 8,
  },
];

export function getDayOfYear(date: Date = new Date()): number {
  const start = new Date(date.getFullYear(), 0, 0);
  const diff = date.getTime() - start.getTime();
  return Math.floor(diff / 86_400_000);
}

export function getDailyPrompt(date: Date = new Date()): {
  prompt: DailyCreativePrompt;
  dateKey: string;
  dayOfYear: number;
  displayDate: string;
} {
  const dayOfYear = getDayOfYear(date);
  const prompt = CREATIVE_PROMPTS[dayOfYear % CREATIVE_PROMPTS.length];
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  const dateKey = `${y}-${m}-${d}`;
  const displayDate = date.toLocaleDateString(undefined, {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  return { prompt, dateKey, dayOfYear, displayDate };
}
