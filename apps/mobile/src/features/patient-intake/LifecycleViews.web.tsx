import { Link } from 'expo-router';
import { type FormEvent, type ReactNode, useCallback, useEffect, useRef, useState } from 'react';

import { primaryButton, secondaryButton } from '@/features/home/styles';
import { type Bed, fetchInventory, InventoryError } from '@/features/hospital/inventory-api';

import {
  type Admission, type CleaningBed, type DischargeSummary, type DoctorAdmission as DoctorRecord, type Page,
  type SummaryFields, bedHistory, cleaningBeds, createSummary, dischargeAdmission, doctorAdmissions, getDoctorAdmission,
  markBedReady, patientVisits, releaseSummary, saveSummary, signSummary, transferBed,
} from './admissions-api';
import { hospitalPatientId, ReceptionApiError, sessionNeedsRestore } from './reception-api';

type StaffProps = { hospitalId: string; onSessionChange: () => void };

const panel = 'space-y-4 rounded-3xl border border-border bg-surface p-5 sm:p-8';
const copy = 'text-sm text-secondary';
const input = 'block w-full rounded-xl border border-control bg-surface px-3 py-2 text-ink';
const statuses: Record<Admission['status'], string> = {
  ACTIVE: 'Active', DISCHARGE_PENDING: 'Discharge pending', DISCHARGED: 'Discharged', CANCELLED: 'Cancelled', PLANNED: 'Planned',
};
const errorMessages: Record<string, string> = {
  ACTIVE_DOSE_REVIEW_REQUIRED: 'The assigned clinical team must review unresolved doses before you can continue.',
  VERSION_CONFLICT: 'This record changed. Refresh before trying again.',
  BED_OCCUPIED: 'This bed has already been assigned. Refresh available beds and choose another bed.',
  BED_UNAVAILABLE: 'This bed is unavailable. Refresh available beds and choose another bed.',
  BED_NOT_FOUND: 'The selected bed is unavailable in this workspace.',
  UNSIGNED_SUMMARY: 'Sign the current discharge summary before discharging the patient.',
  UNVERIFIED_SOURCE: 'A signed summary from a discharged visit is required for release.',
  SUMMARY_EXISTS: 'A summary already exists. Refresh the admission.',
  SUMMARY_INCOMPLETE: 'Save the treatment summary and discharge instructions before signing.',
  SIGNED_SUMMARY: 'This summary has already been signed. Refresh the admission.',
  ADMISSION_CLOSED: 'This admission has already closed. Refresh the admission.',
};

function dateTime(value: string | null) {
  return value ? new Date(value).toLocaleString() : 'Not recorded';
}

function useMutation(onSessionChange: () => void) {
  const operation = useRef<AbortController | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => () => operation.current?.abort(), []);

  async function run(task: (signal: AbortSignal) => Promise<unknown>, finish: () => void) {
    if (operation.current) return;
    const controller = new AbortController();
    operation.current = controller;
    setPending(true);
    setError('');
    try {
      await task(controller.signal);
      if (!controller.signal.aborted) finish();
    } catch (failure) {
      if (controller.signal.aborted) return;
      if (sessionNeedsRestore(failure)) onSessionChange();
      else setError((failure instanceof ReceptionApiError && failure.code && errorMessages[failure.code])
        || 'Could not save the change. Refresh to check the current state, then try again.');
    } finally {
      operation.current = null;
      if (!controller.signal.aborted) setPending(false);
    }
  }

  return { pending, error, run };
}

