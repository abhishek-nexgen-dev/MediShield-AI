import Eye from 'lucide-react/dist/esm/icons/eye.js';
import Trash2 from 'lucide-react/dist/esm/icons/trash-2.js';
import { useCallback, useEffect, useRef, useState } from 'react';

import { PublicLink } from '@/components/layout/PublicLink';
import { secondaryButton } from '@/features/home/styles';

import { platformApi, usePlatform } from './PlatformLayout';
import { PlatformSignIn } from './PlatformLogin';
import { applicationStatuses, PlatformApiError, platformPageSize, type ApplicationStatus, type ApplicationSummary } from './platformApi';
import { control, DisplayDate, PageHeading, PageNavigation, panel, StatusLabel, usePlatformResource } from './ui';

const columns = 'md:grid-cols-[minmax(0,1fr)_8.5rem_13rem_6rem] md:gap-5';
const rowAction = 'inline-flex size-10 items-center justify-center rounded-lg border border-border bg-surface hover:bg-subtle focus-visible:outline focus-visible:outline-2 focus-visible:outline-focus';

export function PlatformApplications() {
  const { session } = usePlatform();
  return session ? <ApplicationsList token={session.accessToken} /> : <PlatformSignIn />;
}

function ApplicationsList({ token }: { token: string }) {
  const { handleAccessError } = usePlatform();
  const [offset, setOffset] = useState(0);
  const [status, setStatus] = useState<ApplicationStatus | ''>('');
  const [target, setTarget] = useState<ApplicationSummary | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const [notice, setNotice] = useState('');
  const pendingDelete = useRef<AbortController | null>(null);
  const refreshButton = useRef<HTMLButtonElement>(null);
  const load = useCallback((signal: AbortSignal) => platformApi.list(token, offset, status || undefined, signal), [offset, status, token]);
  const { active, reload } = usePlatformResource(load);
  const page = active.kind === 'ready' ? active.data : null;

  useEffect(() => () => pendingDelete.current?.abort(), []);

  async function confirmDelete() {
    if (!target || pendingDelete.current || deleteError) return;
    const controller = new AbortController();
    pendingDelete.current = controller;
    setDeleting(true);
    try {
      await platformApi.deleteApplication(token, target.id, target.version, controller.signal);
      if (controller.signal.aborted) return;
      setTarget(null);
      setNotice('Application deleted from the queue.');
      if (offset > 0 && page?.items.length === 1) setOffset(Math.max(0, offset - platformPageSize));
      else reload();
      window.requestAnimationFrame(() => refreshButton.current?.focus());
    } catch (error) {
      if (controller.signal.aborted || handleAccessError(error)) return;
      if (error instanceof PlatformApiError && error.code === 'APPLICATION_ALREADY_PROVISIONED') {
        setDeleteError('This application has been provisioned and cannot be deleted.');
      } else if (error instanceof PlatformApiError && [404, 409].includes(error.status)) {
        setDeleteError('This application changed since the list was loaded. Refresh the list.');
      } else {
        setDeleteError('Couldn’t confirm deletion. Refresh the list before trying again.');
      }
    } finally {
      pendingDelete.current = null;
      if (!controller.signal.aborted) setDeleting(false);
    }
  }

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
          <button type="button" ref={refreshButton} className={secondaryButton} onClick={reload}>Refresh</button>
        </div>
        {notice ? <p className="border-b border-border bg-accent px-4 py-3 text-sm text-on-accent sm:px-5" role="status">{notice}</p> : null}
        {active.kind === 'loading' ? <p role="status" className="p-6 text-sm text-secondary">Loading applications…</p> : null}
        {active.kind === 'error' ? <p role="alert" className="p-6 text-sm text-secondary">Couldn’t load applications. Select Refresh to try again.</p> : null}
        {page?.items.length ? (
          <>
            <div aria-hidden="true" className={`hidden ${columns} border-b border-border bg-subtle px-5 py-3 text-xs font-semibold text-secondary md:grid`}>
              <span>Hospital and reference</span><span>Status</span><span>Submitted</span><span>Actions</span>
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
                  <div className="flex gap-2" role="group" aria-label={`Actions for ${item.display_name || item.legal_name}`}>
                    <PublicLink href={{ pathname: '/platform/hospital-applications/[applicationId]', params: { applicationId: item.id } }} aria-label="View application" title="View application" className={`${rowAction} text-primary`}>
                      <Eye size={18} aria-hidden="true" />
                    </PublicLink>
                    <button type="button" aria-label="Delete application" title={item.status === 'PROVISIONED' ? 'Provisioned applications cannot be deleted' : 'Delete application'} disabled={item.status === 'PROVISIONED'} className={`${rowAction} cursor-pointer text-[color:light-dark(#b42336,#ffadbd)] disabled:cursor-not-allowed disabled:opacity-40`} onClick={() => { setNotice(''); setDeleteError(''); setTarget(item); }}>
                      <Trash2 size={18} aria-hidden="true" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </>
        ) : page ? <p className="p-6 text-sm text-secondary">{status ? 'No applications match this status.' : 'No applications on this page.'}</p> : null}
        <PageNavigation label="Application pages" page={page} offset={offset} onChange={setOffset} />
      </section>
      {target ? (
        <DeleteApplicationDialog
          name={target.display_name || target.legal_name}
          deleting={deleting}
          error={deleteError}
          onCancel={() => { if (!pendingDelete.current) setTarget(null); }}
          onDelete={confirmDelete}
          onRefresh={() => { setTarget(null); reload(); }}
        />
      ) : null}
    </div>
  );
}

function DeleteApplicationDialog({ name, deleting, error, onCancel, onDelete, onRefresh }: {
  name: string;
  deleting: boolean;
  error: string;
  onCancel: () => void;
  onDelete: () => void;
  onRefresh: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  return (
    <dialog ref={dialogRef} className={`${panel} w-[calc(100%-2rem)] max-w-md p-5 text-ink backdrop:bg-black/50 sm:p-6`} aria-labelledby="delete-application-title" aria-describedby="delete-application-description" onCancel={(event) => { event.preventDefault(); onCancel(); }}>
      <h2 id="delete-application-title" className="text-xl font-semibold">Delete application?</h2>
      <p id="delete-application-description" className="mt-2 text-sm text-secondary">This removes <strong className="break-words text-ink">{name}</strong> from the application queue and keeps its audit history. A pending applicant account with no other applications or active assignments may be closed.</p>
      {error ? <p role="alert" className="mt-4 text-sm text-[color:light-dark(#b42336,#ffadbd)]">{error}</p> : null}
      <div className="mt-5 flex flex-wrap justify-end gap-2">
        <button type="button" className={`${secondaryButton} disabled:opacity-60`} onClick={onCancel} disabled={deleting}>Cancel</button>
        {error ? <button type="button" className={secondaryButton} onClick={onRefresh}>Refresh applications</button> : (
          <button type="button" className="min-h-11 rounded-lg bg-[#a91d35] px-4 py-2 text-sm font-semibold text-white hover:bg-[#851932] disabled:opacity-60" onClick={onDelete} disabled={deleting}>{deleting ? 'Deleting…' : 'Delete application'}</button>
        )}
      </div>
    </dialog>
  );
}
