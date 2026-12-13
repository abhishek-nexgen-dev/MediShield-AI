import { useEffect, useState } from 'react';

import { apiOrigin } from '@/constants/api';

type Activity = { type: 'ADMITTED' | 'DISCHARGED'; occurredAt: string };
type Dashboard = {
  hospitalId: string;
  activeAdmissions: number;
  beds: { total: number; occupied: number; available: number; cleaning: number; unavailable: number };
  recentActivity: Activity[];
};
type HospitalProfile = { id: string; city?: string; state?: string; timezone: string };
type View = { data: Dashboard; profile: HospitalProfile } | { error: true } | null;

function activityDateFormat(timeZone: string) {
  const options = {
    year: 'numeric', month: 'short', day: 'numeric',
    hour: 'numeric', minute: '2-digit', timeZoneName: 'short',
  } as const;
  try {
    return new Intl.DateTimeFormat('en-IN', { ...options, timeZone });
  } catch {
    return new Intl.DateTimeFormat('en-IN', { ...options, timeZone: 'UTC' });
  }
}

async function request<T>(path: string, signal: AbortSignal): Promise<T> {
  const response = await fetch(`${apiOrigin}/api/v1/${path}`, {
    credentials: 'include',
    cache: 'no-store',
    signal,
  });
  if (!response.ok) throw new Error('Failed to load the hospital dashboard.');
  const result = await response.json();
  return result.data;
}

export function HospitalDashboard({ hospitalId }: { hospitalId: string }) {
  const [view, setView] = useState<View>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    Promise.all([
      request<Dashboard>('hospital-admin/dashboard', signal),
      request<HospitalProfile>(`hospital/${encodeURIComponent(hospitalId)}`, signal),
    ]).then(([data, profile]) => {
      if (signal.aborted) return;
      if (data.hospitalId !== hospitalId || profile.id !== hospitalId) {
        setView({ error: true });
      } else {
        setView({ data, profile });
      }
    }).catch(() => {
      if (!signal.aborted) setView({ error: true });
    });
    return () => controller.abort();
  }, [hospitalId, attempt]);

  if (!view) return <p role="status" className="text-secondary">Loading hospital dashboard…</p>;
  if ('error' in view) {
    return (
      <div className="space-y-4 rounded-2xl border border-border bg-surface p-5">
        <p role="alert" className="text-secondary">Could not load hospital dashboard data.</p>
        <button type="button" className="min-h-12 rounded-xl bg-primary px-4 font-semibold text-on-primary" onClick={() => {
          setView(null);
          setAttempt(attempt + 1);
        }}>
          Retry dashboard
        </button>
      </div>
    );
  }

  const { data, profile } = view;
  const { beds } = data;
  const location = [profile.city, profile.state].filter(Boolean).join(', ');
  const dateFormat = activityDateFormat(profile.timezone);
  const occupancy = beds.total ? Math.round((beds.occupied / beds.total) * 100) : 0;

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h2 className="text-xl font-bold text-ink">Hospital overview</h2>
        {location && <p className="text-sm text-secondary">{location}</p>}
      </div>
      <dl className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-border bg-surface p-5">
          <dt className="text-sm font-semibold text-secondary">Active admissions</dt>
          <dd className="mt-2 text-3xl font-bold tabular-nums text-ink">{data.activeAdmissions}</dd>
        </div>
        <div className="rounded-2xl border border-border bg-surface p-5">
          <dt className="text-sm font-semibold text-secondary">Bed occupancy</dt>
          <dd className="mt-2 text-3xl font-bold tabular-nums text-ink">{occupancy}%</dd>
          <dd className="mt-1 text-sm text-secondary">{beds.total ? `${beds.occupied} of ${beds.total} active beds occupied` : 'No active beds'}</dd>
        </div>
        <div className="rounded-2xl border border-border bg-surface p-5">
          <dt className="text-sm font-semibold text-secondary">Available beds</dt>
          <dd className="mt-2 text-3xl font-bold tabular-nums text-ink">{beds.available}</dd>
          <dd className="mt-1 text-sm text-secondary">{beds.cleaning} cleaning · {beds.unavailable} out of service or in maintenance</dd>
        </div>
      </dl>
      <section className="space-y-4 rounded-2xl border border-border bg-surface p-5">
        <h2 className="text-lg font-bold text-ink">Recent activity</h2>
        {data.recentActivity.length ? (
          <ul className="divide-y divide-border">
            {data.recentActivity.map(({ type, occurredAt }, index) => (
              <li key={`${type}-${occurredAt}-${index}`} className="flex flex-wrap justify-between gap-x-4 gap-y-1 py-3">
                <span className="font-medium text-ink">{type === 'ADMITTED' ? 'Admission recorded' : 'Discharge recorded'}</span>
                <time dateTime={occurredAt} className="text-sm text-secondary">{dateFormat.format(new Date(occurredAt))}</time>
              </li>
            ))}
          </ul>
        ) : <p className="text-sm text-secondary">No admissions or discharges recorded yet.</p>}
      </section>
    </div>
  );
}
