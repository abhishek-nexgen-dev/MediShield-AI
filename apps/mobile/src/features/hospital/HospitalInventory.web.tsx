import { Link } from 'expo-router';
import { type ReactNode, useEffect, useState } from 'react';

import { primaryButton, secondaryButton } from '@/features/home/styles';

import { type Bed, type BedStatus, fetchInventory, InventoryError, type InventoryPage, type Ward } from './inventory-api';

const statusLabels: Record<BedStatus | 'ALL' | 'READY', string> = {
  ALL: 'All beds',
  AVAILABLE: 'Available',
  OCCUPIED: 'Occupied',
  READY: 'Ready',
  CLEANING: 'Cleaning',
  MAINTENANCE: 'Maintenance',
  OUT_OF_SERVICE: 'Out of service',
};
const filters = ['ALL', 'AVAILABLE', 'OCCUPIED', 'CLEANING', 'MAINTENANCE', 'OUT_OF_SERVICE'] as const;
type BedFilter = typeof filters[number];
type InventoryProps = { hospitalId: string; onSessionChange: () => void };

function bedPath(filter: BedFilter, wardId?: string) {
  const route = wardId ? `wards/${encodeURIComponent(wardId)}/beds` : 'beds/availability';
  if (filter === 'CLEANING' || filter === 'MAINTENANCE' || filter === 'OUT_OF_SERVICE') {
    return `${route}?status=ALL&readiness=${filter}`;
  }
  return `${route}?status=${filter}`;
}

function InventoryList<T>({ hospitalId, path, onSessionChange, title, empty, children }: InventoryProps & {
  path: string;
  title: string;
  empty: string;
  children: (data: InventoryPage<T>) => ReactNode;
}) {
  const [cursors, setCursors] = useState<(string | null)[]>([null]);
  const [attempt, setAttempt] = useState(0);
  const [view, setView] = useState<InventoryPage<T> | 'error' | 'missing' | null>(null);
  const cursor = cursors.at(-1) ?? null;

  useEffect(() => {
    const controller = new AbortController();
    fetchInventory<T>(hospitalId, path, cursor, controller.signal).then((data) => {
      if (!controller.signal.aborted) setView(data);
    }).catch((error: unknown) => {
      if (controller.signal.aborted) return;
      if (error instanceof InventoryError && (error.status === 401 || error.status === 409)) {
        onSessionChange();
      } else {
        setView(error instanceof InventoryError && error.status === 404 ? 'missing' : 'error');
      }
    });
    return () => controller.abort();
  }, [hospitalId, path, cursor, attempt, onSessionChange]);

  function refresh() {
    setView(null);
    setCursors([null]);
    setAttempt((value) => value + 1);
  }

  return (
    <section className="space-y-4 rounded-3xl border border-border bg-surface p-5 sm:p-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-2xl font-bold text-ink">{title}</h2>
        <button type="button" className={secondaryButton} onClick={refresh}>Refresh</button>
      </div>
      {view === null ? <p role="status" className="text-sm text-secondary">Loading hospital inventory…</p>
        : view === 'error' ? <p role="alert" className="text-sm text-secondary">Could not load inventory. Refresh to try again.</p>
        : view === 'missing' ? <p role="status" className="text-sm text-secondary">Ward not found in the selected hospital.</p>
        : (
          <>
            {children(view)}
            {view.items.length === 0 && <p role="status" className="text-sm text-secondary">{empty}</p>}
            {(cursors.length > 1 || view.nextCursor) && (
              <nav aria-label="Inventory pages" className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3">
                <span className="text-sm text-secondary">Page {cursors.length}</span>
                <div className="flex gap-2">
                  {cursors.length > 1 && <button type="button" className={secondaryButton} onClick={() => {
                    setView(null);
                    setCursors((current) => current.slice(0, -1));
                  }}>Previous</button>}
                  {view.nextCursor && <button type="button" className={secondaryButton} onClick={() => {
                    setView(null);
                    setCursors((current) => [...current, view.nextCursor]);
                  }}>Next</button>}
                </div>
              </nav>
            )}
          </>
        )}
    </section>
  );
}

