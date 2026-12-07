import { useCallback, useState } from 'react';

import { PublicLink } from '@/components/layout/PublicLink';
import { secondaryButton } from '@/features/home/styles';

import { platformApi, usePlatform } from './PlatformLayout';
import { PlatformSignIn } from './PlatformLogin';
import { applicationStatuses, type ApplicationStatus } from './platformApi';
import { control, DisplayDate, PageHeading, PageNavigation, panel, StatusLabel, usePlatformResource } from './ui';

const columns = 'md:grid-cols-[minmax(0,1fr)_8.5rem_13rem] md:gap-5';

export function PlatformApplications() {
  const { session } = usePlatform();
  return session ? <ApplicationsList token={session.accessToken} /> : <PlatformSignIn />;
}

function ApplicationsList({ token }: { token: string }) {
  const [offset, setOffset] = useState(0);
  const [status, setStatus] = useState<ApplicationStatus | ''>('');
  const load = useCallback((signal: AbortSignal) => platformApi.list(token, offset, status || undefined, signal), [offset, status, token]);
  const { active, reload } = usePlatformResource(load);
  const page = active.kind === 'ready' ? active.data : null;

  return (
    <div className="grid gap-6">
      <PageHeading title="Hospital applications" description="Review onboarding requests and track their decisions." />
      <section className={`${panel} min-w-0 overflow-hidden`} aria-label="Applications list">
        <div className="flex flex-wrap items-end justify-between gap-3 border-b border-border p-4 sm:px-5">
          <div className="grid min-w-44 gap-1.5 text-sm font-semibold">
            <label htmlFor="application-status">Application status</label>
            <select id="application-status" className={control} value={status} onChange={(event) => { setStatus(event.target.value as ApplicationStatus | ''); setOffset(0); }}>
              <option value="">All statuses</option>
              {Object.entries(applicationStatuses).map(([value, name]) => <option key={value} value={value}>{name}</option>)}
            </select>
          </div>
          <button type="button" className={secondaryButton} onClick={reload}>Refresh</button>
        </div>
        {active.kind === 'loading' ? <p role="status" className="p-6 text-sm text-secondary">Loading applications…</p> : null}
        {active.kind === 'error' ? <p role="alert" className="p-6 text-sm text-secondary">Couldn’t load applications. Select Refresh to try again.</p> : null}
        {page?.items.length ? (
          <>
            <div aria-hidden="true" className={`hidden ${columns} border-b border-border bg-subtle px-5 py-3 text-xs font-semibold text-secondary md:grid`}>
              <span>Hospital and reference</span><span>Status</span><span>Submitted</span>
            </div>
            <ul className="divide-y divide-border">
              {page.items.map((item) => (
                <li key={item.id} className={`grid gap-2 ${columns} px-4 py-4 hover:bg-subtle sm:px-5 md:items-center`}>
                  <div className="min-w-0">
                    <PublicLink href={{ pathname: '/platform/hospital-applications/[applicationId]', params: { applicationId: item.id } }} className="break-words font-semibold text-ink underline decoration-border underline-offset-4 hover:text-primary">{item.display_name || item.legal_name}</PublicLink>
                    <p className="mt-1 text-sm text-secondary">{[item.city, item.state, item.country_code].filter(Boolean).join(', ')}</p>
                    <p className="mt-1 break-all text-xs text-muted">{item.id}</p>
                  </div>
                  <div><StatusLabel status={item.status} /></div>
                  <p className="text-sm text-secondary"><span className="sr-only">Submitted </span><DisplayDate value={item.submitted_at} /></p>
                </li>
              ))}
            </ul>
          </>
        ) : page ? <p className="p-6 text-sm text-secondary">{status ? 'No applications match this status.' : 'No applications on this page.'}</p> : null}
        <PageNavigation label="Application pages" page={page} offset={offset} onChange={setOffset} />
      </section>
    </div>
  );
}