function PagedList<T extends { id: string }>({ label, empty, load, children, onSessionChange }: {
  label: string;
  empty: string;
  load: (cursor: string | null, signal: AbortSignal) => Promise<Page<T>>;
  children: (item: T) => ReactNode;
  onSessionChange: () => void;
}) {
  const [trail, setTrail] = useState<(string | null)[]>([null]);
  const [revision, setRevision] = useState(0);
  const [page, setPage] = useState<Page<T> | 'error' | null>(null);
  const cursor = trail.at(-1) ?? null;
  useEffect(() => {
    const controller = new AbortController();
    load(cursor, controller.signal).then((next) => {
      if (!controller.signal.aborted) setPage(next);
    }).catch((error: unknown) => {
      if (controller.signal.aborted) return;
      if (sessionNeedsRestore(error)) onSessionChange();
      else setPage('error');
    });
    return () => controller.abort();
  }, [cursor, load, onSessionChange, revision]);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-lg font-bold text-ink">{label}</h3>
        <button type="button" className={secondaryButton} onClick={() => {
          setPage(null);
          setTrail([null]);
          setRevision((value) => value + 1);
        }}>Refresh {label.toLowerCase()}</button>
      </div>
      {!page && <p role="status" className={copy}>Loading {label.toLowerCase()}…</p>}
      {page === 'error' && <p role="alert" className={copy}>Could not load {label.toLowerCase()}.</p>}
      {page && page !== 'error' && <>
        {!page.items.length && <p className={copy}>{empty}</p>}
        <ul className="divide-y divide-border">
          {page.items.map((item) => <li className="space-y-1 py-3" key={item.id}>{children(item)}</li>)}
        </ul>
        <div className="flex flex-wrap gap-2">
          {trail.length > 1 && <button type="button" className={secondaryButton} onClick={() => {
            setPage(null);
            setTrail(trail.slice(0, -1));
          }}>Previous</button>}
          {page.nextCursor && <button type="button" className={secondaryButton} onClick={() => {
            setPage(null);
            setTrail([...trail, page.nextCursor]);
          }}>Next</button>}
        </div>
      </>}
    </div>
  );
}

export function PatientVisitHistory({ patientId, hospitalId, onSessionChange }: StaffProps & { patientId: string }) {
  const load = useCallback((cursor: string | null, signal: AbortSignal) => patientVisits(hospitalId, patientId, cursor, signal), [hospitalId, patientId]);
  return <div className="border-t border-border pt-4">
    <PagedList label="Visit history" empty="No visits recorded at this hospital." load={load} onSessionChange={onSessionChange}>
      {(visit) => <>
        <p className="break-words font-semibold text-ink">{visit.encounterNumber}</p>
        <p className={copy}>{statuses[visit.status]} · Admitted {dateTime(visit.admittedAt)}</p>
        {visit.dischargedAt && <p className={copy}>Discharged {dateTime(visit.dischargedAt)}</p>}
        <Link className={secondaryButton} href={{ pathname: '/reception/admissions/[admissionId]', params: { admissionId: visit.id } }}>View visit</Link>
      </>}
    </PagedList>
  </div>;
}

export function BedHistory({ admissionId, hospitalId, onSessionChange }: StaffProps & { admissionId: string }) {
  const load = useCallback((cursor: string | null, signal: AbortSignal) => bedHistory(hospitalId, admissionId, cursor, signal), [hospitalId, admissionId]);
  return <div className="border-t border-border pt-4">
    <PagedList label="Bed assignment history" empty="No bed assignments recorded." load={load} onSessionChange={onSessionChange}>
      {(bed) => <>
        <p className="font-semibold text-ink">{bed.wardName} · {bed.bedLabel}</p>
        <p className={copy}>{dateTime(bed.startedAt)} – {bed.endedAt ? dateTime(bed.endedAt) : 'Current'}</p>
      </>}
    </PagedList>
  </div>;
}

