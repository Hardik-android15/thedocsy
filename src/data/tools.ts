export type PrivacyLabel =
  | 'Processed on your device'
  | 'Sent to AI provider for processing'
  | 'Saved to your account';

export type ToolCategory = 'pdf-tools' | 'ai' | 'business' | 'creative-lab';

export interface ToolDefinition {
  id: string;
  slug: string;
  route: string;
  title: string;
  shortTitle: string;
  description: string;
  category: ToolCategory;
  categoryLabel: string;
  privacyLabel: PrivacyLabel;
  runtimeLabel: string;
  keywords: string[];
  acceptedTypes?: string;
  creditCost?: number;
  iconName: string;
}

export interface CategoryMeta {
  id: ToolCategory;
  route: string;
  title: string;
  shortTitle: string;
  description: string;
  privacyLabel: PrivacyLabel;
  accent: 'cyan' | 'purple';
}

export const CATEGORY_META: Record<ToolCategory, CategoryMeta> = {
  'pdf-tools': {
    id: 'pdf-tools',
    route: '/pdf-tools',
    title: 'PDF Tools',
    shortTitle: 'PDF Tools',
    description:
      'Merge, split, rotate, compress, organize, and convert PDF files right inside your browser with zero file uploads.',
    privacyLabel: 'Processed on your device',
    accent: 'cyan',
  },
  ai: {
    id: 'ai',
    route: '/ai',
    title: 'AI Workspace',
    shortTitle: 'AI Workspace',
    description:
      'Summarize reports, ask grounded questions, extract invoice fields, translate text, and audit resumes or contracts after explicit consent.',
    privacyLabel: 'Sent to AI provider for processing',
    accent: 'purple',
  },
  business: {
    id: 'business',
    route: '/business',
    title: 'Business Tools',
    shortTitle: 'Business Tools',
    description:
      'Generate crisp invoices, GST-compliant bills, quotations, receipts, and estimates with exact INR totals.',
    privacyLabel: 'Processed on your device',
    accent: 'cyan',
  },
  'creative-lab': {
    id: 'creative-lab',
    route: '/creative-lab',
    title: 'Creative Lab',
    shortTitle: 'Creative Lab',
    description:
      'Practical browser utilities for signatures, typography, color contrast, QR codes, text styling, memes, and daily prompts.',
    privacyLabel: 'Processed on your device',
    accent: 'purple',
  },
};

