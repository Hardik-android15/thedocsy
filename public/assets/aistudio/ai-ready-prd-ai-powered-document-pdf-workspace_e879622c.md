# AI-Ready PRD: AI-Powered Document & PDF Workspace

**Version:** 1.0 (AI-Execution Spec) | **Status:** Pre-development | **Business Model:** Freemium SaaS | **Initial Budget Target:** ₹0 (free tiers & open-source)

---

## 0. AI Coding Agent Instructions & Global Guardrails

This specification document serves as the absolute blueprint for automated code generation engines (e.g., Antigravity, Claude Code, Cursor Composer). The following instructions constitute unbreakable rules of engagement.

* **Zero Scope Drift:** Implement every feature, route, calculator, and sub-tool specified across Sections 3, 4, and 5. Under no circumstances may features be truncated, replaced with external API services unless explicitly listed, or omitted. The Creative Lab strictly contains no games.
* **Sequential Phased Execution:** Do not attempt whole-project generation in a single context window. Follow Phase 0 through Phase 6 sequentially. Perform type-checking (`tsc --noEmit`), lint checks, and route verification at the conclusion of each phase before proceeding.
* **Client-Side Processing Mandate:** PDF file manipulation (merging, splitting, rotating, reorganizing, page removal, image rendering, and document conversion) and financial document arithmetic MUST run locally in the user's browser runtime. Zero raw PDF or invoice files may be uploaded to a backend server for client-side tools.
* **Architectural Separation of Concerns:** Core domain business logic must remain decoupled from presentation components. Place algorithms, parsers, and calculations in `src/lib/`, UI components in `src/components/`, and Next.js page definitions in `src/app/`.
* **Zero Secret Leakage:** Environment variables prefixed with `NEXT_PUBLIC_` are explicitly prohibited from containing AI provider credentials, database secrets, or private keys. AI service operations, rate limiting, and credit deductions must execute solely within Next.js Route Handlers (`src/app/api/**`).
* **Auditable Privacy Labels:** Every interactive tool page must display a persistent visual badge stating exactly one of the following: `"Processed on your device"`, `"Sent to AI provider for processing"`, or `"Saved to your account"`.
* **Resilient Error Handling:** No unhandled runtime exceptions, browser console dump strings, or provider JSON payloads shall be exposed to end users. Map all caught exceptions to clear, actionable, user-facing error dialogs or notification toasts.

---

## 1. Executive Summary & Core Vision

### 1.1 Product Vision

> “One workspace for every document task — create it, convert it, understand it, and get more done.”

The platform converges core utility suites into a unified, zero-friction, privacy-respecting ecosystem running on modern web standards. By executing file manipulations client-side and abstracting AI backends across cost-effective model providers, the system delivers high-speed utility with an operating budget starting at ₹0.

### 1.2 The Four Core Experiences

* **PDF Tools:** Fast, zero-upload file operations performed on-device using WebAssembly and canvas-level rendering.
* **AI Workspace:** Contextual comprehension, document summaries, translation, metadata extraction, and contract/resume auditing using structured API adapters.
* **Business Tools:** Deterministic generators for invoices, estimates, quotations, and receipts with client-side tax computation and formatting.
* **Creative Lab:** Clean, lightweight utilities for digital signatures, typography testing, color palette validation, and visual asset generation.

### 1.3 Target Audiences

* **Students & Academics:** Batch PDF operations, academic paper summarization, lecture note translation, citations.
* **Freelancers & Solopreneurs:** Branded quotation and invoice creation, digital signing, proposal audits.
* **Small & Medium Businesses:** GST-compliant invoicing, receipt generation, operational record-keeping.
* **General Everyday Users:** Quick PDF splitting, merging, image-to-PDF conversion, QR code generation.

### 1.4 Non-Goals for Initial Release (v1.0)

* No gaming modules or gamified distractions within the Creative Lab.
* No marketing promises of "unlimited free AI processing."
* No proprietary vendor lock-in to a single closed-source LLM provider.
* No native mobile applications (iOS/Android wrappers or Swift/Kotlin builds).
* No multi-user real-time document collaboration canvases (e.g., Google Docs-style cursors).
* No automated legal guarantees or certified tax filings on generated artifacts.

---

## 2. Recommended Folder Structure (Next.js App Router)

