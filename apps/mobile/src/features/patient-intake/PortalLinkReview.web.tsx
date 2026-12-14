import { type FormEvent, useEffect, useRef, useState } from 'react';

import { Icon } from '@/features/home/Icon';
import { primaryButton, secondaryButton, webField } from '@/features/home/styles';
import { type ReviewState, PortalError, issueInvitation, reviewRequest, reviewState, revokeLink } from '@/features/patient/portal-api';

const label = 'block space-y-1 text-sm font-medium text-ink';
const input = webField;
const errors: Record<string, string> = {
  CONTACT_REQUIRED: 'The hospital record needs a verified email.',
  CONTACT_MISMATCH: 'The verified email differs from the one on the hospital record.',
  PORTAL_ACCOUNT_REQUIRED: 'Ask the patient to verify their portal account using the email on file.',
  IDENTITY_REVIEW_REQUIRED: 'The record or email changed since this invitation. Verify the identity again.',
  LINKING_IN_PROGRESS: 'A link or request already exists. Refresh to check its status.',
  VERSION_CONFLICT: 'This record changed. Refresh before trying again.',
  DUPLICATE_LINK: 'An active link exists for this account or record.',
  PORTAL_EMAIL_UNAVAILABLE: 'The invitation could not be sent. Try again when email is available.',
};