export const ALL_TOOLS: ToolDefinition[] = [
  // PDF Tools (10 exact routes from PRD Section 3)
  {
    id: 'merge-pdf',
    slug: 'merge-pdf',
    route: '/pdf-tools/merge-pdf',
    title: 'Merge PDF',
    shortTitle: 'Merge PDF',
    description: 'Combine multiple PDF documents into one ordered file directly in your browser.',
    category: 'pdf-tools',
    categoryLabel: 'PDF Tools',
    privacyLabel: 'Processed on your device',
    runtimeLabel: 'Runs on-device',
    keywords: ['combine', 'join', 'stitch', 'multiple', 'pdf', 'merge'],
    acceptedTypes: 'application/pdf',
    iconName: 'Layers',
  },
  {
    id: 'split-pdf',
    slug: 'split-pdf',
    route: '/pdf-tools/split-pdf',
    title: 'Split PDF',
    shortTitle: 'Split PDF',
    description: 'Extract individual pages or custom ranges into separate PDF documents.',
    category: 'pdf-tools',
    categoryLabel: 'PDF Tools',
    privacyLabel: 'Processed on your device',
    runtimeLabel: 'Runs on-device',
    keywords: ['extract', 'separate', 'cut', 'range', 'pages', 'split'],
    acceptedTypes: 'application/pdf',
    iconName: 'Scissors',
  },
  {
    id: 'rotate-pdf',
    slug: 'rotate-pdf',
    route: '/pdf-tools/rotate-pdf',
    title: 'Rotate PDF',
    shortTitle: 'Rotate PDF',
    description: 'Fix sideways or upside-down pages individually or rotate an entire document at once.',
    category: 'pdf-tools',
    categoryLabel: 'PDF Tools',
    privacyLabel: 'Processed on your device',
    runtimeLabel: 'Runs on-device',
    keywords: ['turn', 'orientation', 'angle', '90', '180', 'landscape', 'portrait'],
    acceptedTypes: 'application/pdf',
    iconName: 'RotateCw',
  },
  {
    id: 'compress-pdf',
    slug: 'compress-pdf',
    route: '/pdf-tools/compress-pdf',
    title: 'Compress PDF',
    shortTitle: 'Compress PDF',
    description: 'Optimize PDF structure and reduce unnecessary overhead locally on your device.',
    category: 'pdf-tools',
    categoryLabel: 'PDF Tools',
    privacyLabel: 'Processed on your device',
    runtimeLabel: 'Runs on-device',
    keywords: ['reduce', 'size', 'shrink', 'optimize', 'mb', 'kb', 'compress'],
    acceptedTypes: 'application/pdf',
    iconName: 'Minimize2',
  },
  {
    id: 'remove-pages',
    slug: 'remove-pages',
    route: '/pdf-tools/remove-pages',
    title: 'Remove Pages',
    shortTitle: 'Remove Pages',
    description: 'Visually pick unwanted pages from any PDF and export a clean copy.',
    category: 'pdf-tools',
    categoryLabel: 'PDF Tools',
    privacyLabel: 'Processed on your device',
    runtimeLabel: 'Runs on-device',
    keywords: ['delete', 'drop', 'remove', 'strip', 'blank', 'pages'],
    acceptedTypes: 'application/pdf',
    iconName: 'Trash2',
  },
  {
    id: 'organize-pdf',
    slug: 'organize-pdf',
    route: '/pdf-tools/organize-pdf',
    title: 'Organize PDF',
    shortTitle: 'Organize PDF',
    description: 'Reorder PDF pages into any sequence using keyboard controls or quick move buttons.',
    category: 'pdf-tools',
    categoryLabel: 'PDF Tools',
    privacyLabel: 'Processed on your device',
    runtimeLabel: 'Runs on-device',
    keywords: ['reorder', 'sort', 'arrange', 'move', 'pages', 'organize'],
    acceptedTypes: 'application/pdf',
    iconName: 'LayoutGrid',
  },
  {
    id: 'pdf-to-jpg',
    slug: 'pdf-to-jpg',
    route: '/pdf-tools/pdf-to-jpg',
    title: 'PDF to JPG',
    shortTitle: 'PDF to JPG',
    description: 'Render each PDF page as a sharp JPEG image at your preferred resolution.',
    category: 'pdf-tools',
    categoryLabel: 'PDF Tools',
    privacyLabel: 'Processed on your device',
    runtimeLabel: 'Private & fast',
    keywords: ['convert', 'image', 'jpeg', 'jpg', 'export', 'raster'],
    acceptedTypes: 'application/pdf',
    iconName: 'FileImage',
  },
  {
    id: 'pdf-to-png',
    slug: 'pdf-to-png',
    route: '/pdf-tools/pdf-to-png',
    title: 'PDF to PNG',
    shortTitle: 'PDF to PNG',
    description: 'Export crisp lossless PNG renders of individual PDF pages or complete decks.',
    category: 'pdf-tools',
    categoryLabel: 'PDF Tools',
    privacyLabel: 'Processed on your device',
    runtimeLabel: 'Private & fast',
    keywords: ['convert', 'image', 'png', 'lossless', 'export', 'render'],
    acceptedTypes: 'application/pdf',
    iconName: 'Image',
  },
  {
    id: 'jpg-to-pdf',
    slug: 'jpg-to-pdf',
    route: '/pdf-tools/jpg-to-pdf',
    title: 'JPG to PDF',
    shortTitle: 'JPG to PDF',
    description: 'Package JPEG photos and scans into an aligned A4 or Letter PDF document.',
    category: 'pdf-tools',
    categoryLabel: 'PDF Tools',
    privacyLabel: 'Processed on your device',
    runtimeLabel: 'Runs on-device',
    keywords: ['image', 'photo', 'jpeg', 'jpg', 'create', 'pdf', 'scan'],
    acceptedTypes: 'image/jpeg,image/jpg',
    iconName: 'FileUp',
  },
  {
    id: 'png-to-pdf',
    slug: 'png-to-pdf',
    route: '/pdf-tools/png-to-pdf',
    title: 'PNG to PDF',
    shortTitle: 'PNG to PDF',
    description: 'Convert PNG screenshots and diagrams into a print-ready PDF with custom margins.',
    category: 'pdf-tools',
    categoryLabel: 'PDF Tools',
    privacyLabel: 'Processed on your device',
    runtimeLabel: 'Runs on-device',
    keywords: ['image', 'screenshot', 'png', 'create', 'pdf', 'margins'],
    acceptedTypes: 'image/png',
    iconName: 'FilePlus2',
  },
  {
    id: 'pdf-to-word',
    slug: 'pdf-to-word',
    route: '/pdf-tools/pdf-to-word',
    title: 'PDF to Word',
    shortTitle: 'PDF to Word',
    description: 'Convert text-based PDFs into editable .docx Word documents directly in your browser.',
    category: 'pdf-tools',
    categoryLabel: 'PDF Tools',
    privacyLabel: 'Processed on your device',
    runtimeLabel: 'Runs on-device',
    keywords: ['word', 'docx', 'convert', 'edit', 'document', 'pdf'],
    acceptedTypes: 'application/pdf',
    iconName: 'FileText',
  },
  {
    id: 'pdf-to-excel',
    slug: 'pdf-to-excel',
    route: '/pdf-tools/pdf-to-excel',
    title: 'PDF to Excel',
    shortTitle: 'PDF to Excel',
    description: 'Extract tabular rows and columns from PDFs into multi-sheet .xlsx spreadsheets locally.',
    category: 'pdf-tools',
    categoryLabel: 'PDF Tools',
    privacyLabel: 'Processed on your device',
    runtimeLabel: 'Runs on-device',
    keywords: ['excel', 'xlsx', 'spreadsheet', 'table', 'csv', 'extract', 'pdf'],
    acceptedTypes: 'application/pdf',
    iconName: 'FileSpreadsheet',
  },
  {
    id: 'word-to-pdf',
    slug: 'word-to-pdf',
    route: '/pdf-tools/word-to-pdf',
    title: 'Word to PDF',
    shortTitle: 'Word to PDF',
    description: 'Turn .docx Word documents into clean, paginated A4 PDFs without uploading files.',
    category: 'pdf-tools',
    categoryLabel: 'PDF Tools',
    privacyLabel: 'Processed on your device',
    runtimeLabel: 'Runs on-device',
    keywords: ['word', 'docx', 'convert', 'export', 'pdf'],
    acceptedTypes: '.docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    iconName: 'FileUp',
  },
  {
    id: 'excel-to-pdf',
    slug: 'excel-to-pdf',
    route: '/pdf-tools/excel-to-pdf',
    title: 'Excel to PDF',
    shortTitle: 'Excel to PDF',
    description: 'Render .xlsx or .csv worksheets as crisp paginated PDF tables in portrait or landscape.',
    category: 'pdf-tools',
    categoryLabel: 'PDF Tools',
    privacyLabel: 'Processed on your device',
    runtimeLabel: 'Runs on-device',
    keywords: ['excel', 'xlsx', 'csv', 'spreadsheet', 'table', 'pdf'],
    acceptedTypes: '.xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv',
    iconName: 'TableProperties',
  },

  // AI Workspace (6 exact routes from PRD Section 3)
  {
    id: 'chat-with-pdf',
    slug: 'chat-with-pdf',
    route: '/ai/chat-with-pdf',
    title: 'Chat with PDF',
    shortTitle: 'Chat with PDF',
    description: 'Ask grounded questions across your document text and inspect page-linked citations.',
    category: 'ai',
    categoryLabel: 'AI Workspace',
    privacyLabel: 'Sent to AI provider for processing',
    runtimeLabel: 'Secure AI',
    keywords: ['ask', 'qa', 'chat', 'citations', 'questions', 'pdf', 'ai'],
    acceptedTypes: 'application/pdf,text/plain',
    creditCost: 1,
    iconName: 'MessageSquareText',
  },
  {
    id: 'pdf-summary',
    slug: 'pdf-summary',
    route: '/ai/pdf-summary',
    title: 'PDF Summary',
    shortTitle: 'PDF Summary',
    description: 'Condense lengthy papers and reports into concise, detailed, or section-wise briefs.',
    category: 'ai',
    categoryLabel: 'AI Workspace',
    privacyLabel: 'Sent to AI provider for processing',
    runtimeLabel: 'Secure AI',
    keywords: ['summarize', 'tldr', 'brief', 'bullets', 'notes', 'ai'],
    acceptedTypes: 'application/pdf,text/plain',
    creditCost: 2,
    iconName: 'FileText',
  },
  {
    id: 'document-extractor',
    slug: 'document-extractor',
    route: '/ai/document-extractor',
    title: 'Document Extractor',
    shortTitle: 'Extractor',
    description: 'Pull dates, GSTINs, invoice numbers, and totals into editable JSON or CSV tables.',
    category: 'ai',
    categoryLabel: 'AI Workspace',
    privacyLabel: 'Sent to AI provider for processing',
    runtimeLabel: 'Secure AI',
    keywords: ['extract', 'json', 'csv', 'gstin', 'metadata', 'fields', 'table'],
    acceptedTypes: 'application/pdf,image/*,text/plain',
    creditCost: 2,
    iconName: 'TableProperties',
  },
  {
    id: 'document-translator',
    slug: 'document-translator',
    route: '/ai/document-translator',
    title: 'Document Translator',
    shortTitle: 'Translator',
    description: 'Translate extracted document text across major languages with side-by-side review.',
    category: 'ai',
    categoryLabel: 'AI Workspace',
    privacyLabel: 'Sent to AI provider for processing',
    runtimeLabel: 'Secure AI',
    keywords: ['translate', 'hindi', 'english', 'spanish', 'language', 'convert'],
    acceptedTypes: 'application/pdf,text/plain',
    creditCost: 2,
    iconName: 'Languages',
  },
  {
    id: 'resume-analyzer',
    slug: 'resume-analyzer',
    route: '/ai/resume-analyzer',
    title: 'Resume Analyzer',
    shortTitle: 'Resume Analyzer',
    description: 'Audit CV clarity, structure, and skills alignment against an optional job description.',
    category: 'ai',
    categoryLabel: 'AI Workspace',
    privacyLabel: 'Sent to AI provider for processing',
    runtimeLabel: 'Secure AI',
    keywords: ['cv', 'resume', 'job', 'ats', 'audit', 'skills', 'feedback'],
    acceptedTypes: 'application/pdf,text/plain',
    creditCost: 3,
    iconName: 'UserCheck',
  },
  {
    id: 'contract-analyzer',
    slug: 'contract-analyzer',
    route: '/ai/contract-analyzer',
    title: 'Contract Analyzer',
    shortTitle: 'Contract Analyzer',
    description: 'Highlight key clauses, obligations, and renewal dates for informational review.',
    category: 'ai',
    categoryLabel: 'AI Workspace',
    privacyLabel: 'Sent to AI provider for processing',
    runtimeLabel: 'Secure AI',
    keywords: ['agreement', 'legal', 'clause', 'renewal', 'nda', 'contract'],
    acceptedTypes: 'application/pdf,text/plain',
    creditCost: 4,
    iconName: 'ShieldAlert',
  },

  // Business Tools (5 exact routes from PRD Section 3)
  {
    id: 'invoice-generator',
    slug: 'invoice-generator',
    route: '/business/invoice-generator',
    title: 'Invoice Generator',
    shortTitle: 'Invoice Generator',
    description: 'Create clean itemized client invoices with automatic INR totals and discounts.',
    category: 'business',
    categoryLabel: 'Business Tools',
    privacyLabel: 'Processed on your device',
    runtimeLabel: 'Exact math',
    keywords: ['bill', 'invoice', 'inr', 'client', 'freelance', 'pdf'],
    iconName: 'ReceiptText',
  },
  {
    id: 'gst-invoice',
    slug: 'gst-invoice',
    route: '/business/gst-invoice',
    title: 'GST Invoice',
    shortTitle: 'GST Invoice',
    description: 'Build GST-compliant tax invoices splitting CGST, SGST, and IGST accurately.',
    category: 'business',
    categoryLabel: 'Business Tools',
    privacyLabel: 'Processed on your device',
    runtimeLabel: 'Exact math',
    keywords: ['gst', 'cgst', 'sgst', 'igst', 'gstin', 'tax', 'india', 'inr'],
    iconName: 'FileSpreadsheet',
  },
  {
    id: 'quotation-generator',
    slug: 'quotation-generator',
    route: '/business/quotation-generator',
    title: 'Quotation Generator',
    shortTitle: 'Quotation',
    description: 'Draft formal project price quotations with validity dates and tax breakdowns.',
    category: 'business',
    categoryLabel: 'Business Tools',
    privacyLabel: 'Processed on your device',
    runtimeLabel: 'Exact math',
    keywords: ['quote', 'proposal', 'bid', 'pricing', 'quotation', 'inr'],
    iconName: 'ClipboardList',
  },
  {
    id: 'receipt-generator',
    slug: 'receipt-generator',
    route: '/business/receipt-generator',
    title: 'Receipt Generator',
    shortTitle: 'Receipt',
    description: 'Issue clear payment acknowledgment receipts with method, reference ID, and totals.',
    category: 'business',
    categoryLabel: 'Business Tools',
    privacyLabel: 'Processed on your device',
    runtimeLabel: 'Exact math',
    keywords: ['payment', 'paid', 'acknowledgment', 'receipt', 'inr'],
    iconName: 'BadgeCheck',
  },
  {
    id: 'estimate-generator',
    slug: 'estimate-generator',
    route: '/business/estimate-generator',
    title: 'Estimate Generator',
    shortTitle: 'Estimate',
    description: 'Prepare transparent pre-project cost estimates with optional item discounts.',
    category: 'business',
    categoryLabel: 'Business Tools',
    privacyLabel: 'Processed on your device',
    runtimeLabel: 'Exact math',
    keywords: ['cost', 'forecast', 'scope', 'budget', 'estimate', 'inr'],
    iconName: 'Calculator',
  },

  // Creative Lab (7 exact routes from PRD Section 3 — strictly no games)
  {
    id: 'meme-generator',
    slug: 'meme-generator',
    route: '/creative-lab/meme-generator',
    title: 'Meme Generator',
    shortTitle: 'Meme Generator',
    description: 'Compose crisp captioned graphics on a local canvas with editable text overlays.',
    category: 'creative-lab',
    categoryLabel: 'Creative Lab',
    privacyLabel: 'Processed on your device',
    runtimeLabel: 'HTML5 canvas',
    keywords: ['caption', 'image', 'canvas', 'graphic', 'meme', 'png'],
    iconName: 'Smile',
  },
  {
    id: 'font-playground',
    slug: 'font-playground',
    route: '/creative-lab/font-playground',
    title: 'Font Playground',
    shortTitle: 'Font Playground',
    description: 'Preview typefaces, tune scale and tracking, and copy ready-to-use CSS snippets.',
    category: 'creative-lab',
    categoryLabel: 'Creative Lab',
    privacyLabel: 'Processed on your device',
    runtimeLabel: 'CSS engine',
    keywords: ['typography', 'font', 'letter spacing', 'line height', 'css'],
    iconName: 'Type',
  },
  {
    id: 'color-playground',
    slug: 'color-playground',
    route: '/creative-lab/color-playground',
    title: 'Color Playground',
    shortTitle: 'Color Playground',
    description: 'Generate color harmonies and check WCAG 2.1 contrast ratios for AA and AAA text.',
    category: 'creative-lab',
    categoryLabel: 'Creative Lab',
    privacyLabel: 'Processed on your device',
    runtimeLabel: 'Color math engine',
    keywords: ['palette', 'hex', 'rgb', 'contrast', 'wcag', 'accessibility', 'color'],
    iconName: 'Palette',
  },
  {
    id: 'signature-creator',
    slug: 'signature-creator',
    route: '/creative-lab/signature-creator',
    title: 'Signature Creator',
    shortTitle: 'Signature Creator',
    description: 'Draw a smooth digital signature with mouse or touch and export a transparent PNG.',
    category: 'creative-lab',
    categoryLabel: 'Creative Lab',
    privacyLabel: 'Processed on your device',
    runtimeLabel: 'Pointer canvas',
    keywords: ['sign', 'draw', 'handwritten', 'autograph', 'png', 'signature'],
    iconName: 'PenTool',
  },
  {
    id: 'qr-generator',
    slug: 'qr-generator',
    route: '/creative-lab/qr-generator',
    title: 'QR Generator',
    shortTitle: 'QR Generator',
    description: 'Design custom-colored QR code graphics for URLs, text, Wi-Fi, or contact cards.',
    category: 'creative-lab',
    categoryLabel: 'Creative Lab',
    privacyLabel: 'Processed on your device',
    runtimeLabel: 'SVG generator',
    keywords: ['barcode', 'qr', 'url', 'wifi', 'vcard', 'svg', 'scan'],
    iconName: 'QrCode',
  },
  {
    id: 'text-styler',
    slug: 'text-styler',
    route: '/creative-lab/text-styler',
    title: 'Text Styler',
    shortTitle: 'Text Styler',
    description: 'Convert plain text into bold, italic, monospace, script, or framed Unicode styles.',
    category: 'creative-lab',
    categoryLabel: 'Creative Lab',
    privacyLabel: 'Processed on your device',
    runtimeLabel: 'Unicode mapper',
    keywords: ['unicode', 'bold', 'italic', 'script', 'fancy', 'bio', 'text'],
    iconName: 'CaseSensitive',
  },
  {
    id: 'daily-challenge',
    slug: 'daily-challenge',
    route: '/creative-lab/daily-challenge',
    title: 'Daily Creative Challenge',
    shortTitle: 'Daily Challenge',
    description: 'One focused design and typography prompt each day with quiet local note tracking.',
    category: 'creative-lab',
    categoryLabel: 'Creative Lab',
    privacyLabel: 'Processed on your device',
    runtimeLabel: 'Local static prompt',
    keywords: ['prompt', 'daily', 'practice', 'design', 'creative', 'challenge'],
    iconName: 'CalendarDays',
  },
];

