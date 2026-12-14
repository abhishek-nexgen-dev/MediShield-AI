import { Link } from 'expo-router';
import { type FormEvent, useEffect, useRef, useState } from 'react';

import { primaryButton, secondaryButton } from '@/features/home/styles';
import { type Bed, fetchInventory, InventoryError, type InventoryPage, type Ward } from '@/features/hospital/inventory-api';

import { type Admission, type ReviewRequest, admissionRequests, createAdmission, listAdmissions, requestAdmissionReview } from './admissions-api';
import { ReceptionApiError, sessionNeedsRestore } from './reception-api';

const selectStyle = 'min-h-12 w-full rounded-lg border border-control bg-surface px-3 text-ink';
const messages: Record<string, string> = {
  ACTIVE_ADMISSION_EXISTS: 'This patient already has an active admission. Refresh the admission status.',
  OPEN_VISIT_EXISTS: 'This patient already has a request for another ward. Refresh the admission status.',
  NO_ASSIGNED_DOCTOR: 'The selected ward needs an active doctor assignment before reception can request approval.',
  ADMISSION_AUTHORIZATION_REQUIRED: 'Clinician approval is required. Refresh the admission status.',
  BED_OCCUPIED: 'That bed has already been assigned. Refresh availability and select another bed.',
  BED_UNAVAILABLE: 'That bed is no longer ready. Refresh availability and select another bed.',
  BED_NOT_FOUND: 'That bed is no longer available in the approved ward. Refresh availability and select another bed.',
};
type SessionProps = { hospitalId: string; onSessionChange: () => void };
type View = { review?: ReviewRequest; admitted?: Admission } | 'loading' | 'error';

export function AdmissionForm({ hospitalId, patientId, onSessionChange, onAdmitted }: SessionProps & {
  patientId: string;
  onAdmitted?: () => void;
}) {
  const [view, setView] = useState<View>('loading');
  const [attempt, setAttempt] = useState(0);
  const [wardId, setWardId] = useState('');
  const [bedId, setBedId] = useState('');
  const [bedAttempt, setBedAttempt] = useState(0);
  const [confirmed, setConfirmed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const mutation = useRef<AbortController | null>(null);
  const submission = useRef<{ selection: string; key: string } | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      admissionRequests(hospitalId, controller.signal, patientId),
      listAdmissions(hospitalId, controller.signal, null, patientId),
    ]).then(([requests, admissions]) => {
      if (!controller.signal.aborted) setView({ review: requests.items[0], admitted: admissions.items[0] });
    }).catch((error: unknown) => {
      if (controller.signal.aborted) return;
      if (sessionNeedsRestore(error)) onSessionChange();
      else setView('error');
    });
    return () => controller.abort();
  }, [hospitalId, patientId, attempt, onSessionChange]);

  useEffect(() => () => mutation.current?.abort(), []);

  function refreshReview() {
    setMessage('');
    setBedId('');
    setView('loading');
    setAttempt((current) => current + 1);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (mutation.current || typeof view === 'string' || view.admitted) return;
    const decisionId = view.review?.admissionDecisionId;
    if (decisionId ? !bedId : !wardId || !confirmed || view.review?.status === 'IN_REVIEW') return;

    const controller = new AbortController();
    mutation.current = controller;
    setSaving(true);
    setMessage('');
    try {
      if (decisionId) {
        const selection = `${decisionId}/${bedId}`;
        if (submission.current?.selection !== selection) {
          submission.current = { selection, key: globalThis.crypto.randomUUID() };
        }
        const admitted = await createAdmission(hospitalId, patientId, decisionId, bedId, submission.current.key, controller.signal);
        if (!controller.signal.aborted) {
          setView({ admitted });
          onAdmitted?.();
        }
      } else {
        await requestAdmissionReview(hospitalId, patientId, wardId, controller.signal);
        if (!controller.signal.aborted) refreshReview();
      }
    } catch (error) {
      if (controller.signal.aborted) return;
      if (sessionNeedsRestore(error)) {
        onSessionChange();
      } else {
        const code = error instanceof ReceptionApiError ? error.code : undefined;
        if (code && ['BED_OCCUPIED', 'BED_UNAVAILABLE', 'BED_NOT_FOUND'].includes(code)) setBedId('');
        setMessage((code && messages[code]) || 'Could not save the request. Try again with the same selection.');
      }
    } finally {
      mutation.current = null;
      if (!controller.signal.aborted) setSaving(false);
    }
  }

  if (view === 'loading') return <p role="status" className="text-sm text-secondary">Checking admission status…</p>;
  if (view === 'error') return (
    <div className="space-y-2">
      <p role="alert" className="text-sm text-secondary">Could not load the admission status.</p>
      <button className={secondaryButton} type="button" onClick={refreshReview}>Retry admission status</button>
    </div>
  );
  if (view.admitted) return (
    <div role="status" className="space-y-1 rounded-xl bg-accent p-4 text-on-accent">
      <p className="font-semibold">{view.admitted.status === 'ACTIVE' ? 'Patient admitted' : 'Discharge pending'}</p>
      <p className="break-words text-sm">Admission ID {view.admitted.id}</p>
      <Link className={secondaryButton} href={{ pathname: '/reception/admissions/[admissionId]', params: { admissionId: view.admitted.id } }}>Open admission wristband</Link>
    </div>
  );

  const review = view.review;
  const approved = review?.admissionDecisionId && review.status === 'APPROVED';
  return (
    <div className="space-y-4 border-t border-border pt-4">
      {review?.status === 'IN_REVIEW' ? (
        <p role="status" className="text-sm text-secondary">Waiting for the assigned doctor to review the request for {review.wardName}.</p>
      ) : (
        <form className="space-y-4" onSubmit={submit}>
          {review?.status === 'REJECTED' && <p role="status" className="text-sm text-secondary">The doctor declined the previous admission request.</p>}
          {approved && review ? (
            <>
              <p className="text-sm font-semibold text-ink">Clinician approval recorded for {review.wardName}.</p>
              <InventorySelect<Bed>
                key={`${review.id}/${bedAttempt}`}
                hospitalId={hospitalId}
                onSessionChange={onSessionChange}
                path={`wards/${review.wardId}/beds?status=AVAILABLE`}
                label="Available bed"
                value={bedId}
                onSelect={setBedId}
                optionLabel={(bed) => bed.label}
                empty="No available beds in the approved ward."
                disabled={saving}
              />
              <button type="button" className={secondaryButton} disabled={saving} onClick={() => {
                setBedId('');
                setMessage('');
                setBedAttempt((current) => current + 1);
              }}>Refresh availability</button>
            </>
          ) : (
            <>
              <label className="flex items-center gap-2 text-sm text-ink">
                <input type="checkbox" checked={confirmed} disabled={saving} onChange={(event) => setConfirmed(event.target.checked)} />
                I confirmed the patient’s identity against this record.
              </label>
              <InventorySelect<Ward>
                hospitalId={hospitalId}
                onSessionChange={onSessionChange}
                path="wards"
                label="Requested ward"
                value={wardId}
                onSelect={setWardId}
                optionLabel={(ward) => ward.name}
                empty="No active wards in the selected hospital."
                disabled={saving}
              />
            </>
          )}
          <button className={`${primaryButton} disabled:opacity-60`} type="submit"
            disabled={saving || (approved ? !bedId : !wardId || !confirmed)}>
            {approved ? 'Admit patient' : 'Request clinician approval'}
          </button>
        </form>
      )}
      {message && <p role="alert" className="text-sm text-secondary">{message}</p>}
      {(review || message) && <button type="button" className={secondaryButton} disabled={saving} onClick={refreshReview}>Refresh admission status</button>}
    </div>
  );
}