```text
project-root/
├── .env.example
├── .env.local
├── package.json
├── tsconfig.json
├── tailwind.config.ts
├── src/
│   ├── app/
│   │   ├── layout.tsx
│   │   ├── page.tsx
│   │   ├── pricing/page.tsx
│   │   ├── about/page.tsx
│   │   ├── contact/page.tsx
│   │   ├── privacy/page.tsx
│   │   ├── terms/page.tsx
│   │   ├── pdf-tools/
│   │   │   ├── merge-pdf/page.tsx
│   │   │   ├── split-pdf/page.tsx
│   │   │   ├── rotate-pdf/page.tsx
│   │   │   ├── compress-pdf/page.tsx
│   │   │   ├── remove-pages/page.tsx
│   │   │   ├── organize-pdf/page.tsx
│   │   │   ├── pdf-to-jpg/page.tsx
│   │   │   ├── pdf-to-png/page.tsx
│   │   │   ├── jpg-to-pdf/page.tsx
│   │   │   └── png-to-pdf/page.tsx
│   │   ├── ai/
│   │   │   ├── chat-with-pdf/page.tsx
│   │   │   ├── pdf-summary/page.tsx
│   │   │   ├── document-extractor/page.tsx
│   │   │   ├── document-translator/page.tsx
│   │   │   ├── resume-analyzer/page.tsx
│   │   │   └── contract-analyzer/page.tsx
│   │   ├── business/
│   │   │   ├── invoice-generator/page.tsx
│   │   │   ├── gst-invoice/page.tsx
│   │   │   ├── quotation-generator/page.tsx
│   │   │   ├── receipt-generator/page.tsx
│   │   │   └── estimate-generator/page.tsx
│   │   ├── creative-lab/
│   │   │   ├── meme-generator/page.tsx
│   │   │   ├── font-playground/page.tsx
│   │   │   ├── color-playground/page.tsx
│   │   │   ├── signature-creator/page.tsx
│   │   │   ├── qr-generator/page.tsx
│   │   │   ├── text-styler/page.tsx
│   │   │   └── daily-challenge/page.tsx
│   │   ├── account/
│   │   │   ├── profile/page.tsx
│   │   │   ├── history/page.tsx
│   │   │   ├── saved-documents/page.tsx
│   │   │   ├── usage/page.tsx
│   │   │   └── billing/page.tsx
│   │   └── api/
│   │       ├── ai/
│   │       │   ├── route.ts
│   │       │   ├── chat/route.ts
│   │       │   ├── summarize/route.ts
│   │       │   └── extract/route.ts
│   │       └── billing/
│   │           └── verify/route.ts
│   ├── components/
│   │   ├── ui/
│   │   │   ├── button.tsx
│   │   │   ├── card.tsx
│   │   │   ├── dialog.tsx
│   │   │   ├── command-palette.tsx
│   │   │   ├── toast.tsx
│   │   │   └── input.tsx
│   │   ├── tools/
│   │   │   ├── FileDropzone.tsx
│   │   │   ├── PrivacyBadge.tsx
│   │   │   ├── ProcessingStatus.tsx
│   │   │   ├── ToolPageLayout.tsx
│   │   │   └── ConsentBanner.tsx
│   │   └── shared/
│   │       ├── Header.tsx
│   │       ├── Footer.tsx
│   │       └── Navigation.tsx
│   └── lib/
│       ├── pdf/
│       │   ├── engine.ts
│       │   ├── render.ts
│       │   └── worker-setup.ts
│       ├── business/
│       │   ├── calc.ts
│       │   └── calc.test.ts
│       ├── ai/
│       │   ├── types.ts
│       │   ├── adapter.ts
│       │   ├── gemini.ts
│       │   ├── groq.ts
│       │   ├── openrouter.ts
│       │   └── ollama.ts
│       └── creative/
│           ├── canvas.ts
│           └── qr.ts
```

---

## 3. Information Architecture & Exact Sitemap

