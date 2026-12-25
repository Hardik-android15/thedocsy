import { useEffect } from 'react';
import { CATEGORY_META, getToolByRoute, type ToolCategory } from '../data/tools';

export interface PageMeta {
  title: string;
  description: string;
  robots?: string;
}

const DEFAULT_META: PageMeta = {
  title: 'TheDocsy — AI Document & PDF Workspace',
  description:
    'One privacy-first workspace for PDF tools, AI document comprehension, GST business invoicing, and creative utilities. A product by EarthInfo System.',
};

const ACCOUNT_META: Record<string, PageMeta> = {
  '/account': {
    title: 'Account Profile — TheDocsy',
    description: 'Manage your TheDocsy account profile, data export, and plan badge.',
    robots: 'noindex, nofollow',
  },
  '/account/profile': {
    title: 'Account Profile — TheDocsy',
    description: 'Manage your TheDocsy account profile, data export, and plan badge.',
    robots: 'noindex, nofollow',
  },
  '/account/usage': {
    title: 'AI Usage & Credits — TheDocsy',
    description: 'Review remaining AI credits, reset dates, and per-tool credit costs.',
    robots: 'noindex, nofollow',
  },
  '/account/saved-documents': {
    title: 'Saved Documents — TheDocsy',
    description: 'View and manage opted-in saved invoices, quotations, and summaries.',
    robots: 'noindex, nofollow',
  },
  '/account/history': {
    title: 'Tool History — TheDocsy',
    description: 'Re-open recently used tools across your TheDocsy workspace.',
    robots: 'noindex, nofollow',
  },
  '/account/billing': {
    title: 'Billing & Plans — TheDocsy',
    description: 'Manage your TheDocsy plan allowance across Free, Starter, Pro, and Business.',
    robots: 'noindex, nofollow',
  },
  '/admin': {
    title: 'Admin Console — TheDocsy',
    description: 'Restricted administrative console for TheDocsy by EarthInfo System.',
    robots: 'noindex, nofollow',
  },
};

const STATIC_META: Record<string, PageMeta> = {
  '/': DEFAULT_META,
  '/pricing': {
    title: 'Pricing (INR) — TheDocsy',
    description:
      'Compare Free (₹0), Starter (₹49/mo), Pro (₹99/mo or ₹799/yr), and Business (₹299/mo) plans with rolling AI credit allowances.',
  },
  '/about': {
    title: 'About — TheDocsy by EarthInfo System',
    description:
      'Learn how TheDocsy (a product by EarthInfo System) combines browser-local PDF utilities, deterministic business math, and consented AI workflows.',
  },
  '/contact': {
    title: 'Contact — TheDocsy',
    description: 'Get in touch with EarthInfo System about TheDocsy Workspace.',
  },
  '/privacy': {
    title: 'Privacy Policy — TheDocsy',
    description:
      'Clear breakdown of browser-local processing, opt-in AI provider consent, and metadata-only account storage.',
  },
  '/terms': {
    title: 'Terms of Use — TheDocsy',
    description:
      'Usage terms for TheDocsy by EarthInfo System covering local tools, AI credit allowances, GST disclaimers, and contract review notices.',
  },
};

export function resolvePageMeta(pathname: string): PageMeta {
  const normalized =
    pathname.length > 1 && pathname.endsWith('/') ? pathname.slice(0, -1) : pathname || '/';

  if (STATIC_META[normalized]) return STATIC_META[normalized];
  if (ACCOUNT_META[normalized]) return ACCOUNT_META[normalized];
  if (normalized.startsWith('/account/') || normalized.startsWith('/admin/')) {
    return {
      title: normalized.startsWith('/admin/')
        ? 'Admin Console — TheDocsy'
        : 'Account Workspace — TheDocsy',
      description: normalized.startsWith('/admin/')
        ? 'Restricted administrative console for TheDocsy by EarthInfo System.'
        : 'Manage your TheDocsy profile, usage ledger, saved documents, and billing.',
      robots: 'noindex, nofollow',
    };
  }

  const categoryKey = normalized.slice(1) as ToolCategory;
  if (CATEGORY_META[categoryKey]) {
    const meta = CATEGORY_META[categoryKey];
    return {
      title: `${meta.title} — TheDocsy`,
      description: meta.description,
    };
  }

  const tool = getToolByRoute(normalized);
  if (tool) {
    return {
      title: `${tool.title} — ${tool.categoryLabel} | TheDocsy`,
      description: `${tool.description} (${tool.privacyLabel}.)`,
    };
  }

  return DEFAULT_META;
}

function setMetaTag(selector: string, attribute: 'name' | 'property', key: string, content: string) {
  let el = document.head.querySelector<HTMLMetaElement>(selector);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attribute, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

/**
 * Dynamically updates document.title, description, OpenGraph, and robots meta tags
 * across SPA navigation.
 */
export function usePageMeta(pathname: string): void {
  useEffect(() => {
    const meta = resolvePageMeta(pathname);
    document.title = meta.title;
    setMetaTag('meta[name="description"]', 'name', 'description', meta.description);
    setMetaTag('meta[property="og:title"]', 'property', 'og:title', meta.title);
    setMetaTag('meta[property="og:description"]', 'property', 'og:description', meta.description);
    setMetaTag('meta[name="robots"]', 'name', 'robots', meta.robots ?? 'index, follow');
  }, [pathname]);
}