function InventorySelect<T extends { id: string }>({ hospitalId, onSessionChange, path, label, value, onSelect, optionLabel, empty, disabled }: SessionProps & {
  path: string;
  label: string;
  value: string;
  onSelect: (value: string) => void;
  optionLabel: (item: T) => string;
  empty: string;
  disabled: boolean;
}) {
  const [items, setItems] = useState<T[]>([]);
  const [page, setPage] = useState<InventoryPage<T> | null>(null);
  const [cursor, setCursor] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [error, setError] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    fetchInventory<T>(hospitalId, path, cursor, controller.signal).then((result) => {
      if (!controller.signal.aborted) {
        setItems((current) => cursor ? [...current, ...result.items] : result.items);
        setPage(result);
      }
    }).catch((failure: unknown) => {
      if (controller.signal.aborted) return;
      if (failure instanceof InventoryError && [401, 409].includes(failure.status)) onSessionChange();
      else setError(true);
    });
    return () => controller.abort();
  }, [hospitalId, path, cursor, attempt, onSessionChange]);

  return (
    <div className="space-y-2">
      <label className="block space-y-1 text-sm font-semibold text-ink">
        {label}
        <select value={value} disabled={disabled || items.length === 0} onChange={(event) => onSelect(event.target.value)} className={selectStyle}>
          <option value="">Select an option</option>
          {items.map((item) => <option key={item.id} value={item.id}>{optionLabel(item)}</option>)}
        </select>
      </label>
      {error ? (
        <>
          <p role="alert" className="text-sm text-secondary">Could not load options.</p>
          <button className={secondaryButton} type="button" disabled={disabled} onClick={() => {
            setError(false);
            setAttempt((current) => current + 1);
          }}>Retry options</button>
        </>
      ) : !page ? <p role="status" className="text-sm text-secondary">Loading options…</p>
        : items.length === 0 ? <p role="status" className="text-sm text-secondary">{empty}</p>
        : page.nextCursor ? <button className={secondaryButton} type="button" disabled={disabled} onClick={() => {
          setPage(null);
          setCursor(page.nextCursor);
        }}>Load more options</button> : null}
    </div>
  );
}