export interface PricingTier {
  id: 'free' | 'starter' | 'pro' | 'business';
  name: string;
  audience: string;
  monthlyPriceINR: number;
  annualPriceINR?: number;
  aiQuota: string;
  fileLimit: string;
  highlighted?: boolean;
  ctaLabel: string;
  features: string[];
}

export const PRICING_TIERS: PricingTier[] = [
  {
    id: 'free',
    name: 'Free',
    audience: 'For everyday document tasks',
    monthlyPriceINR: 0,
    aiQuota: '5 AI actions / day',
    fileLimit: 'Up to 25 MB local files',
    ctaLabel: 'Start Free',
    features: [
      'All 10 local PDF tools with zero uploads',
      'All 5 business calculators (INR & GST)',
      'All 7 Creative Lab browser utilities',
      '5 consented AI actions per day',
    ],
  },
  {
    id: 'starter',
    name: 'Starter',
    audience: 'For students & solo creators',
    monthlyPriceINR: 49,
    aiQuota: '100 AI credits / month',
    fileLimit: 'Up to 50 MB local files',
    ctaLabel: 'Choose Starter',
    features: [
      'Everything in Free',
      '100 monthly AI credits across all AI tools',
      'Saved invoice templates in your account',
      'Standard AI processing queue',
    ],
  },
  {
    id: 'pro',
    name: 'Pro',
    audience: 'For heavy users & freelancers',
    monthlyPriceINR: 99,
    annualPriceINR: 799,
    aiQuota: '500 AI credits / month',
    fileLimit: 'Up to 100 MB local files',
    highlighted: true,
    ctaLabel: 'Upgrade to Pro',
    features: [
      'Everything in Starter',
      '500 monthly AI credits with transparent cost labels',
      'Large multi-page document summaries',
      'Batch CSV & JSON extraction history',
    ],
  },
  {
    id: 'business',
    name: 'Business',
    audience: 'For commercial teams & studios',
    monthlyPriceINR: 299,
    aiQuota: '2,000 AI credits / month',
    fileLimit: 'Up to 150 MB local files',
    ctaLabel: 'Choose Business',
    features: [
      'Everything in Pro',
      '2,000 monthly AI credits shared workspace pool',
      'Priority support & billing invoices',
      'Extended saved document archive',
    ],
  },
];

