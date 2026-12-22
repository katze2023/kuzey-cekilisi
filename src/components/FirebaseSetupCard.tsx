import { AlertTriangle, Check, Copy, FileCode2, ShieldAlert } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FrostCard } from './FrostCard';
import { REQUIRED_FIREBASE_ENV_KEYS } from '../lib/firebase';

interface FirebaseSetupCardProps {
  missingKeys: readonly string[];
}

const ENV_TEMPLATE = `VITE_FIREBASE_API_KEY="AIzaSy..."
VITE_FIREBASE_AUTH_DOMAIN="proje-adiniz.firebaseapp.com"
VITE_FIREBASE_PROJECT_ID="proje-adiniz"
VITE_FIREBASE_STORAGE_BUCKET="proje-adiniz.firebasestorage.app"
VITE_FIREBASE_MESSAGING_SENDER_ID="1234567890"
VITE_FIREBASE_APP_ID="1:1234567890:web:abcdef123456"`;

export function FirebaseSetupCard({ missingKeys }: FirebaseSetupCardProps) {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(ENV_TEMPLATE);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <div className="w-full max-w-2xl mx-auto pt-24 pb-16 px-4" data-testid="firebase-setup-card">
      <FrostCard className="p-6 sm:p-10 space-y-6">
        <div className="flex items-start gap-4 pb-5 border-b border-[var(--panel-divider,rgba(203,213,225,0.75))]">
          <div className="w-12 h-12 rounded-2xl bg-[var(--panel-accent-soft,#E0F2FE)] border border-[var(--panel-accent-border,#7DD3FC)] flex items-center justify-center text-[var(--panel-accent,#0284C7)] shrink-0">
            <FileCode2 className="w-6 h-6" aria-hidden="true" />
          </div>
          <div className="space-y-1">
            <span className="text-xs font-semibold uppercase tracking-wider text-[var(--panel-accent,#0284C7)]">
              {t('errors.FIREBASE_SETUP_BADGE')}
            </span>
            <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[var(--panel-ink,#0F172A)]">
              {t('errors.FIREBASE_SETUP_TITLE')}
            </h1>
            <p className="text-sm text-[var(--panel-ink-muted,#475569)] leading-relaxed">
              {t('errors.FIREBASE_SETUP_DESC')}
            </p>
          </div>
        </div>

        {missingKeys.length > 0 && (
          <div className="rounded-2xl bg-amber-50/90 border border-amber-300/80 p-4 space-y-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-amber-900">
              <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" aria-hidden="true" />
              <span>{t('errors.FIREBASE_MISSING_KEYS', { count: missingKeys.length })}</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {REQUIRED_FIREBASE_ENV_KEYS.map((key) => {
                const isMissing = missingKeys.includes(key);
                return (
                  <span
                    key={key}
                    className={`font-mono text-[11px] px-2 py-0.5 rounded-lg border ${
                      isMissing
                        ? 'bg-amber-100/80 border-amber-300 text-amber-950 font-semibold'
                        : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    }`}
                  >
                    {key}
                  </span>
                );
              })}
            </div>
          </div>
        )}

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[var(--panel-ink-secondary,#334155)]">
              {t('errors.FIREBASE_TEMPLATE_LABEL')}
            </span>
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-[var(--panel-ink,#0F172A)] bg-[var(--panel-surface-strong,#FFFFFF)] hover:bg-[var(--panel-accent-soft,#E0F2FE)] border border-[var(--panel-input-border,#CBD5E1)] transition-colors cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                  <span>{t('common.copied')}</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 text-[var(--panel-accent,#0284C7)]" aria-hidden="true" />
                  <span>{t('errors.FIREBASE_COPY_TEMPLATE')}</span>
                </>
              )}
            </button>
          </div>
          <pre className="rounded-2xl bg-[#0F172A] text-[#E2E8F0] p-4 font-mono text-xs overflow-x-auto leading-relaxed border border-slate-700">
            {ENV_TEMPLATE}
          </pre>
        </div>

        <div className="rounded-2xl bg-[var(--panel-surface-soft,#F0F9FF)] border border-[var(--panel-accent-border,#BAE6FD)] p-4 flex items-start gap-3 text-xs text-[var(--panel-ink-secondary,#334155)]">
          <ShieldAlert className="w-4 h-4 text-[var(--panel-accent,#0284C7)] shrink-0 mt-0.5" aria-hidden="true" />
          <span>{t('errors.FIREBASE_CONSOLE_HINT')}</span>
        </div>
      </FrostCard>
    </div>
  );
}
