import { useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';

import { PublicLink } from '@/components/layout/PublicLink';
import { primaryButton, secondaryButton } from '@/features/home/styles';

import { applicationsPath, platformApi, usePlatform } from './PlatformLayout';
import { PlatformSignIn } from './PlatformLogin';
import { applicationStatuses, isReviewable, PlatformApiError, reviewDecisions, type ApplicationDetails, type ReviewDecision, type ReviewResult } from './platformApi';
import { control, DetailsSection, DisplayDate, PageHeading, panel, StatusLabel, usePlatformResource } from './ui';

const decisionEffects: Record<ReviewDecision, string> = {
  UNDER_REVIEW: 'The application will be marked under review.',
  NEEDS_CHANGES: 'The application will be marked as needing changes.',
  APPROVED: 'Approval activates the hospital and its administrator. The service attempts to email the applicant.',
  REJECTED: 'Rejection closes the application. The service attempts to email the applicant with the reason.',
};

export function PlatformApplication() {
  const { applicationId } = useLocalSearchParams<{ applicationId: string }>();
  const { session } = usePlatform();
  if (!session) return <PlatformSignIn />;
  return <ApplicationPage token={session.accessToken} applicationId={applicationId} />;
}

function ApplicationPage({ token, applicationId }: { token: string; applicationId: string }) {
  const load = useCallback((signal: AbortSignal) => platformApi.detail(token, applicationId, signal), [applicationId, token]);
  const { active, reload } = usePlatformResource(load);

  return (
    <div className="grid gap-5">
      <PublicLink href={applicationsPath} className="w-fit text-sm font-semibold text-primary">← Back to applications</PublicLink>
      {active.kind === 'loading' ? <h1 className="text-lg font-semibold" role="status">Loading application…</h1> : null}
      {active.kind === 'error' ? (
        <div className={`${panel} grid justify-items-start gap-3 p-5`}>
          <h1 className="text-xl font-semibold">Application unavailable</h1>
          <p role="alert" className="text-sm text-secondary">{active.error instanceof PlatformApiError && [404, 422].includes(active.error.status) ? 'This application could not be found.' : 'Couldn’t load this application. Refresh to try again.'}</p>
          <button type="button" className={secondaryButton} onClick={reload}>Refresh application</button>
        </div>
      ) : null}
      {active.kind === 'ready' ? <ApplicationReview key={`${active.data.id}:${active.data.version}`} record={active.data} token={token} refresh={reload} /> : null}
    </div>
  );
}

function ApplicationReview({ record, token, refresh }: { record: ApplicationDetails; token: string; refresh: () => void }) {
  const { handleAccessError } = usePlatform();
  const [decision, setDecision] = useState<ReviewDecision | ''>('');
  const [reason, setReason] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [saving, setSaving] = useState(false);
  const [outcome, setOutcome] = useState<ReviewResult>();
  const [failure, setFailure] = useState<{ message: string; needsRefresh?: boolean }>();
  const pending = useRef<AbortController | null>(null);
  const recordStatus = outcome?.application.status ?? record.status;
  const version = outcome?.application.version ?? record.version;
  const applicant = record.applicant;
  const notification = recordStatus === 'PROVISIONED' || recordStatus === 'REJECTED' ? outcome?.emailNotification : undefined;

  useEffect(() => () => pending.current?.abort(), []);

  function confirm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!decision || reason.trim().length < 3 || reason.trim().length > 1000) {
      setFailure({ message: 'Choose a decision and enter a reason of 3 to 1,000 characters.' });
      return;
    }
    setFailure(undefined);
    setConfirming(true);
  }

  async function save() {
    if (!decision || pending.current) return;
    const controller = new AbortController();
    pending.current = controller;
    setSaving(true);
    setFailure(undefined);
    try {
      const result = await platformApi.review(token, record.id, { decision, reason, expectedVersion: version }, controller.signal);
      if (controller.signal.aborted) return;
      setOutcome(result);
      setDecision('');
      setReason('');
      setConfirming(false);
    } catch (error) {
      if (controller.signal.aborted || handleAccessError(error)) return;
      setConfirming(false);
      if (error instanceof PlatformApiError && [404, 409].includes(error.status)) {
        setFailure({ message: 'The application changed since you opened it. Refresh and review its current state.', needsRefresh: true });
      } else if (error instanceof PlatformApiError && error.status === 422) {
        setFailure({ message: 'The service rejected this review. Check the decision and reason.' });
      } else {
        setFailure({ message: 'Couldn’t confirm that the review was saved. Refresh the application before trying again.', needsRefresh: true });
      }
    } finally {
      pending.current = null;
      if (!controller.signal.aborted) setSaving(false);
    }
  }

  return (
    <>
      <PageHeading title={record.display_name || record.legal_name} description="Application details and decision">
        <StatusLabel status={recordStatus} />
      </PageHeading>
      <dl className={`${panel} grid gap-4 p-4 text-sm sm:grid-cols-[minmax(0,2fr)_auto_auto_auto] sm:gap-6 sm:p-5`}>
        <div><dt className="font-semibold text-secondary">Application ID</dt><dd className="mt-1 break-all">{record.id}</dd></div>
        <div><dt className="font-semibold text-secondary">Version</dt><dd className="mt-1 tabular-nums">{version}</dd></div>
        <div><dt className="font-semibold text-secondary">Submitted</dt><dd className="mt-1"><DisplayDate value={record.submitted_at} /></dd></div>
        <div><dt className="font-semibold text-secondary">Decided</dt><dd className="mt-1"><DisplayDate value={outcome?.application.decided_at ?? record.decided_at} /></dd></div>
      </dl>
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(19rem,0.75fr)]">
        <div className="grid min-w-0 gap-5">
          <DetailsSection title="Hospital details" fields={[
            ['Legal name', record.legal_name], ['Display name', record.display_name], ['Registration number', record.business_reference], ['Registration authority', record.registration_authority],
            ['Address', [record.address_line1, record.address_line2].filter(Boolean).join(', ')], ['Postal code', record.postal_code],
            ['City', record.city], ['State or region', record.state], ['Country code', record.country_code], ['Time zone', record.timezone],
            ['Created', <DisplayDate key="created" value={record.created_at} />],
          ]} />
          <DetailsSection title="Admin contact" fields={[
            ['Contact name', record.contact_name], ['Contact email', record.contact_email], ['Phone', record.contact_phone], ['Requested role', record.requested_role],
          ]} />
          {applicant ? (
            <DetailsSection title="Applicant account" fields={[
              ['Applicant ID', <span key="applicant-id" className="break-all">{applicant.id}</span>], ['Display name', applicant.displayName],
              ['Email', applicant.email], ['Account status', <StatusLabel key="account-status" status={outcome?.applicantStatus ?? applicant.status} />],
              ['Requested role', applicant.requestedRole],
            ]} />
          ) : (
            <section className={`${panel} p-4 sm:p-5`}>
              <h2 className="text-base font-semibold">Applicant account</h2>
              <p className="mt-2 text-sm text-secondary">Applicant account details are unavailable.</p>
            </section>
          )}
        </div>
        <section aria-labelledby="review-heading" className={`${panel} min-w-0 overflow-hidden`}>
          <h2 id="review-heading" className="border-b border-border bg-subtle px-4 py-3.5 text-base font-semibold sm:px-5">Review application</h2>
          <div className="px-4 pb-4 sm:px-5 sm:pb-5">
            {outcome ? (
              <div role="status" className="mt-3 grid gap-1 rounded-lg bg-accent px-3 py-2 text-sm text-on-accent">
                <p>Review saved. Status is {applicationStatuses[recordStatus] ?? recordStatus}.</p>
                {outcome.hospital ? <p>Hospital code {outcome.hospital.code}</p> : null}
                {notification ? <p>{notification.sent ? 'The service sent the applicant email.' : 'The service could not send the applicant email.'}</p> : null}
              </div>
            ) : null}
            {failure ? <p role="alert" className="mt-3 text-sm text-red-700 dark:text-red-300">{failure.message}</p> : null}
            {failure?.needsRefresh ? (
              <button type="button" className={`${secondaryButton} mt-4`} onClick={refresh}>Refresh application</button>
            ) : !isReviewable(recordStatus) ? (
              <p className="mt-3 text-sm text-secondary">This application is closed to further review.</p>
            ) : confirming && decision ? (
              <div className="mt-4 grid gap-3 rounded-xl border border-border bg-canvas p-3.5 sm:p-4">
                <p className="font-semibold">{reviewDecisions[decision]}?</p>
                <p className="text-sm text-secondary">{decisionEffects[decision]}</p>
                <p className="whitespace-pre-wrap break-words rounded-lg bg-subtle p-3 text-sm">{reason.trim()}</p>
                <div className="flex flex-wrap gap-2">
                  <button type="button" className={`${secondaryButton} disabled:opacity-50`} onClick={() => setConfirming(false)} disabled={saving}>Back to edit</button>
                  <button type="button" className={`${primaryButton} disabled:opacity-50`} onClick={save} disabled={saving}>{saving ? 'Saving…' : 'Confirm decision'}</button>
                </div>
              </div>
            ) : (
              <form onSubmit={confirm} className="mt-4 grid gap-4">
                <div className="grid gap-1.5 text-sm font-semibold">
                  <label htmlFor="review-decision">Decision</label>
                  <select id="review-decision" className={control} required value={decision} onChange={(event) => setDecision(event.target.value as ReviewDecision | '')}>
                    <option value="">Select a decision</option>
                    {Object.entries(reviewDecisions).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                  </select>
                </div>
                <div className="grid gap-1.5 text-sm font-semibold">
                  <label htmlFor="review-reason">Review reason</label>
                  <textarea id="review-reason" className={`${control} min-h-24 resize-y`} aria-describedby="review-reason-hint" required minLength={3} maxLength={1000} value={reason} onChange={(event) => setReason(event.target.value)} />
                  <p id="review-reason-hint" className="text-xs font-normal text-secondary">{decision ? decisionEffects[decision] : 'Enter a reason between 3 and 1,000 characters.'}</p>
                </div>
                <button type="submit" className={`${primaryButton} justify-self-start`}>Review decision</button>
              </form>
            )}
          </div>
        </section>
      </div>
    </>
  );
}