export const FAQ_ITEMS = [
  {
    question: 'Are my PDF files uploaded when I use Merge, Split, or Compress?',
    answer:
      'No. Every tool in PDF Tools, Business Tools, and Creative Lab carries the "Processed on your device" label and is designed to execute purely inside your browser memory without uploading raw files to any server.',
  },
  {
    question: 'How does consent work inside the AI Workspace?',
    answer:
      'Every AI tool displays the "Sent to AI provider for processing" badge alongside a mandatory ConsentBanner. No extracted text leaves your browser until you explicitly check confirmation and click the action button showing its exact credit cost.',
  },
  {
    question: 'Is the GST Invoice calculator powered by AI?',
    answer:
      'Never. Financial calculations for subtotals, discounts, CGST, SGST, IGST, and grand totals use exact formula-based math rounded to two decimal places so every amount stays accurate.',
  },
  {
    question: 'Why are AI plans credit-based instead of unlimited?',
    answer:
      'Transparent quotas keep pricing fair and predictable. Local PDF, Business, and Creative tools stay free to use, while AI actions clearly state their credit cost before you confirm.',
  },
  {
    question: 'Is Contract Analyzer a replacement for a lawyer?',
    answer:
      'No. Contract Analyzer highlights clauses, obligations, and dates for informational review only. Always consult a qualified legal professional before signing or acting on legal agreements.',
  },
  {
    question: 'Are there any games in Creative Lab?',
    answer:
      'No. Creative Lab strictly focuses on practical creative utilities: meme composition, typography testing, WCAG color checking, signatures, QR codes, Unicode text styling, and one calm daily design prompt.',
  },
];