| Route Path | Category | Primary Execution Runtime | User Privacy Label |
| :--- | :--- | :--- | :--- |
| `/` | Landing | Client / Static | N/A |
| `/pricing` | Commercial | Client / Static | N/A |
| `/about` | Static Info | Client / Static | N/A |
| `/contact` | Form | Server Route Handler | N/A |
| `/privacy` | Legal | Client / Static | N/A |
| `/terms` | Legal | Client / Static | N/A |
| `/pdf-tools/merge-pdf` | PDF Tool | Browser (WebAssembly/JS) | Processed on your device |
| `/pdf-tools/split-pdf` | PDF Tool | Browser (WebAssembly/JS) | Processed on your device |
| `/pdf-tools/rotate-pdf` | PDF Tool | Browser (Canvas/JS) | Processed on your device |
| `/pdf-tools/compress-pdf` | PDF Tool | Browser (WebAssembly/JS) | Processed on your device |
| `/pdf-tools/remove-pages` | PDF Tool | Browser (WebAssembly/JS) | Processed on your device |
| `/pdf-tools/organize-pdf` | PDF Tool | Browser (WebAssembly/JS) | Processed on your device |
| `/pdf-tools/pdf-to-jpg` | PDF Tool | Browser (Canvas/ZIP) | Processed on your device |
| `/pdf-tools/pdf-to-png` | PDF Tool | Browser (Canvas/ZIP) | Processed on your device |
| `/pdf-tools/jpg-to-pdf` | PDF Tool | Browser (pdf-lib) | Processed on your device |
| `/pdf-tools/png-to-pdf` | PDF Tool | Browser (pdf-lib) | Processed on your device |
| `/ai/chat-with-pdf` | AI Workspace | Edge Route + Local Extractor | Sent to AI provider for processing |
| `/ai/pdf-summary` | AI Workspace | Edge Route + Local Extractor | Sent to AI provider for processing |
| `/ai/document-extractor` | AI Workspace | Edge Route + Local Extractor | Sent to AI provider for processing |
| `/ai/document-translator` | AI Workspace | Edge Route + Local Extractor | Sent to AI provider for processing |
| `/ai/resume-analyzer` | AI Workspace | Edge Route + Local Extractor | Sent to AI provider for processing |
| `/ai/contract-analyzer` | AI Workspace | Edge Route + Local Extractor | Sent to AI provider for processing |
| `/business/invoice-generator` | Business Tool | Browser (JS Engine + jsPDF) | Processed on your device |
| `/business/gst-invoice` | Business Tool | Browser (JS Engine + jsPDF) | Processed on your device |
| `/business/quotation-generator` | Business Tool | Browser (JS Engine + jsPDF) | Processed on your device |
| `/business/receipt-generator` | Business Tool | Browser (JS Engine + jsPDF) | Processed on your device |
| `/business/estimate-generator` | Business Tool | Browser (JS Engine + jsPDF) | Processed on your device |
| `/creative-lab/meme-generator` | Creative Lab | Browser (HTML5 Canvas) | Processed on your device |
| `/creative-lab/font-playground` | Creative Lab | Browser (CSS Engine) | Processed on your device |
| `/creative-lab/color-playground` | Creative Lab | Browser (Color Matrix/WCAG) | Processed on your device |
| `/creative-lab/signature-creator` | Creative Lab | Browser (Touch/Pointer API) | Processed on your device |
| `/creative-lab/qr-generator` | Creative Lab | Browser (Canvas/SVG Engine) | Processed on your device |
| `/creative-lab/text-styler` | Creative Lab | Browser (Unicode Mappings) | Processed on your device |
| `/creative-lab/daily-challenge` | Creative Lab | Browser (Local Storage) | Processed on your device |
| `/account/profile` | User Area | Authenticated Session | Saved to your account |
| `/account/history` | User Area | Authenticated Session | Saved to your account |
| `/account/saved-documents` | User Area | Authenticated Session | Saved to your account |
| `/account/usage` | User Area | Authenticated Session | Saved to your account |
| `/account/billing` | User Area | Authenticated Session | Saved to your account |

---

## 4. Functional Requirements + AI Implementation Specs

### 4.1 PDF Tools (Client-Side)

#### PDF Merger

* **Requirements:** Support multiple PDF file uploads via dropzone; visually reorder documents using drag handles or keyboard access (arrow keys); merge array buffers in selected order; export unified `.pdf` file.
* **AI Build Note:** Use `pdf-lib` via `PDFDocument.create()` and `mergedPdf.copyPages()`. Never invoke a server endpoint. Catch password-protected files with standard `try/catch` blocks reading PDF headers and inform the user that protected documents must be unlocked first.

#### PDF Splitter

* **Requirements:** Display page previews; allow selection of discrete individual pages or custom ranges (e.g., `1-3, 5, 8-10`); extract pages into an isolated document or split every page into a standalone ZIP archive.
* **AI Build Note:** Validate page bounds strictly against `pdfDoc.getPageCount()`. Reject negative indices or bounds exceeding total pages. Parse range strings using explicit regex `^(\d+(-\d+)?)(,\s*\d+(-\d+)?)*$`.

#### PDF Rotator

* **Requirements:** Render interactive document thumbnails; provide rotation increments (+90°, +180°, +270°); support selective per-page rotation or bulk document transformation; export updated binary.
* **AI Build Note:** Use `PDF.js` canvas rendering for page thumbnail previews. Execute the underlying modification using `pdf-lib` via `page.setRotation(degrees(currentAngle + delta))`.