export function PortalLinkReview({ hospitalId, patientId, onSessionChange }: {
  hospitalId: string;
  patientId: string;
  onSessionChange: () => void;
}) {
  const [view, setView] = useState<ReviewState | 'hidden' | 'error' | null>(null);
  const [revision, setRevision] = useState(0);
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [revoke, setRevoke] = useState(false);
  const [approvalConfirmed, setApprovalConfirmed] = useState(false);
  const operation = useRef<AbortController | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    reviewState(hospitalId, patientId, controller.signal).then((state) => {
      if (!controller.signal.aborted) setView(state);
    }).catch((failure: unknown) => {
      if (controller.signal.aborted) return;
      if (failure instanceof PortalError && (failure.status === 401 || failure.code === 'HOSPITAL_CONTEXT_CHANGED'))
        onSessionChange();
      else if (failure instanceof PortalError && (failure.code === 'PORTAL_REVIEW_DENIED' || failure.status === 404))
        setView('hidden');
      else setView('error');
    });
    return () => controller.abort();
  }, [hospitalId, patientId, revision, onSessionChange]);
  useEffect(() => () => operation.current?.abort(), []);

  function refresh() {
    setView(null);
    setError('');
    setRevoke(false);
    setApprovalConfirmed(false);
    setRevision((value) => value + 1);
  }

  async function run(action: (signal: AbortSignal) => Promise<unknown>, message: string) {
    if (operation.current) return;
    const controller = new AbortController();
    operation.current = controller;
    setPending(true);
    setError('');
    setNotice('');
    try {
      await action(controller.signal);
      if (!controller.signal.aborted) {
        setNotice(message);
        refresh();
      }
    } catch (failure) {
      if (controller.signal.aborted) return;
      if (failure instanceof PortalError && (failure.status === 401 || failure.code === 'HOSPITAL_CONTEXT_CHANGED'))
        onSessionChange();
      else setError((failure instanceof PortalError && failure.code && errors[failure.code]) || 'Could not save the portal change. Refresh and try again.');
    } finally {
      operation.current = null;
      if (!controller.signal.aborted) setPending(false);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!view || typeof view === 'string') return;
    const form = new FormData(event.currentTarget);
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    const reason = String(form.get('reason') ?? '').trim();
    const evidenceRef = String(form.get('evidenceRef') ?? '').trim();
    if (view.link) {
      const link = view.link;
      if (reason.length >= 3) void run((signal) => revokeLink(hospitalId, patientId, link.id, { expectedVersion: link.version, reason }, signal), 'Patient portal link revoked.');
      return;
    }
    if (view.request) {
      const request = view.request;
      const decision = submitter instanceof HTMLButtonElement && submitter.value === 'REJECT' ? 'REJECT' : 'APPROVE';
      if (reason.length >= 3 && (decision === 'REJECT' || approvalConfirmed)) void run((signal) => reviewRequest(hospitalId, patientId, request.id, {
        expectedVersion: request.version, decision, evidenceRef, reason, identityConfirmed: approvalConfirmed,
      }, signal), decision === 'APPROVE' ? 'Patient portal link approved.' : 'Patient portal link declined.');
      return;
    }
    void run((signal) => issueInvitation(hospitalId, patientId, {
      expectedVersion: view.patient.version, evidenceRef,
      ...(!view.patient.email && { verifiedEmail: String(form.get('verifiedEmail') ?? '').trim() }),
      identityConfirmed: form.has('identityConfirmed'), contactConfirmed: form.has('contactConfirmed'),
    }, signal), 'Hospital invitation sent.');
  }

  if (!view || view === 'hidden') return null;
  return <section className="space-y-4 rounded-2xl border border-border bg-subtle p-4 sm:p-5">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl border border-border bg-surface text-primary"><Icon name="link" /></span>
        <h3 className="text-lg font-semibold tracking-tight text-ink">Patient portal linking</h3>
      </div>
      <button className={secondaryButton} type="button" disabled={pending} onClick={refresh}>Refresh portal status</button>
    </div>
    {notice && <p role="status" className="text-sm text-secondary">{notice}</p>}
    {error && <p role="alert" className="text-sm text-ink">{error}</p>}
    {view === 'error' ? <p role="alert" className="text-sm text-secondary">Could not load portal status.</p> : <>
      {view.link ? <>
        <p className="text-sm text-secondary">The patient’s portal link is active.</p>
        {revoke ? <form className="space-y-3" onSubmit={submit}>
          <label className={label}>Revocation reason
            <textarea className={input} name="reason" required minLength={3} maxLength={500} />
          </label>
          <button className={primaryButton} type="submit" disabled={pending}>Confirm revocation</button>
          <button className={secondaryButton} type="button" disabled={pending} onClick={() => setRevoke(false)}>Cancel</button>
        </form> : <button className={secondaryButton} type="button" disabled={pending} onClick={() => setRevoke(true)}>Revoke portal link</button>}
      </> : view.request ? <form className="space-y-3" onSubmit={submit}>
        <p className="text-sm text-secondary">Pending review for {view.request.email}</p>
        <EvidenceReference />
        <label className={label}>Review reason
          <textarea className={input} name="reason" required minLength={3} maxLength={500} />
        </label>
        <label className="flex items-center gap-2 text-sm text-ink">
          <input type="checkbox" checked={approvalConfirmed} onChange={(event) => setApprovalConfirmed(event.target.checked)} /> I verified that this account belongs to the patient on this record
        </label>
        <div className="flex flex-wrap gap-2">
          <button className={primaryButton} type="submit" value="APPROVE" disabled={pending || !approvalConfirmed}>Approve portal link</button>
          <button className={secondaryButton} type="submit" value="REJECT" disabled={pending}>Decline link request</button>
        </div>
      </form> : view.invitationPending ? <p className="text-sm text-secondary">Invitation sent. Waiting for the patient to submit the code.</p>
        : <form className="space-y-3" onSubmit={submit}>
          {view.patient.email ? <p className="break-all text-sm text-secondary">Email on the hospital record {view.patient.email}</p> :
            <label className={label}>Independently verified patient email
              <input className={input} name="verifiedEmail" type="email" required maxLength={254} />
            </label>}
          <EvidenceReference />
          <label className="flex items-center gap-2 text-sm text-ink">
            <input name="identityConfirmed" type="checkbox" required /> I checked the patient’s identity through the hospital process
          </label>
          <label className="flex items-center gap-2 text-sm text-ink">
            <input name="contactConfirmed" type="checkbox" required /> I independently confirmed that this is the patient’s own email
          </label>
          <button className={primaryButton} type="submit" disabled={pending}>Send hospital invitation</button>
        </form>}
    </>}
  </section>;
}

function EvidenceReference() {
  return <label className={label}>Identity check reference
    <input className={input} name="evidenceRef" required pattern="[A-Za-z0-9_\\-]{3,80}" />
    <span className="block text-xs text-secondary">Use the hospital’s reference for the identity check.</span>
  </label>;
}