export function WardOccupancy(props: InventoryProps) {
  return (
    <InventoryList<Ward> {...props} path="wards" title="Ward occupancy" empty="No active wards in the selected hospital.">
      {({ items }) => (
        <>
          <Link href="/beds" className={primaryButton}>View hospital beds</Link>
          <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {items.map((ward) => (
              <li key={ward.id} className="space-y-3 rounded-xl border border-border bg-subtle p-4">
                <div>
                  <h3 className="break-words font-bold text-ink">{ward.name}</h3>
                  <p className="text-sm text-secondary">{[ward.code, ward.department, ward.floor && `Floor ${ward.floor}`].filter(Boolean).join(' · ')}</p>
                </div>
                {ward.beds.total ? (
                  <div className="space-y-1">
                    <p className="text-sm font-semibold text-ink">{ward.beds.occupied} of {ward.beds.total} beds occupied</p>
                    <progress aria-label={`${ward.name} occupancy`} className="h-2 w-full accent-primary" max={ward.beds.total} value={ward.beds.occupied} />
                  </div>
                ) : <p className="text-sm text-secondary">No active beds</p>}
                <dl className="grid grid-cols-2 gap-2 text-sm">
                  {([
                    ['Available', ward.beds.available], ['Cleaning', ward.beds.cleaning],
                    ['Maintenance', ward.beds.maintenance], ['Out of service', ward.beds.outOfService],
                  ] as const).map(([label, count]) => (
                    <div key={label}>
                      <dt className="text-secondary">{label}</dt>
                      <dd className="font-semibold tabular-nums text-ink">{count}</dd>
                    </div>
                  ))}
                </dl>
                <Link
                  href={{ pathname: '/beds', params: { wardId: ward.id } }}
                  aria-label={`View beds in ${ward.name}`}
                  className={secondaryButton}
                >View beds</Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </InventoryList>
  );
}

export function BedAvailability({ wardId, filter, ...props }: InventoryProps & { wardId?: string; filter?: string }) {
  const selected = filters.find((value) => value === filter) ?? 'ALL';
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        <Link className={secondaryButton} href="/wards">Ward occupancy</Link>
        {wardId && <Link className={secondaryButton} href={{ pathname: '/beds', params: { status: selected } }}>Clear ward filter</Link>}
      </div>
      <nav aria-label="Filter beds" className="flex flex-wrap gap-2">
        {filters.map((value) => (
          <Link
            key={value}
            href={{ pathname: '/beds', params: { status: value, ...(wardId && { wardId }) } }}
            replace
            aria-current={selected === value ? 'page' : undefined}
            className={selected === value ? primaryButton : secondaryButton}
          >{statusLabels[value]}</Link>
        ))}
      </nav>
      <InventoryList<Bed>
        key={`${wardId ?? 'all'}/${selected}`}
        {...props}
        path={bedPath(selected, wardId)}
        title="Bed availability"
        empty={selected === 'AVAILABLE' ? 'No available beds in this view.' : 'No beds match this view.'}
      >
        {({ items, ward }) => (
          <>
            {ward && <p className="font-semibold text-ink">{ward.name} · {ward.code}</p>}
            <p className="text-sm text-secondary">Availability is checked again when a bed is assigned.</p>
            <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {items.map((bed) => (
                <li key={bed.id} className="space-y-2 rounded-xl border border-border bg-subtle p-4">
                  <div>
                    <h3 className="break-words font-bold text-ink">{bed.label}</h3>
                    <p className="text-sm text-secondary">{[bed.wardName, bed.bedType].filter(Boolean).join(' · ')}</p>
                  </div>
                  <dl className="space-y-1 text-sm">
                    <div className="flex flex-wrap gap-x-2">
                      <dt className="text-secondary">Status</dt>
                      <dd className="font-semibold text-ink">{statusLabels[bed.status]}</dd>
                    </div>
                    <div className="flex flex-wrap gap-x-2">
                      <dt className="text-secondary">Readiness</dt>
                      <dd className="text-ink">{statusLabels[bed.readiness]}</dd>
                    </div>
                  </dl>
                </li>
              ))}
            </ul>
          </>
        )}
      </InventoryList>
    </div>
  );
}