#### PDF Compressor

* **Requirements:** Accept standard PDF; downsample embedded raster images and strip duplicate metadata/unused object trees; display pre- and post-compression byte sizes with honest percentage reduction.
* **AI Build Note:** Client-side compression cannot utilize native Ghostscript. Implement object stream compression and metadata removal using `pdf-lib`. Visibly display: *"Client-side compression optimizes structure and uncompressed streams. Deep raster downsampling requires desktop tooling."*

#### Page Remover & Page Organizer

* **Requirements:** Visual grid display of all document pages; interactive delete button per tile; drag-and-drop or accessible button-based repositioning; dynamic total page recalculation; file re-export.
* **AI Build Note:** Render pages with `PDF.js` off-screen worker threads to prevent main-thread freezing. Maintain ordered array of page indices `number[]`. On export, copy pages in array order omitting removed indices.

#### PDF to JPG / PNG & Image to PDF

* **Requirements:** Convert PDF pages to high-resolution JPEG/PNG images at 150/300 DPI; download single pages directly or package multiple pages into a `.zip` archive. Convert user images (JPEG, PNG, WebP) into an aligned PDF with customizable page formats (A4, Letter), orientations, and margins.
* **AI Build Note:** Dynamic import `PDF.js` (`ssr: false`). For PDF to Image, draw viewport to standard `<canvas>` element, extract data via `canvas.toBlob()`, and assemble multi-page downloads using `jszip`. For Image to PDF, use `pdf-lib` with `embedJpg` / `embedPng` to ensure original image aspect ratio is preserved.

### 4.2 AI Workspace (Server-Side Adapter + Consent)

#### Chat with PDF

* **Requirements:** In-browser document text parsing; conversational query interface; grounded context answers; inline page citations `[Page X]` linking to the corresponding document viewport; OCR fallback notice for flattened scans.
* **AI Build Note:** Extract raw text per page locally using `PDF.js` text content stream (`page.getTextContent()`). Divide text into 1,000-character chunks with 150-character overlaps. Select top chunks via local BM25/cosine match or pass structured context directly to `/api/ai/chat` if document token count is below model context window limits.

#### PDF Summary

* **Requirements:** Generate three configurable summary outputs: Concise (executive bullet points), Detailed (in-depth overview), or Section-wise breakdown; one-click markdown/text clipboard copy.
* **AI Build Note:** For multi-page documents exceeding provider context windows, execute a map-reduce pipeline: generate intermediate chunk summaries, concatenate summaries, and request the final synthesis.

#### Document Extractor

* **Requirements:** Parse unstructured files to locate structured metadata: entities/names, transaction dates, unique invoice/ID numbers, monetary totals, tax IDs (GSTIN/VAT), due dates. Present findings in editable key-value tables; export to CSV and JSON formats.
* **AI Build Note:** Pass extracted text to `/api/ai/extract` using strict JSON schema enforcement mode (Zod schema validation on model response). Flag empty or unverified fields explicitly as `null` or `"uncertain"`.

#### Document Translator

* **Requirements:** Select source language and target language; output translation alongside original text; display layout fidelity warning for complex visual layouts; export translated plaintext/markdown.
* **AI Build Note:** Stream translation chunks using standard Server-Sent Events (SSE) via the `/api/ai` route. Inform the user: *"Translations preserve textual content; precise typography layout preservation is in development."*

#### Resume & Contract Analyzers

* **Requirements:** Resume Analyzer audits structural clarity, grammatical correctness, and skills alignment against an optional job description without inventing candidate history. Contract Analyzer extracts clauses, obligations, expiration dates, and renewal requirements accompanied by a non-negotiable legal disclaimer.
* **AI Build Note:** Add mandatory prompt instruction: `"You are an analytical auditor. Do not invent facts, certifications, or experience not present in the source text."` For contracts, enforce a prominent banner: *"Informational output only. Not legal advice."*

```typescript
// Architectural AI Adapter Interface Pattern
// Location: src/lib/ai/types.ts

export interface AIProviderConfig {
  apiKey: string;
  baseUrl?: string;
  model: string;
}

export interface CompletionRequest {
  systemPrompt: string;
  messages: Array<{ role: 'user' | 'assistant' | 'system'; content: string }>;
  temperature?: number;
  maxTokens?: number;
}

export interface CompletionResponse {
  text: string;
  usage: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
  };
  provider: 'gemini' | 'groq' | 'openrouter' | 'ollama';
  model: string;
}

export interface AIProviderAdapter {
  complete(request: CompletionRequest): Promise<CompletionResponse>;
}
```

