import { type FormEvent, useEffect, useRef, useState } from 'react';

import { apiOrigin } from '@/constants/api';
import { primaryButton, secondaryButton } from '@/features/home/styles';

import { ReceptionApiError, sessionNeedsRestore } from './reception-api';

type MessageKind = 'NOTIFICATION' | 'REMINDER';
type Message = {
  id: string;
  kind: MessageKind;
  scheduledAt: string;
  status: 'QUEUED' | 'RUNNING' | 'COMPLETED' | 'FAILED' | 'DEAD_LETTER' | 'CANCELLED';
  errorCode?: string;
  providerRequestId?: string | null;
};
type Settings = { enabled: boolean; supportedMobile: boolean; optedIn: boolean; messages: Message[] };
const statusLabels: Record<Message['status'], string> = {
  QUEUED: 'Queued',
  RUNNING: 'Sending',
  COMPLETED: 'Accepted by Fast2SMS',
  FAILED: 'Failed',
  DEAD_LETTER: 'Failed',
  CANCELLED: 'Cancelled',
};
const errors: Record<string, string> = {
  WHATSAPP_CONSENT_REQUIRED: 'Record the patient’s opt-in for the current number before queuing a message.',
  MESSAGE_ALREADY_STARTED: 'Dispatch has already started. Refresh to check its status.',
  REMINDER_TIME_PAST: 'Choose a future time for the reminder.',
  WHATSAPP_DISABLED: 'WhatsApp delivery is disabled.',
};

