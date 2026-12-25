import { useState } from 'react';

interface InfoPagesViewProps {
  path: string;
  userEmail: string | null;
  onNotify: (msg: string) => void;
  onNavigate: (path: string) => void;
  onSubmitTicket?: (ticket: { email: string; subject: string; message: string }) => Promise<void> | void;
}

export function InfoPagesView({
  path,
  userEmail,
  onNotify,
  onSubmitTicket,
}: InfoPagesViewProps) {
  const [contactEmail, setContactEmail] = useState(userEmail ?? '');
  const [contactSubject, setContactSubject] = useState('');
  const [contactMsg, setContactMsg] = useState('');
  const [ticketSubmitting, setTicketSubmitting] = useState(false);

  if (path === '/contact') {
    return (
      <div className="mx-auto max-w-2xl px-4 py-12 sm:px-6 lg:px-8">
        <h1 className="font-display text-3xl font-bold text-[#ECE5F2]">Contact &amp; Support</h1>
        <p className="mt-2 text-sm text-[#9C92A6]">
          Send feedback or report an issue. Tickets appear inside the Admin Support Inbox.
        </p>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const cleanEmail = (contactEmail || userEmail || '').trim();
            const cleanSubject = contactSubject.trim() || 'General Inquiry';
            const cleanMsg = contactMsg.trim();
            if (!cleanEmail || !cleanEmail.includes('@') || !cleanMsg) {
              onNotify('Please enter a valid email and message.');
              return;
            }
            setTicketSubmitting(true);
            try {
              await onSubmitTicket?.({
                email: cleanEmail,
                subject: cleanSubject,
                message: cleanMsg,
              });
              onNotify('Support ticket saved and routed to the Support Inbox.');
              setContactSubject('');
              setContactMsg('');
            } catch (err) {
              onNotify(
                err instanceof Error ? err.message : 'Could not submit support ticket.'
              );
            } finally {
              setTicketSubmitting(false);
            }
          }}
          className="mt-6 space-y-4 rounded-xl border border-[#261F2E] bg-[#16121B] p-6"
        >
          <div>
            <label htmlFor="contact-email" className="block text-xs font-medium text-[#ECE5F2]">
              Email
            </label>
            <input
              id="contact-email"
              type="email"
              required
              value={contactEmail}
              onChange={(e) => setContactEmail(e.target.value)}
              placeholder="name@example.com"
              className="mt-1.5 h-10 w-full rounded-lg border border-[#261F2E] bg-[#0B0A0F] px-3 text-sm text-[#ECE5F2] focus:border-[#D4A5FF] focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="contact-subject" className="block text-xs font-medium text-[#ECE5F2]">
              Subject
            </label>
            <input
              id="contact-subject"
              type="text"
              required
              value={contactSubject}
              onChange={(e) => setContactSubject(e.target.value)}
              placeholder="Brief summary of your request"
              className="mt-1.5 h-10 w-full rounded-lg border border-[#261F2E] bg-[#0B0A0F] px-3 text-sm text-[#ECE5F2] focus:border-[#D4A5FF] focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="contact-msg" className="block text-xs font-medium text-[#ECE5F2]">
              Message
            </label>
            <textarea
              id="contact-msg"
              rows={4}
              value={contactMsg}
              onChange={(e) => setContactMsg(e.target.value)}
              placeholder="How can we help?"
              required
              className="mt-1.5 w-full rounded-lg border border-[#261F2E] bg-[#0B0A0F] p-3 text-sm text-[#ECE5F2] focus:border-[#D4A5FF] focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={ticketSubmitting}
            className="h-11 rounded-lg btn-mauve-primary px-6 text-sm font-semibold disabled:opacity-50"
          >
            {ticketSubmitting ? 'Submitting…' : 'Submit Support Ticket'}
          </button>
        </form>
      </div>
    );
  }

  const copyMap: Record<string, { title: string; body: string[] }> = {
    '/about': {
      title: 'About TheDocsy',
      body: [
        'TheDocsy, a product by EarthInfo System, unifies everyday PDF operations, private AI document assistance, accurate business invoicing, and lightweight creative utilities in one consistent interface.',
        'Every tool exposes a plain-language privacy label so you know immediately whether work executes in your browser, routes to an AI provider after opt-in, or saves inside your account.',
        'Built and operated by EarthInfo System.',
      ],
    },
    '/privacy': {
      title: 'Privacy Policy Summary',
      body: [
        'TheDocsy (operated by EarthInfo System) processes PDF tools, business calculators, and Creative Lab utilities privately on your device.',
        'AI Workspace tools require explicit consent via ConsentBanner before sending extracted text to an external model provider. No document text is stored in operational logs.',
      ],
    },
    '/terms': {
      title: 'Terms of Use Summary',
      body: [
        'TheDocsy is created and operated by EarthInfo System. Generated business documents and AI summaries are provided as productivity aids; financial filings, tax submissions, and legal decisions must be verified with qualified professionals.',
        'AI credits apply strictly to AI Workspace actions, roll over on plan upgrades/renewals, and are displayed clearly on every CTA prior to submission.',
      ],
    },
  };

  const doc = copyMap[path] ?? copyMap['/about'];

  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6 lg:px-8">
      <h1 className="font-display text-3xl font-bold text-[#ECE5F2]">{doc.title}</h1>
      <div className="mt-6 space-y-4 rounded-xl border border-[#261F2E] bg-[#16121B] p-6 text-sm leading-relaxed text-[#9C92A6]">
        {doc.body.map((para, i) => (
          <p key={i}>{para}</p>
        ))}
      </div>
    </div>
  );
}
