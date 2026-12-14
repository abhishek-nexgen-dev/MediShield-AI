import { Link } from 'expo-router';
import { useEffect, useRef, useState } from 'react';

import { primaryButton, secondaryButton } from '@/features/home/styles';

import { type AdmissionRow, type ReviewRequest, admissionRequests, listAdmissions, reviewAdmission } from './admissions-api';
import { sessionNeedsRestore } from './reception-api';
import { ReceptionPatientDetails } from './ReceptionPatientDetails.web';

type Props = { hospitalId: string; onSessionChange: () => void };

export function ReceptionAdmissions({ patientId, ...props }: Props & { patientId?: string }) {
  const [revision, setRevision] = useState(0);
  return (
    <>
      {patientId ? <ReceptionPatientDetails {...props} admission patientId={patientId}
        onAdmitted={() => setRevision((current) => current + 1)} /> : null}
      <ActiveAdmissions key={revision} {...props} />
    </>
  );
}

function ActiveAdmissions({ hospitalId, onSessionChange }: Props) {
  const [page, setPage] = useState<{ items: AdmissionRow[]; nextCursor: string | null } | 'error' | null>(null);
  const [cursors, setCursors] = useState<(string | null)[]>([null]);
  const [attempt, setAttempt] = useState(0);
  const cursor = cursors.at(-1) ?? null;
  useEffect(() => {
    const controller = new AbortController();
    listAdmissions(hospitalId, controller.signal, cursor).then((result) => {
      if (!controller.signal.aborted) setPage(result);
    }).catch((error: unknown) => {
      if (controller.signal.aborted) return;
      if (sessionNeedsRestore(error)) onSessionChange();
      else setPage('error');
    });
    return () => controller.abort();
  }, [hospitalId, cursor, attempt, onSessionChange]);

  return (
    <section className="space-y-4 rounded-3xl border border-border bg-surface p-5 sm:p-8">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xl font-bold text-ink">Active admissions</h2>
        <button className={secondaryButton} type="button" onClick={() => {
          setPage(null);
          setCursors([null]);
          setAttempt((current) => current + 1);
        }}>Refresh admissions</button>
      </div>
      <Link className={secondaryButton} href="/reception/register">Find a patient to admit</Link>
      {!page ? <p role="status" className="text-sm text-secondary">Loading admissions…</p>
        : page === 'error' ? <p role="alert" className="text-sm text-secondary">Could not load active admissions.</p>
        : (
          <>
            {page.items.length === 0 && <p role="status" className="text-sm text-secondary">No active admissions in this view.</p>}
            <ul className="divide-y divide-border">
              {page.items.map((item) => (
                <li key={item.id} className="space-y-1 py-3">
                  <h3 className="font-bold text-ink">{item.patientName}</h3>
                  <p className="text-sm text-secondary">MRN {item.mrn} · {item.status === 'ACTIVE' ? 'Active' : 'Discharge pending'}</p>
                  <p className="text-sm text-secondary">{[item.wardName, item.bedLabel].filter(Boolean).join(' · ') || 'No current bed assignment'}</p>
                  <p className="break-words text-sm text-ink">Admission ID {item.id}</p>
                  <Link className={secondaryButton} href={{ pathname: '/reception/admissions/[admissionId]', params: { admissionId: item.id } }}>View admission</Link>
                </li>
              ))}
            </ul>
            <div className="flex gap-2">
              {cursors.length > 1 && <button className={secondaryButton} type="button" onClick={() => {
                setPage(null);
                setCursors((current) => current.slice(0, -1));
              }}>Previous admissions</button>}
              {page.nextCursor && <button className={secondaryButton} type="button" onClick={() => {
                setPage(null);
                setCursors((current) => [...current, page.nextCursor]);
              }}>Next admissions</button>}
            </div>
          </>
        )}
    </section>
  );
}

export function DoctorAdmissionReviews({ hospitalId, onSessionChange }: Props) {
  const [items, setItems] = useState<ReviewRequest[] | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const [selection, setSelection] = useState<{ review: ReviewRequest; decision: 'APPROVE_ADMISSION' | 'REJECT_ADMISSION' } | null>(null);
  const mutation = useRef<AbortController | null>(null);

  function refresh() {
    setItems(null);
    setError('');
    setAttempt((current) => current + 1);
  }

  useEffect(() => {
    const controller = new AbortController();
    admissionRequests(hospitalId, controller.signal).then((result) => {
      if (!controller.signal.aborted) setItems(result.items);
    }).catch((failure: unknown) => {
      if (controller.signal.aborted) return;
      if (sessionNeedsRestore(failure)) onSessionChange();
      else setError('Could not load assigned requests.');
    });
    return () => controller.abort();
  }, [hospitalId, attempt, onSessionChange]);
  useEffect(() => () => mutation.current?.abort(), []);

  async function confirmDecision() {
    if (!selection || mutation.current) return;
    const controller = new AbortController();
    mutation.current = controller;
    setPending(true);
    setError('');
    setNotice('');
    try {
      await reviewAdmission(hospitalId, selection.review, selection.decision, controller.signal);
      if (!controller.signal.aborted) {
        setSelection(null);
        setNotice(selection.decision === 'APPROVE_ADMISSION' ? 'Admission approved.' : 'Admission declined.');
        refresh();
      }
    } catch (failure) {
      if (!controller.signal.aborted) {
        if (sessionNeedsRestore(failure)) onSessionChange();
        else {
          setSelection(null);
          setError('Could not save the decision. Refresh the request list before retrying.');
        }
      }
    } finally {
      mutation.current = null;
      if (!controller.signal.aborted) setPending(false);
    }
  }

  return (
    <section className="space-y-4 rounded-3xl border border-border bg-surface p-5 sm:p-8">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xl font-bold text-ink">Admission requests</h2>
        <button className={secondaryButton} type="button" disabled={pending} onClick={() => {
          setSelection(null);
          setNotice('');
          refresh();
        }}>Refresh requests</button>
      </div>
      {notice && <p role="status" className="text-sm text-secondary">{notice}</p>}
      {error && <p role="alert" className="text-sm text-secondary">{error}</p>}
      {!items && !error && <p role="status" className="text-sm text-secondary">Loading assigned requests…</p>}
      {items?.length === 0 && <p role="status" className="text-sm text-secondary">No pending requests for your assigned wards.</p>}
      {items && <ul className="divide-y divide-border">
        {items.map((review) => (
          <li key={review.id} className="space-y-3 py-3">
            <div>
              <h3 className="font-bold text-ink">{review.patientName}</h3>
              <p className="text-sm text-secondary">MRN {review.mrn} · {review.wardName}</p>
              <p className="break-words text-sm text-secondary">Hospital patient ID {review.patientId}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              {selection?.review.id === review.id ? (
                <>
                  <button className={primaryButton} type="button" disabled={pending} onClick={confirmDecision}>
                    {selection.decision === 'APPROVE_ADMISSION' ? 'Confirm approval' : 'Confirm decline'}
                  </button>
                  <button className={secondaryButton} type="button" disabled={pending} onClick={() => setSelection(null)}>Cancel</button>
                </>
              ) : (
                <>
                  <button className={primaryButton} type="button" disabled={pending || Boolean(error)} onClick={() => setSelection({ review, decision: 'APPROVE_ADMISSION' })}>Approve admission</button>
                  <button className={secondaryButton} type="button" disabled={pending || Boolean(error)} onClick={() => setSelection({ review, decision: 'REJECT_ADMISSION' })}>Decline admission</button>
                </>
              )}
            </div>
          </li>
        ))}
      </ul>}
    </section>
  );
}