### 4.3 Business Tools (Deterministic Logic)

#### Invoicing, GST, Quotation, Receipt, and Estimate Engines

* **Requirements:** Fillable interactive schemas for merchant and client identifiers; dynamic multi-row item entries (description, quantity, unit price, item-level discounts); automatic calculation of sub-totals, discounts, tax breakdowns, and net payables; native currency selection (INR default); client-side PDF document rendering.
* **AI Build Note:** All calculations MUST reside in pure, non-UI TypeScript functions located at `src/lib/business/calc.ts`. Floating-point calculations must strictly prevent decimal drift (e.g., use integer arithmetic or explicit rounding functions: `Math.round(val * 100) / 100`). **Never utilize an LLM for arithmetic.**

```typescript
// Calculation Validation Pattern
// Location: src/lib/business/calc.ts

export interface LineItem {
  id: string;
  description: string;
  quantity: number;
  unitPrice: number;
  discountPercentage?: number;
  taxRatePercentage?: number;
}

export interface FinancialBreakdown {
  subtotal: number;
  totalDiscount: number;
  taxableAmount: number;
  totalTax: number;
  cgst: number;
  sgst: number;
  igst: number;
  grandTotal: number;
}

export function calculateFinancials(
  items: LineItem[],
  isInterState: boolean = false
): FinancialBreakdown {
  let subtotal = 0;
  let totalDiscount = 0;
  let taxableAmount = 0;
  let totalTax = 0;

  for (const item of items) {
    const rawLine = Math.round(item.quantity * item.unitPrice * 100) / 100;
    const discountAmount = item.discountPercentage 
      ? Math.round(rawLine * (item.discountPercentage / 100) * 100) / 100 
      : 0;
    const lineTaxable = rawLine - discountAmount;
    const lineTax = item.taxRatePercentage 
      ? Math.round(lineTaxable * (item.taxRatePercentage / 100) * 100) / 100 
      : 0;

    subtotal += rawLine;
    totalDiscount += discountAmount;
    taxableAmount += lineTaxable;
    totalTax += lineTax;
  }

  const grandTotal = Math.round((taxableAmount + totalTax) * 100) / 100;

  return {
    subtotal: Math.round(subtotal * 100) / 100,
    totalDiscount: Math.round(totalDiscount * 100) / 100,
    taxableAmount: Math.round(taxableAmount * 100) / 100,
    totalTax: Math.round(totalTax * 100) / 100,
    cgst: isInterState ? 0 : Math.round((totalTax / 2) * 100) / 100,
    sgst: isInterState ? 0 : Math.round((totalTax / 2) * 100) / 100,
    igst: isInterState ? Math.round(totalTax * 100) / 100 : 0,
    grandTotal,
  };
}
```

### 4.4 Creative Lab (No Games)

* **Meme Generator:** Static HTML5 Canvas composition; custom background template uploads; draggable, customizable upper and lower typography layers (impact font, text outline); high-resolution PNG canvas export.
* **Font Playground:** Editable preview strings testing varied web fonts; dynamic controls for CSS properties (`font-size`, `font-weight`, `letter-spacing`, `line-height`); one-click CSS rule snippet clipboard copy.
* **Color Playground:** Visual Hex/RGB color selector; automated palette generation (monochromatic, analogous, complementary); integrated WCAG 2.1 contrast ratio checker outputting AA/AAA pass/fail validation.
* **Signature Creator:** Smooth-stroke canvas drawing surface supporting Pointer and Touch event listeners; variable stroke thickness; Undo, Clear, and Invert actions; transparent PNG binary download.
* **QR Generator:** High-density 2D barcode generation using `qrcode` library; supports plain text, URI, vCard, and Wi-Fi credential payloads; custom foreground/background hex color picks; SVG and PNG export.
* **Text Styler:** Local string transformation engine converting alphanumeric text to standard Unicode styling representations (e.g., Bold, Italic, Monospace, Script); instantaneous copy; note explaining third-party screen reader limitations.
* **Daily Creative Challenge:** One daily design prompt fetched from a deterministic local static array using day-of-year calculation; no aggressive gamification streaks or FOMO mechanics; zero copyrighted reference assets.

---

## 5. UI / UX Design System & Tokens

### 5.1 Design Tokens