export function BedTransfer({ admission, hospitalId, onSessionChange, onTransferred }: StaffProps & {
  admission: Admission;
  onTransferred: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [bed, setBed] = useState<Bed | null>(null);
  const { pending, error, run } = useMutation(onSessionChange);
  const load = useCallback(async (cursor: string | null, signal: AbortSignal) => {
    try {
      return await fetchInventory<Bed>(hospitalId, 'beds/availability?status=AVAILABLE', cursor, signal);
    } catch (failure) {
      if (failure instanceof InventoryError && [401, 409].includes(failure.status))
        throw new ReceptionApiError(failure.status, failure.status === 409 ? 'HOSPITAL_CONTEXT_CHANGED' : undefined);
      throw failure;
    }
  }, [hospitalId]);

  return <div className="space-y-3 border-t border-border pt-4">
    <h3 className="font-bold text-ink">Bed transfer</h3>
    {!open ? <button type="button" className={secondaryButton} onClick={() => setOpen(true)}>Transfer bed</button> :
      <form className="space-y-3" onSubmit={(event) => {
        event.preventDefault();
        if (bed && reason.trim().length >= 3) void run(
          (signal) => transferBed(hospitalId, admission, bed, reason.trim(), signal), onTransferred,
        );
      }}>
        <fieldset className="space-y-3" disabled={pending}>
          <legend className="sr-only">Transfer bed</legend>
          <PagedList label="Available beds" empty="No available beds." load={load} onSessionChange={onSessionChange}>
            {(item) => <label className="flex items-center gap-2 text-sm text-ink">
              <input type="radio" name="targetBed" checked={bed?.id === item.id} onChange={() => setBed(item)} />
              {item.wardName} · {item.label}
            </label>}
          </PagedList>
          {bed && <p className={copy}>Selected bed {bed.wardName} · {bed.label}</p>}
          <label className="block space-y-1 text-sm text-ink">Transfer reason
            <textarea className={input} value={reason} onChange={(event) => setReason(event.target.value)} minLength={3} maxLength={500} required />
          </label>
          <div className="flex flex-wrap gap-2">
            <button className={primaryButton} type="submit" disabled={!bed || reason.trim().length < 3}>Confirm transfer</button>
            <button className={secondaryButton} type="button" onClick={() => {
              setOpen(false);
              setBed(null);
              setReason('');
            }}>Cancel</button>
          </div>
        </fieldset>
        {pending && <p role="status" className={copy}>Saving transfer…</p>}
        {error && <p role="alert" className={copy}>{error}</p>}
      </form>}
  </div>;
}

export function DoctorAdmissionsList({ hospitalId, onSessionChange }: StaffProps) {
  const load = useCallback((cursor: string | null, signal: AbortSignal) => doctorAdmissions(hospitalId, cursor, signal), [hospitalId]);
  return <section className={panel}>
    <PagedList label="Assigned admissions" empty="No admissions in your assigned wards or visits." load={load} onSessionChange={onSessionChange}>
      {(admission) => <>
        <p className="font-semibold text-ink">{admission.patientName}</p>
        <p className={copy}>MRN {admission.mrn} · {statuses[admission.status]}</p>
        <Link className={secondaryButton} href={{ pathname: '/doctor/admissions/[admissionId]', params: { admissionId: admission.id } }}>Open admission</Link>
      </>}
    </PagedList>
  </section>;
}

export function DoctorAdmissionDetails({ admissionId, hospitalId, onSessionChange }: StaffProps & { admissionId?: string }) {
  const [attempt, setAttempt] = useState(0);
  const [notice, setNotice] = useState('');
  const [view, setView] = useState<DoctorRecord | 'missing' | 'error' | null>(null);
  const validId = admissionId && hospitalPatientId.test(admissionId) ? admissionId : null;
  useEffect(() => {
    if (!validId) return;
    const controller = new AbortController();
    getDoctorAdmission(hospitalId, validId, controller.signal).then((admission) => {
      if (!controller.signal.aborted) setView(admission);
    }).catch((error: unknown) => {
      if (controller.signal.aborted) return;
      if (sessionNeedsRestore(error)) onSessionChange();
      else setView(error instanceof ReceptionApiError && error.status === 404 ? 'missing' : 'error');
    });
    return () => controller.abort();
  }, [validId, hospitalId, attempt, onSessionChange]);

  function refresh(message = '') {
    setNotice(message);
    setView(null);
    setAttempt((value) => value + 1);
  }

  return <section className={panel}>
    <Link className={secondaryButton} href="/doctor/admissions">Back to assigned admissions</Link>
    <h2 className="text-2xl font-bold text-ink">Admission and discharge</h2>
    {notice && <p role="status" className={copy}>{notice}</p>}
    {!validId || view === 'missing' ? <p role="status" className={copy}>Admission not found in your assignments.</p>
      : view === 'error' ? <p role="alert" className={copy}>Could not load the admission.</p>
      : !view ? <p role="status" className={copy}>Loading admission…</p>
      : <>
        <div>
          <h3 className="font-bold text-ink">{view.patientName}</h3>
          <p className={copy}>MRN {view.mrn} · {statuses[view.status]}</p>
          <p className={copy}>{[view.wardName, view.bedLabel].filter(Boolean).join(' · ') || 'No current bed assignment'}</p>
          <p className={copy}>Admitted {dateTime(view.admittedAt)}</p>
          {view.dischargedAt && <p className={copy}>Discharged {dateTime(view.dischargedAt)}</p>}
        </div>
        <BedHistory admissionId={view.id} hospitalId={hospitalId} onSessionChange={onSessionChange} />
        <DoctorSummary admission={view} hospitalId={hospitalId} onSessionChange={onSessionChange} onSaved={refresh} />
      </>}
    {validId && <button type="button" className={secondaryButton} onClick={() => refresh()}>Refresh admission</button>}
  </section>;
}

const fields: { name: keyof SummaryFields; label: string; required?: boolean; max: number }[] = [
  { name: 'summaryText', label: 'Treatment summary', required: true, max: 5000 },
  { name: 'diagnosisSummary', label: 'Diagnosis summary', max: 2000 },
  { name: 'dischargeInstructions', label: 'Discharge instructions', required: true, max: 5000 },
  { name: 'followUpInstructions', label: 'Follow-up instructions', max: 2000 },
];

function DoctorSummary({ admission, hospitalId, onSessionChange, onSaved }: StaffProps & { admission: DoctorRecord; onSaved: (notice: string) => void }) {
  const summary = admission.summary;
  const open = admission.status === 'ACTIVE' || admission.status === 'DISCHARGE_PENDING';
  const { pending, error, run } = useMutation(onSessionChange);
  const [reason, setReason] = useState('');
  const [confirmation, setConfirmation] = useState(false);
  const [editing, setEditing] = useState(false);
  const idempotencyKey = useRef<string | null>(null);

  function once(task: (key: string, signal: AbortSignal) => Promise<unknown>, notice: string) {
    const key = idempotencyKey.current ??= crypto.randomUUID();
    void run((signal) => task(key, signal), () => onSaved(notice));
  }

  function saveDraft(event: FormEvent<HTMLFormElement>, draft: DischargeSummary) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const read = (name: keyof SummaryFields) => String(values.get(name) ?? '').trim() || null;
    if (!read('summaryText') || !read('dischargeInstructions')) return;
    void run((signal) => saveSummary(hospitalId, draft, {
      summaryText: read('summaryText'), dischargeInstructions: read('dischargeInstructions'),
      diagnosisSummary: read('diagnosisSummary'), followUpInstructions: read('followUpInstructions'),
    }, signal), () => onSaved('Discharge draft saved.'));
  }

  return <div className="space-y-3 border-t border-border pt-4">
    <h3 className="text-lg font-bold text-ink">Discharge summary</h3>
    {!summary && open && <form className="space-y-3" onSubmit={(event) => {
      event.preventDefault();
      if (reason.trim().length >= 3)
        void run((signal) => createSummary(hospitalId, admission.id, reason.trim(), signal), () => onSaved('Discharge draft created.'));
    }}>
      <label className="block space-y-1 text-sm text-ink">Reason for admission
        <textarea className={input} required minLength={3} maxLength={500} value={reason} onChange={(event) => setReason(event.target.value)} />
      </label>
      <button className={primaryButton} type="submit" disabled={pending || reason.trim().length < 3}>Create discharge draft</button>
    </form>}
    {!summary && !open && <p className={copy}>No discharge summary recorded.</p>}
    {summary && <>
      <p className={copy}>{summary.status === 'SIGNED' ? 'Signed' : summary.status === 'DRAFT' ? 'Draft' : 'Rejected'}</p>
      <p className="whitespace-pre-wrap break-words text-sm text-ink">{summary.reason}</p>
      {editing && summary.status === 'DRAFT' && open ? <form className="space-y-3" onSubmit={(event) => saveDraft(event, summary)}>
        {fields.map(({ name, label, required, max }) => <label key={name} className="block space-y-1 text-sm text-ink">{label}
          <textarea className={input} name={name} defaultValue={summary[name] ?? ''} required={required} minLength={required ? 3 : undefined} maxLength={max} />
        </label>)}
        <div className="flex flex-wrap gap-2">
          <button className={primaryButton} type="submit" disabled={pending}>Save draft</button>
          <button className={secondaryButton} type="button" disabled={pending} onClick={() => setEditing(false)}>Cancel</button>
        </div>
      </form> : <>
        <dl className="space-y-3 text-sm">{fields.filter(({ name }) => summary[name]).map(({ name, label }) => <div key={name}>
          <dt className="font-semibold text-ink">{label}</dt>
          <dd className="whitespace-pre-wrap break-words text-secondary">{summary[name]}</dd>
        </div>)}</dl>
        {summary.status === 'DRAFT' && open && <>
          <button className={secondaryButton} type="button" disabled={pending} onClick={() => {
            setConfirmation(false);
            setEditing(true);
          }}>Edit draft</button>
          {summary.summaryText && summary.dischargeInstructions && <>
            <label className="flex items-center gap-2 text-sm text-ink">
              <input type="checkbox" checked={confirmation} onChange={(event) => setConfirmation(event.target.checked)} />
              I reviewed this summary and its discharge instructions
            </label>
            <button className={primaryButton} type="button" disabled={!confirmation || pending} onClick={() => {
              once((key, signal) => signSummary(hospitalId, summary, key, signal), 'Discharge summary signed.');
            }}>Sign summary</button>
          </>}
        </>}
      </>}
      {summary.status === 'SIGNED' && open && <>
        <label className="flex items-center gap-2 text-sm text-ink">
          <input type="checkbox" checked={confirmation} onChange={(event) => setConfirmation(event.target.checked)} />
          Confirm discharge and release the bed, wristband, and device assignments
        </label>
        <button className={primaryButton} type="button" disabled={!confirmation || pending} onClick={() => {
          once((key, signal) => dischargeAdmission(hospitalId, admission, summary.id, key, signal), 'Patient discharged.');
        }}>Discharge patient</button>
      </>}
      {summary.status === 'SIGNED' && admission.status === 'DISCHARGED' && (
        summary.releasedAt ? <p className={copy}>Released for patient access on {dateTime(summary.releasedAt)}.</p> : <>
          <label className="flex items-center gap-2 text-sm text-ink">
            <input type="checkbox" checked={confirmation} onChange={(event) => setConfirmation(event.target.checked)} />
            I reviewed this signed copy for patient access
          </label>
          <button className={primaryButton} type="button" disabled={!confirmation || pending} onClick={() => {
            void run((signal) => releaseSummary(hospitalId, admission.patientId, summary, signal), () => onSaved('Summary released for patient access.'));
          }}>Release patient copy</button>
        </>
      )}
    </>}
    {pending && <p role="status" className={copy}>Saving…</p>}
    {error && <p role="alert" className={copy}>{error}</p>}
  </div>;
}

export function CleaningBeds({ hospitalId, onSessionChange }: StaffProps) {
  const [attempt, setAttempt] = useState(0);
  const [notice, setNotice] = useState('');
  const { pending, error, run } = useMutation(onSessionChange);
  const load = useCallback((cursor: string | null, signal: AbortSignal) => cleaningBeds(hospitalId, cursor, signal), [hospitalId]);
  function markReady(bed: CleaningBed) {
    setNotice('');
    void run((signal) => markBedReady(hospitalId, bed, signal), () => {
      setNotice(`${bed.label} is ready for assignment.`);
      setAttempt((value) => value + 1);
    });
  }
  return <section className={panel}>
    {notice && <p role="status" className={copy}>{notice}</p>}
    {error && <p role="alert" className={copy}>{error}</p>}
    <PagedList key={attempt} label="Beds awaiting cleaning" empty="No unoccupied beds awaiting cleaning in your assigned wards." load={load} onSessionChange={onSessionChange}>
      {(bed) => <>
        <p className="font-semibold text-ink">{bed.wardName} · {bed.label}</p>
        <button type="button" className={secondaryButton} disabled={pending} onClick={() => markReady(bed)}>Mark {bed.label} ready</button>
      </>}
    </PagedList>
  </section>;
}
