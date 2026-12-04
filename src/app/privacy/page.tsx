import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";

export const metadata = {
  title: "Privacy Policy · Vellumic",
  description: "How Vellumic collects, uses and protects your information.",
};

const UPDATED = "December 4, 2026";

/**
 * Contact address shown in the policy.
 * TODO (owner): replace with the email you want people to use for privacy requests.
 */
const CONTACT_EMAIL = "privacy@your-domain.com";

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section id={id} className="scroll-mt-24">
      <h2 className="mb-3 text-xl font-extrabold tracking-tight">{title}</h2>
      <div className="space-y-3 text-[15px] leading-relaxed text-ink/85">{children}</div>
    </section>
  );
}

const TOC = [
  ["overview", "Overview"],
  ["collect", "Information we collect"],
  ["use", "How we use your information"],
  ["ai", "AI features"],
  ["providers", "Service providers"],
  ["cookies", "Cookies and local storage"],
  ["security", "How we protect your data"],
  ["retention", "Data retention"],
  ["rights", "Your choices and rights"],
  ["children", "Children"],
  ["changes", "Changes to this policy"],
  ["contact", "Contact us"],
];

export default function PrivacyPage() {
  return (
    <div className="min-h-dvh bg-canvas px-4 py-10 md:py-16">
      <article className="mx-auto max-w-3xl rounded-3xl border border-line bg-surface p-6 shadow-[0_20px_50px_-25px_rgb(0_0_0/0.3)] md:p-12">
        <header className="mb-10 flex items-center gap-4">
          <Image src="/vellumic-mark.svg" unoptimized alt="Vellumic" width={52} height={52} className="rounded-[28%] ring-1 ring-black/10" />
          <div>
            <h1 className="text-3xl font-extrabold tracking-tight md:text-4xl">Privacy Policy</h1>
            <p className="mt-1 text-sm text-muted">Last updated: {UPDATED}</p>
          </div>
        </header>

        <nav aria-label="Contents" className="mb-10 rounded-2xl bg-panel p-5">
          <p className="mb-2 text-xs font-bold uppercase tracking-wider text-muted">Contents</p>
          <ol className="grid gap-1 text-sm sm:grid-cols-2">
            {TOC.map(([id, label], i) => (
              <li key={id}>
                <a href={`#${id}`} className="hover:underline">
                  {i + 1}. {label}
                </a>
              </li>
            ))}
          </ol>
        </nav>

        <div className="space-y-10">
          <Section id="overview" title="1. Overview">
            <p>
              Vellumic (&ldquo;Vellumic&rdquo;, &ldquo;we&rdquo;, &ldquo;us&rdquo;) is a personal calendar, daily journal
              and archive. This policy explains what information we collect when you use Vellumic, how we use it, and the
              choices you have. Your entries are private: they are only visible to you when you are signed in.
            </p>
            <p>
              <strong>We do not sell your personal information, show ads, or use your journal to train AI models.</strong>
            </p>
          </Section>

          <Section id="collect" title="2. Information we collect">
            <p>
              <strong>Account information.</strong> Your name, email address and a password when you create an account.
              Passwords are handled by our authentication provider and are never stored by us in readable form.
            </p>
            <p>
              <strong>Content you create.</strong> Calendar events and tasks (titles, dates, times, descriptions, tags,
              categories), daily log entries, journal entries and moods, and archive items such as moments, projects and
              findings.
            </p>
            <p>
              <strong>Technical information.</strong> Basic information needed to run the service, such as your IP
              address, browser type and timestamps in server logs, and the session cookie that keeps you signed in.
            </p>
            <p>We do not use third-party analytics or advertising trackers.</p>
          </Section>

          <Section id="use" title="3. How we use your information">
            <ul className="list-disc space-y-1.5 pl-5">
              <li>To provide Vellumic: store your entries and show them back to you on your devices.</li>
              <li>To sign you in, keep your account secure and prevent abuse (for example, rate limits on AI requests).</li>
              <li>To provide optional AI features when you ask for them (see below).</li>
              <li>To send account emails you request, such as confirming your email address.</li>
              <li>To fix problems and keep the service running reliably.</li>
            </ul>
          </Section>

          <Section id="ai" title="4. AI features">
            <p>
              Vellumic offers optional AI search (&ldquo;Ask your archive&rdquo;) and smart summaries, powered by Google
              Gemini. These only run when you use them. When you do, the relevant records from your account (for example
              titles, dates, journal text and moods for the period you asked about) and your question are sent to Google to
              generate the answer.
            </p>
            <p>
              We send this data through Google&apos;s API only to produce your result, and we do not use it to train models.
              Google&apos;s handling of API data is described in its own terms and privacy policy. AI answers can be wrong;
              always check them against your records.
            </p>
          </Section>

          <Section id="providers" title="5. Service providers">
            <p>We use a small number of trusted providers to run Vellumic:</p>
            <ul className="list-disc space-y-1.5 pl-5">
              <li>
                <strong>Supabase</strong>: database and authentication. Your account and entries are stored in Supabase.
              </li>
              <li>
                <strong>Vercel</strong>: hosting and delivery of the website.
              </li>
              <li>
                <strong>Google (Gemini API)</strong>: AI search and summaries, only when you use them.
              </li>
            </ul>
            <p>
              These providers process data on our behalf and may store it in data centers outside your country. We share
              only what each one needs to do its job.
            </p>
          </Section>

          <Section id="cookies" title="6. Cookies and local storage">
            <p>
              We use essential cookies to keep you signed in. Your browser&apos;s local storage remembers preferences such as
              light or dark mode. We do not use advertising or tracking cookies, so there is nothing to opt out of.
            </p>
          </Section>

          <Section id="security" title="7. How we protect your data">
            <p>
              Data is sent over encrypted connections (HTTPS). Our database uses row-level security, which means each
              account can only read and change its own entries. Secret keys are kept on the server and never sent to your
              browser. No system is perfectly secure, but we work to protect your information and will act quickly if we
              learn of a problem.
            </p>
          </Section>

          <Section id="retention" title="8. Data retention">
            <p>
              We keep your content for as long as your account exists. When you delete entries, or use &ldquo;Delete all my
              data&rdquo; in Settings, they are removed from our database. Backups kept by our providers are overwritten on
              their normal schedule.
            </p>
          </Section>

          <Section id="rights" title="9. Your choices and rights">
            <ul className="list-disc space-y-1.5 pl-5">
              <li>
                <strong>Access and export:</strong> download all your entries as a JSON file from Settings.
              </li>
              <li>
                <strong>Correct:</strong> edit your name and any entry at any time.
              </li>
              <li>
                <strong>Delete:</strong> delete single entries, or everything at once from Settings. To delete your account
                itself, contact us.
              </li>
              <li>
                <strong>AI:</strong> AI features never run unless you use them.
              </li>
            </ul>
            <p>
              Depending on where you live (for example under the GDPR or Indonesia&apos;s Personal Data Protection Law), you
              may have additional rights, such as objecting to processing or lodging a complaint with a data protection
              authority. Contact us to exercise them.
            </p>
          </Section>

          <Section id="children" title="10. Children">
            <p>
              Vellumic is not intended for children under 13, and we do not knowingly collect their information. If you
              believe a child has created an account, please contact us and we will delete it.
            </p>
          </Section>

          <Section id="changes" title="11. Changes to this policy">
            <p>
              We may update this policy as Vellumic grows. We will change the &ldquo;Last updated&rdquo; date above and, for
              important changes, let you know in the app.
            </p>
          </Section>

          <Section id="contact" title="12. Contact us">
            <p>
              Questions or requests about your privacy? Email us at{" "}
              <a href={`mailto:${CONTACT_EMAIL}`} className="font-semibold underline underline-offset-2">
                {CONTACT_EMAIL}
              </a>
              .
            </p>
          </Section>
        </div>

        <footer className="mt-12 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-6 text-sm">
          <span className="text-muted">© 2026 Vellumic</span>
          <Link href="/" className="font-semibold hover:underline">
            Back to Vellumic →
          </Link>
        </footer>
      </article>
    </div>
  );
}