```text
================================================================================
Token Identifier       Hex Value    Tailwind Arbitrary     CSS Variable
================================================================================
Main Background        #0B0D12      bg-[#0B0D12]           var(--bg-main)
Surface                #141821      bg-[#141821]           var(--bg-surface)
Elevated Surface       #1B2230      bg-[#1B2230]           var(--bg-elevated)
Electric Blue          #27D7E8      text-[#27D7E8]         var(--accent-cyan)
Purple Accent          #755CFF      text-[#755CFF]         var(--accent-purple)
Main Text              #F5F5F7      text-[#F5F5F7]         var(--text-main)
Muted Text             #9298A5      text-[#9298A5]         var(--text-muted)
Border Color           #293142      border-[#293142]       var(--border-subtle)
================================================================================
```

### 5.2 Layout Architecture & Universal Navigation

* **Universal Tool Search:** Global keyboard listener binding `Ctrl + K` or `Cmd + K` to trigger an accessible command dialog (`<CommandPalette />`). Index all sitemap routes, capabilities, and tool aliases for instantaneous keyboard routing.
* **Standard Tool Shell Layout:** Consistent 3-tier view hierarchy:
  1. *Tool Header:* Title, description, and prominent `<PrivacyBadge />` indicating the runtime domain.
  2. *Action Stage:* Dedicated dropzone, visual canvas, or interactive form.
  3. *Output Drawer:* Results preview, structured export actions (PDF, CSV, PNG, Copy), and operational resets.
* **Responsive Viewport Safety:** Zero horizontal scrollbars permitted at a minimum viewport width of `320px`. Tool sidebars must collapse gracefully into slide-over sheets or stacked vertical sections on touch devices.
* **Motion Settings:** Wrap animations with Tailwind `motion-safe:` selectors to respect `prefers-reduced-motion: reduce` OS flags.

---

## 6. Zero-Budget Tech Stack & Environment Variables

### 6.1 Production Tech Stack

* **Framework:** Next.js 14+ (App Router, Server Actions, Route Handlers)
* **Language:** TypeScript 5.x (Strict mode enabled, no implicit `any`)
* **Styling:** Tailwind CSS + Radix UI primitives
* **PDF Manipulation:** `pdf-lib` (client-side binary surgery), `PDF.js` (client-side rendering)
* **Document Generation:** `jsPDF` + HTML5 Canvas API
* **OCR Support:** `tesseract.js` (loaded lazily on demand)
* **AI Access Layer:** Official Google GenAI SDK (Gemini Free Tier), Groq SDK (Llama 3/Mixtral Free Tier), or OpenRouter API
* **Database & Auth (Phases 5-6):** Supabase (PostgreSQL free tier) + Prisma ORM
* **Hosting:** Vercel Hobby Tier + GitHub Actions CI

### 6.2 Environment Variable Configuration (`.env.example`)

```env
# Server-Side AI Provider Configuration (NEVER expose to client)
AI_PROVIDER=gemini # Options: gemini | groq | openrouter | ollama
GEMINI_API_KEY=your_gemini_api_key_here
GROQ_API_KEY=your_groq_api_key_here
OPENROUTER_API_KEY=your_openrouter_api_key_here
OLLAMA_BASE_URL=http://localhost:11434

# Application Configuration
NEXT_PUBLIC_APP_URL=http://localhost:3000

# Authentication & Persistence (Phase 5+)
DATABASE_URL="postgresql://postgres:password@localhost:5432/workspace?schema=public"
NEXTAUTH_SECRET=generate_a_secure_random_32_char_secret
NEXTAUTH_URL=http://localhost:3000
```

---

## 7. Monetization Strategy & Guardrails

### 7.1 Tier Matrix

| Tier Name | Pricing | Target Volume | Core Feature Allotment |
| :--- | :--- | :--- | :--- |
| **Free** | ₹0 | Unlimited local use | All local PDF tools, all business calculators, 5 AI actions/day |
| **Starter** | ₹49 / month | Individual casuals | All local tools, 100 AI credits/month, standard speed |
| **Pro** | ₹99 / mo (₹799 / yr) | Heavy users/Freelance | All local tools, 500 AI credits/month, large file thresholds |
| **Business** | ₹299 / month | Commercial teams | All local tools, 2,000 AI credits/month, priority support |

### 7.2 Monetization Guardrails

* Never market services using deceptive terms such as "Unlimited AI Generation."
* Display explicit credit costs directly on the submission CTA prior to firing network requests.
* Enforce credit deduction and rate-limit verification on the server side within the API route handler.
* Do not lock local PDF merging, splitting, rotating, or business tool generation behind paywalls.
* Ad displays (if enabled for free tiers) must never obstruct tool controls or download buttons.

---

## 8. Privacy, Security, SEO & Accessibility Standards

### 8.1 Privacy & Security Checklist