export const DAILY_CHALLENGES = [
  {
    title: 'Two-Weight Typographic Invoice',
    brief:
      'Design a clean client invoice header using only Regular (400) and SemiBold (600) weights. Rely on generous vertical spacing and alignment instead of borders or background boxes.',
    constraint: 'Maximum 2 colors + neutral background.',
    estimatedMinutes: 15,
  },
  {
    title: 'WCAG AA Dark-Mode Alert Card',
    brief:
      'Pick a muted slate background and choose an amber warning text shade that maintains at least a 4.5:1 contrast ratio. Pair the color with a concise icon and unambiguous wording.',
    constraint: 'Test contrast inside Color Playground.',
    estimatedMinutes: 10,
  },
  {
    title: 'Single-Page Executive Summary',
    brief:
      'Condense a 5-paragraph technical announcement into three crisp takeaways under 18 words each. Ensure a reader scanning only the first three words of each line gets the story.',
    constraint: 'No decorative emojis or pill badges.',
    estimatedMinutes: 12,
  },
  {
    title: 'Monoline Brand Signature Mark',
    brief:
      'Sketch a balanced initials signature inside Signature Creator using a consistent 2.5px stroke. Aim for a recognizable horizontal baseline you could place at the bottom of a contract.',
    constraint: 'Export on a transparent background.',
    estimatedMinutes: 8,
  },
  {
    title: 'Clear Mobile Document Card',
    brief:
      'Lay out a 320px-wide summary card showing document title, date, file size, and one download action with zero horizontal scrolling and generous touch padding.',
    constraint: 'At least 44px height on the primary button.',
    estimatedMinutes: 15,
  },
  {
    title: 'QR Print Placement Study',
    brief:
      'Generate a high-contrast QR code for a portfolio URL and reserve a crisp quiet zone around all four borders so phone cameras lock onto it instantly in dim lighting.',
    constraint: 'Keep foreground-to-background contrast above 7:1.',
    estimatedMinutes: 10,
  },
  {
    title: 'Tabular Financial Comparison Row',
    brief:
      'Compare three project quote options side by side using aligned tabular figures for hours, tax, and net payable INR total so decimals sit cleanly on the same vertical axis.',
    constraint: 'Zero nested boxes inside rows.',
    estimatedMinutes: 15,
  },
];

export function getToolsByCategory(category: ToolCategory): ToolDefinition[] {
  return ALL_TOOLS.filter((tool) => tool.category === category);
}

export function getToolByRoute(route: string): ToolDefinition | undefined {
  return ALL_TOOLS.find((tool) => tool.route === route);
}
