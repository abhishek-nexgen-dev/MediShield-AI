import { useEffect, useState, type ReactNode } from 'react';

import { secondaryButton } from '@/features/home/styles';

import { usePlatform } from './PlatformLayout';
import { applicantStatuses, applicationStatuses, hospitalStatuses, platformPageSize, type ApplicantStatus, type ApplicationStatus, type HospitalStatus, type PlatformPage } from './platformApi';

export const panel = 'rounded-2xl border border-border bg-surface';
export const control = 'min-h-11 w-full rounded-lg border border-control bg-surface px-3 py-2 text-sm text-ink';
export const dateFormatter = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' });

export function DisplayDate({ value }: { value: string | null }) {
  if (!value) return <span>—</span>;
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return <span>—</span>;
  return <time dateTime={value}>{dateFormatter.format(date)} UTC</time>;
}

const labels = { ...applicationStatuses, ...hospitalStatuses, ...applicantStatuses };
type Status = ApplicationStatus | HospitalStatus | ApplicantStatus;
const positive = 'bg-accent text-on-accent';
const pending = 'bg-[light-dark(#fff4da,#3e3017)] text-[color:light-dark(#834609,#fcd896)]';
const closed = 'bg-[light-dark(#fcebee,#442529)] text-[color:light-dark(#9f2441,#ffb5c6)]';
const statusStyles: Partial<Record<Status, string>> = {
  ACTIVE: positive, APPROVED: positive, PROVISIONED: positive,
  SUBMITTED: pending, UNDER_REVIEW: pending, NEEDS_CHANGES: pending, SETUP_PENDING: pending, RESTRICTED: pending, PENDING: pending,
  REJECTED: closed, WITHDRAWN: closed, SUSPENDED: closed, BANNED: closed, CLOSED: closed,
};

export function StatusLabel({ status }: { status: Status }) {
  return <span className={`inline-block whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ${statusStyles[status] ?? 'bg-subtle text-secondary'}`}>{labels[status] ?? status}</span>;
}

export function PageHeading({ title, description, children }: { title: string; description?: string; children?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h1 className="break-words text-3xl font-semibold leading-tight tracking-[-.04em] sm:text-4xl">{title}</h1>
        {description ? <p className="mt-2 text-sm leading-6 text-secondary sm:text-base">{description}</p> : null}
      </div>
      {children}
    </header>
  );
}

export function DetailsSection({ title, fields }: { title: string; fields: [string, ReactNode][] }) {
  return (
    <section className={`${panel} min-w-0 overflow-hidden`}>
      <h2 className="border-b border-border px-4 py-3.5 text-base font-semibold sm:px-5">{title}</h2>
      <dl className="grid gap-x-5 gap-y-4 p-4 sm:grid-cols-2 sm:p-5">
        {fields.map(([label, value]) => (
          <div key={label} className="min-w-0">
            <dt className="text-xs font-semibold text-secondary sm:text-sm">{label}</dt>
            <dd className="mt-1 break-words text-sm">{value || '—'}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

export function PageNavigation({ label, page, offset, onChange }: { label: string; page: PlatformPage<unknown> | null; offset: number; onChange: (offset: number) => void }) {
  if (!page && offset === 0) return null;
  const hasNext = page && (page.total === undefined ? page.items.length === page.limit : offset + page.limit < page.total);

  return (
    <nav aria-label={label} className="flex flex-wrap items-center justify-between gap-3 border-t border-border p-4 sm:px-5">
      <p className="text-sm text-secondary" aria-live="polite">
        {page?.items.length ? `${offset + 1}–${offset + page.items.length}${page.total === undefined ? '' : ` of ${page.total}`}` : `Page ${Math.floor(offset / platformPageSize) + 1}`}
      </p>
      <div className="flex gap-2">
        <button type="button" className={`${secondaryButton} disabled:opacity-50`} disabled={offset === 0} onClick={() => onChange(Math.max(0, offset - platformPageSize))}>Previous</button>
        <button type="button" className={`${secondaryButton} disabled:opacity-50`} disabled={!hasNext} onClick={() => onChange(offset + platformPageSize)}>Next</button>
      </div>
    </nav>
  );
}

type LoadResult<T> = { kind: 'ready'; data: T } | { kind: 'error'; error: unknown };

export function usePlatformResource<T>(load: (signal: AbortSignal) => Promise<T>) {
  const { handleAccessError } = usePlatform();
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{ load: typeof load; attempt: number; result: LoadResult<T> }>();

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal).then((data) => {
      if (!controller.signal.aborted) setResult({ load, attempt, result: { kind: 'ready', data } });
    }).catch((error: unknown) => {
      if (!controller.signal.aborted && !handleAccessError(error)) setResult({ load, attempt, result: { kind: 'error', error } });
    });
    return () => controller.abort();
  }, [attempt, handleAccessError, load]);

  const active = result?.load === load && result?.attempt === attempt ? result.result : { kind: 'loading' as const };
  return { active, reload: () => setAttempt((previous) => previous + 1) };
}
