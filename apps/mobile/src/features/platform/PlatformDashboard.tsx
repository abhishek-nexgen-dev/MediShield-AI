import { useCallback } from 'react';

import { PublicLink } from '@/components/layout/PublicLink';
import { Icon } from '@/features/home/Icon';
import { primaryButton, secondaryButton } from '@/features/home/styles';

import { applicationsPath, hospitalsPath, platformApi, usePlatform } from './PlatformLayout';
import { PlatformSignIn } from './PlatformLogin';
import { hospitalStatuses, type HospitalStatus, type PlatformDashboardData } from './platformApi';
import { DisplayDate, PageHeading, panel, StatusLabel, usePlatformResource } from './ui';

const countFormat = new Intl.NumberFormat();

export function PlatformDashboard() {
  const { session } = usePlatform();
  return session ? <Dashboard token={session.accessToken} /> : <PlatformSignIn />;
}

function summaryMetrics(data?: PlatformDashboardData) {
  return [
    { label: 'Total hospitals', hint: 'Across all lifecycle states', icon: 'hospital', value: data && Object.values(data.hospitalsByStatus).reduce((sum, count) => sum + count, 0) },
    { label: 'Active hospitals', hint: 'Currently active on the platform', icon: 'check', value: data && (data.hospitalsByStatus.ACTIVE ?? 0) },
    { label: 'Open reviews', hint: 'Submitted or under review', icon: 'file', value: data && ((data.applicationsByStatus.SUBMITTED ?? 0) + (data.applicationsByStatus.UNDER_REVIEW ?? 0)) },
    { label: 'Restricted or suspended', hint: 'Hospitals with limited access', icon: 'lock', value: data && ((data.hospitalsByStatus.RESTRICTED ?? 0) + (data.hospitalsByStatus.SUSPENDED ?? 0)) },
  ] as const;
}

function Dashboard({ token }: { token: string }) {
  const loadOverview = useCallback((signal: AbortSignal) => platformApi.dashboard(token, signal), [token]);
  const loadApplications = useCallback((signal: AbortSignal) => platformApi.list(token, 0, undefined, signal), [token]);
  const overview = usePlatformResource(loadOverview);
  const applications = usePlatformResource(loadApplications);
  const data = overview.active.kind === 'ready' ? overview.active.data : undefined;
  const items = applications.active.kind === 'ready' ? applications.active.data.items.slice(0, 5) : [];

  return (
    <div className="grid gap-6">
      <PageHeading title="Platform dashboard" description="Monitor hospital onboarding and the status of hospitals across the platform.">
        <button type="button" className={secondaryButton} onClick={() => { overview.reload(); applications.reload(); }}>Refresh dashboard</button>
      </PageHeading>
      {overview.active.kind === 'loading' ? <p role="status" className="text-sm text-secondary">Loading dashboard totals…</p> : null}
      {overview.active.kind === 'error' ? <p role="alert" className={`${panel} px-4 py-3 text-sm text-secondary`}>Dashboard totals couldn’t be loaded. Refresh to try again.</p> : null}
      <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4" aria-label="Platform totals">
        {summaryMetrics(data).map(({ label, hint, icon, value }) => (
          <div key={label} className={`${panel} grid gap-3 p-4 sm:p-5`}>
            <div className="flex items-center gap-3">
              <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg bg-accent text-on-accent"><Icon name={icon} size={17} /></span>
              <dt className="text-sm font-semibold text-secondary">{label}</dt>
            </div>
            <dd className="text-3xl font-semibold leading-none tracking-tight tabular-nums">{value === undefined ? <span className="text-lg text-muted">{overview.active.kind === 'error' ? 'Unavailable' : '—'}</span> : countFormat.format(value)}</dd>
            <p className="text-xs text-muted">{hint}</p>
          </div>
        ))}
      </dl>
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <section className={`${panel} min-w-0 overflow-hidden`} aria-labelledby="recent-applications-heading">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border p-4 sm:px-5">
            <h2 id="recent-applications-heading" className="text-lg font-semibold">Recent applications</h2>
            <PublicLink href={applicationsPath} className={primaryButton}>View applications</PublicLink>
          </div>
          {applications.active.kind === 'loading' ? <p role="status" className="p-5 text-sm text-secondary">Loading recent applications…</p> : null}
          {applications.active.kind === 'error' ? <p role="alert" className="p-5 text-sm text-secondary">Recent applications couldn’t be loaded.</p> : null}
          {applications.active.kind === 'ready' && !items.length ? <p className="p-5 text-sm text-secondary">No applications have been submitted.</p> : null}
          {items.length ? (
            <ul className="divide-y divide-border">
              {items.map((item) => (
                <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-5">
                  <div className="min-w-0">
                    <PublicLink href={{ pathname: '/platform/hospital-applications/[applicationId]', params: { applicationId: item.id } }} className="break-words font-semibold text-ink underline decoration-border underline-offset-4 hover:text-primary">{item.display_name || item.legal_name}</PublicLink>
                    <p className="mt-1 text-xs text-secondary"><DisplayDate value={item.submitted_at} /></p>
                  </div>
                  <StatusLabel status={item.status} />
                </li>
              ))}
            </ul>
          ) : null}
        </section>
        <section className={`${panel} overflow-hidden`} aria-labelledby="hospital-status-heading">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border p-4 sm:px-5">
            <h2 id="hospital-status-heading" className="text-lg font-semibold">Hospital status</h2>
            <PublicLink href={hospitalsPath} className={secondaryButton}>View hospitals</PublicLink>
          </div>
          {data ? (
            <dl className="divide-y divide-border px-4 sm:px-5">
              {(Object.keys(hospitalStatuses) as HospitalStatus[]).map((status) => (
                <div key={status} className="flex items-center justify-between gap-4 py-3">
                  <dt><StatusLabel status={status} /></dt>
                  <dd className="text-sm font-semibold tabular-nums">{countFormat.format(data.hospitalsByStatus[status] ?? 0)}</dd>
                </div>
              ))}
            </dl>
          ) : <p className="p-5 text-sm text-secondary">{overview.active.kind === 'loading' ? 'Loading hospital status…' : 'Hospital status is unavailable.'}</p>}
        </section>
      </div>
    </div>
  );
}