export function PatientWhatsApp({ hospitalId, patientId, onSessionChange }: {
  hospitalId: string;
  patientId: string;
  onSessionChange: () => void;
}) {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState('');
  const [consentConfirmed, setConsentConfirmed] = useState(false);
  const [reminder, setReminder] = useState('');
  const mutation = useRef<AbortController | null>(null);
  const submission = useRef<{ payload: string; key: string } | null>(null);
  const path = `${apiOrigin}/api/v1/patients/${encodeURIComponent(patientId)}/whatsapp`;

  useEffect(() => {
    const controller = new AbortController();
    request<Settings>(path, hospitalId, controller.signal).then((data) => {
      if (!controller.signal.aborted) setSettings(data);
    }).catch((error: unknown) => {
      if (controller.signal.aborted) return;
      if (sessionNeedsRestore(error)) onSessionChange();
      else setMessage('Could not load WhatsApp settings.');
    });
    return () => controller.abort();
  }, [path, hospitalId, attempt, onSessionChange]);

  useEffect(() => () => mutation.current?.abort(), []);

  function refresh() {
    setMessage('');
    setAttempt((current) => current + 1);
  }

  async function change(tail: string, options: RequestInit, onSuccess?: () => void) {
    if (mutation.current) return;
    const controller = new AbortController();
    mutation.current = controller;
    setMessage('');
    setPending(true);
    try {
      await request(path + tail, hospitalId, controller.signal, options);
      if (!controller.signal.aborted) {
        onSuccess?.();
        refresh();
      }
    } catch (error) {
      if (controller.signal.aborted) return;
      if (sessionNeedsRestore(error)) onSessionChange();
      else {
        const code = error instanceof ReceptionApiError ? error.code : undefined;
        setMessage((code && errors[code]) || 'Could not save the WhatsApp request. Refresh or retry.');
      }
    } finally {
      mutation.current = null;
      if (!controller.signal.aborted) setPending(false);
    }
  }

  function consent(granted: boolean) {
    void change('/consent', { method: 'PUT', body: JSON.stringify({ granted }) }, () => setConsentConfirmed(false));
  }

  function queue(kind: MessageKind, event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    if (mutation.current) return;
    const date = new Date(reminder);
    if (kind === 'REMINDER' && !(date.getTime() > Date.now())) {
      setMessage('Choose a future time for the reminder.');
      return;
    }
    const body = JSON.stringify({ kind, ...(kind === 'REMINDER' && { scheduledAt: date.toISOString() }) });
    if (submission.current?.payload !== body) {
      submission.current = { payload: body, key: globalThis.crypto.randomUUID() };
    }
    void change('/messages', { method: 'POST', body, headers: { 'Idempotency-Key': submission.current.key } }, () => {
      submission.current = null;
      if (kind === 'REMINDER') setReminder('');
    });
  }

  return (
    <section aria-labelledby="patient-whatsapp-heading" className="space-y-3 border-t border-border pt-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 id="patient-whatsapp-heading" className="font-bold text-ink">WhatsApp notifications</h3>
        <button className={secondaryButton} type="button" disabled={pending} onClick={refresh}>Refresh WhatsApp</button>
      </div>
      {!settings && !message && <p role="status" className="text-sm text-secondary">Loading WhatsApp settings…</p>}
      {message && <p role="alert" className="text-sm text-secondary">{message}</p>}
      {settings && (
        <>
          {!settings.enabled && <p className="text-sm text-secondary">WhatsApp delivery is disabled.</p>}
          {settings.enabled && !settings.supportedMobile && <p className="text-sm text-secondary">An Indian mobile number is required on the patient record.</p>}
          {settings.optedIn ? (
            <div className="flex flex-wrap items-center gap-3">
              <p className="text-sm text-secondary">Patient opted in for the current mobile number.</p>
              <button className={secondaryButton} type="button" disabled={pending} onClick={() => consent(false)}>Revoke WhatsApp opt-in</button>
            </div>
          ) : settings.enabled && settings.supportedMobile && (
            <div className="space-y-2">
              <label className="flex items-center gap-2 text-sm text-ink">
                <input type="checkbox" checked={consentConfirmed} disabled={pending} onChange={(event) => setConsentConfirmed(event.target.checked)} />
                The patient agreed to receive WhatsApp updates and reminders on the number on file.
              </label>
              <button className={secondaryButton} type="button" disabled={pending || !consentConfirmed} onClick={() => consent(true)}>Record WhatsApp opt-in</button>
            </div>
          )}
          {settings.enabled && settings.optedIn && (
            <div className="space-y-3">
              <button className={primaryButton} type="button" disabled={pending} onClick={() => queue('NOTIFICATION')}>Queue notification</button>
              <form className="flex flex-wrap items-end gap-2" onSubmit={(event) => queue('REMINDER', event)}>
                <label className="block text-sm font-semibold text-ink">
                  Reminder time (local)
                  <input type="datetime-local" value={reminder} required disabled={pending}
                    onChange={(event) => setReminder(event.target.value)}
                    className="mt-1 block min-h-11 rounded-lg border border-control bg-surface px-3 text-ink" />
                </label>
                <button className={primaryButton} type="submit" disabled={pending}>Queue reminder</button>
              </form>
            </div>
          )}
          {settings.messages.length > 0 && <ul className="divide-y divide-border">
            {settings.messages.map((item) => (
              <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                <span className="text-secondary">
                  {item.kind === 'REMINDER' ? 'Reminder' : 'Notification'} · {new Date(item.scheduledAt).toLocaleString()} · {item.errorCode === 'DISPATCH_UNCONFIRMED' ? 'Outcome unconfirmed' : statusLabels[item.status]}
                  {item.providerRequestId && <span className="block text-xs">Fast2SMS reference {item.providerRequestId}</span>}
                </span>
                {item.status === 'QUEUED' && (
                  <button className={secondaryButton} type="button" disabled={pending}
                    onClick={() => { void change(`/messages/${item.id}`, { method: 'DELETE' }); }}>Cancel message</button>
                )}
              </li>
            ))}
          </ul>}
        </>
      )}
    </section>
  );
}

async function request<T>(url: string, hospitalId: string, signal: AbortSignal, options?: RequestInit) {
  const response = await fetch(url, {
    ...options,
    signal,
    credentials: 'include',
    cache: 'no-store',
    headers: {
      'X-Hospital-Context': hospitalId,
      ...(options?.body && { 'Content-Type': 'application/json' }),
      ...options?.headers,
    },
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok) throw new ReceptionApiError(response.status, payload?.error?.code);
  if (payload?.data?.hospitalId !== hospitalId) throw new ReceptionApiError(409, 'HOSPITAL_CONTEXT_CHANGED');
  return payload.data as T;
}