* **Zero File Uploads:** Ensure client-side tools run strictly within the browser memory lifecycle; document contents are wiped upon tab closure.
* **Secure Route Handlers:** Apply rate limiting (e.g., Upstash Redis or local memory token bucket) to `/api/ai/*` routes to block DDoS and budget depletion.
* **Payload Sanitization:** Sanitize input strings for business tools to avoid XSS vulnerabilities when compiling to raw HTML/PDF canvas.
* **Zero Log Persistence:** Do not record or log document text payloads inside production monitoring or log utilities (e.g., Datadog, Vercel Log Drains).

### 8.2 SEO & Accessibility

* **Dynamic Metadata:** Every tool route must declare distinct `<title>`, `<meta description>`, and OpenGraph schemas targeting search intent (e.g., *"Free Client-Side PDF Splitter — Fast & Secure"*).
* **Full Keyboard Operability:** All file operations, canvas actions, and reordering elements must be accessible via keyboard (`Tab`, `Enter`, `Space`, arrow keys).
* **WCAG Compliant Contrast:** Maintain a minimum contrast ratio of 4.5:1 for standard body text against background `#0B0D12` and surface `#141821`.

---

## 9. Phased Execution Roadmap & Copy-Paste Build Prompts

### Phase 0: Product Foundation

* **Objective:** Scaffold Next.js App Router, establish design tokens, build global components.
* **Deliverables:** Navigation, footer, layout shell, Command Palette (`Ctrl+K`), `PrivacyBadge`, `FileDropzone`.

```markdown
Copy-Paste Instruction for AI Builder:
"Execute Phase 0: Initialize a Next.js 14 App Router project with TypeScript and Tailwind CSS. Setup the design tokens in tailwind.config.ts corresponding to Section 5.1 of the PRD. Build src/components/tools/PrivacyBadge.tsx, src/components/tools/FileDropzone.tsx, and src/components/ui/command-palette.tsx. Implement the layout shell with header navigation and Ctrl+K search indexing all planned routes from Section 3. Ensure zero type-check errors via tsc --noEmit."
```

### Phase 1: Core PDF MVP

* **Objective:** Deliver all 10 client-side PDF and image manipulation utilities.
* **Deliverables:** `/pdf-tools/*` routes functional strictly within the browser runtime using `pdf-lib` and `PDF.js`.

```markdown
Copy-Paste Instruction for AI Builder:
"Execute Phase 1: Build all client-side PDF tools in src/app/pdf-tools/ (merge, split, rotate, compress, remove-pages, organize, pdf-to-jpg, pdf-to-png, jpg-to-pdf, png-to-pdf) using pdf-lib and PDF.js. All processing must happen in-browser with zero file uploads. Implement dynamic imports (ssr: false) for browser-only canvas rendering. Wire every tool to display the 'Processed on your device' PrivacyBadge. Run build verification upon completion."
```

### Phase 2: Business Tools Engine

* **Objective:** Deliver deterministic calculation engines and exportable document layouts.
* **Deliverables:** `/business/*` routes, `src/lib/business/calc.ts`, unit test suite.

```markdown
Copy-Paste Instruction for AI Builder:
"Execute Phase 2: Create src/lib/business/calc.ts with deterministic financial calculation functions (subtotal, discounts, GST/CGST/SGST/IGST, grand totals) rounded to 2 decimals. Add calc.test.ts verifying edge cases. Implement the 5 business tool routes in src/app/business/* (invoice, gst-invoice, quotation, receipt, estimate) with live preview and client-side PDF generation via jsPDF. Ensure all tools display the 'Processed on your device' badge."
```

### Phase 3: AI MVP & Provider Integration

* **Objective:** Implement modular AI backend adapters, consent checks, and initial AI document tools.
* **Deliverables:** `AIProviderAdapter` pattern, `/api/ai/*` routes, `/ai/pdf-summary`, `/ai/chat-with-pdf`, `/ai/document-extractor`.

```markdown
Copy-Paste Instruction for AI Builder:
"Execute Phase 3: Create the provider-independent AI adapter in src/lib/ai/ adhering to the interface in Section 4.2 (Gemini, Groq, OpenRouter). Build Next.js Route Handlers in src/app/api/ai/ ensuring no client-side secret leakage. Implement src/components/tools/ConsentBanner.tsx. Create the summary, chat-with-pdf, and document-extractor pages with local PDF.js text extraction. Label all tools with 'Sent to AI provider for processing'."
```

### Phase 4: Creative Lab

* **Objective:** Build client-side creative micro-utilities without games.
* **Deliverables:** `/creative-lab/*` routes (Meme, Font, Color, Signature, QR, Text Styler, Daily Challenge).

```markdown
Copy-Paste Instruction for AI Builder:
"Execute Phase 4: Implement all 7 tools in src/app/creative-lab/ (meme-generator, font-playground, color-playground with WCAG check, signature-creator with smooth canvas, qr-generator, text-styler, and daily-challenge). Ensure no games are created. All operations must run locally on the client and display the 'Processed on your device' badge."
```

### Phase 5: User Accounts & Monetization Framework

* **Objective:** Add persistent auth, document history tracking, and tier enforcement.
* **Deliverables:** Database schema, authentication layer, usage tracking ledger, Stripe/Razorpay webhook stub.

```markdown
Copy-Paste Instruction for AI Builder:
"Execute Phase 5: Implement Supabase/Prisma schemas for User, UsageRecord, and SavedDocument. Set up authentication and protected account views in src/app/account/* (profile, history, saved-documents, usage, billing). Add server-side credit verification checks inside /api/ai/* route handlers to enforce tier limits defined in Section 7. Label account features with 'Saved to your account'."
```

### Phase 6: Scale, Optimization & Specialized Tools

* **Objective:** Finish specialized document analyzers, translation streaming, and Web Worker offloading.
* **Deliverables:** Resume Analyzer, Contract Analyzer, Document Translator, Web Worker optimizations for large PDFs.

```markdown
Copy-Paste Instruction for AI Builder:
"Execute Phase 6: Implement /ai/resume-analyzer, /ai/contract-analyzer (with non-negotiable legal disclaimer), and /ai/document-translator with streaming responses. Offload heavy PDF.js thumbnail generation and image extraction to Web Workers. Complete end-to-end accessibility, keyboard navigation, and SEO audits across all sitemap endpoints."
```

---

## 10. MVP Acceptance Criteria, Risks & Open Decisions

### 10.1 MVP Acceptance Criteria

1. **Zero-Upload Privacy:** Network inspector must verify zero `multipart/form-data` or binary PDF payload transmissions when using any tool under `/pdf-tools/*` or `/business/*`.
2. **Deterministic Accuracy:** Financial calculations in `src/lib/business/calc.ts` must pass 100% of automated unit test suites without rounding errors.
3. **Strict Consent Enforcement:** No document content or extracted strings may be transmitted to `/api/ai/*` without explicit confirmation via `<ConsentBanner />`.
4. **Graceful Error Degradation:** Corrupt, encrypted, or oversized documents must surface clear actionable alerts rather than blank screens or console exceptions.
5. **Strict Responsive Design:** All layouts must render cleanly without horizontal scrolling at `320px` viewport width.
6. **Type Safety:** The project must build cleanly (`npm run build`) with zero TypeScript errors or linter warnings.

### 10.2 Risk Mitigation Matrix

| Risk Factor | Severity | Probability | Automated / Architectural Mitigation Strategy |
| :--- | :--- | :--- | :--- |
| Browser Memory Crashes on Giant PDFs | High | Medium | Enforce client-side file size guardrails (max 50MB); offload thumbnail rendering to background Web Workers. |
| AI API Provider Rate-Limit Depletion | High | High | Implement fallback support across adapters (Gemini -> Groq -> OpenRouter); cache common responses. |
| Floating-Point Rounding Errors | Medium | High | Isolate all math inside `calc.ts` using scaled integer calculations; disallow direct inline arithmetic in UI. |
| Accidental AI Secret Leakage | Critical | Low | Ban `NEXT_PUBLIC_` prefixes on all API keys via strict ESLint rules; verify secrets remain server-bound. |
| OCR Performance Freezes Main Thread | High | Medium | Execute `tesseract.js` inside isolated Web Workers; present non-blocking background progress spinners. |

### 10.3 Open Decisions

* **Local In-Browser Embeddings:** Evaluation of `@xenova/transformers` for client-side semantic search vs. BM25 text chunk matching to be completed post-Phase 3.
* **Payment Gateway Selection:** Choose between Razorpay and Stripe for regional INR checkout optimization prior to deploying Phase 5.
* **Document Storage Backing:** Choice of client-side IndexedDB vs. Supabase Storage for authenticated user exports in Phase 5.

### 10.4 Final Product Principles

* **User Privacy is Non-Negotiable:** If an operation can run in the browser, it must stay in the browser.
* **Absolute Transparency:** Always inform the user where their data is processed before they click submit.
* **Deterministic Utility First:** Tools must work reliably every time without unexpected behavior.
* **Speed Over Excess:** Lightweight, purpose-built interfaces outperform bloated enterprise dashboards.