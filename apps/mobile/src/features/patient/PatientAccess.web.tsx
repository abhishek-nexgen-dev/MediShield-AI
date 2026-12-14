import { Link } from 'expo-router';
import { type FormEvent, useEffect, useRef, useState } from 'react';
import { z } from 'zod';

import { PublicLayout } from '@/components/layout/PublicLayout';
import { primaryButton, secondaryButton } from '@/features/home/styles';

import {
  type LinkRequest, type PortalAccount, type VerifiedRecord, PortalError,
  acceptInvitation, linkRequests, loginPatient, readLink, restorePortal, signOutPortal, startSignup, verifySignup,
} from './portal-api';

type Mode = 'login' | 'signup' | 'verify';
const email = z.string().trim().max(254).email();
const loginFields = z.object({ email, password: z.string().min(1).max(128) });
const code = z.string().trim().regex(/^[A-Za-z0-9_-]{43}$/, 'Enter the full code from your email.');
const verifyFields = z.object({
  token: code,
  password: z.string().min(12, 'Use at least 12 characters.').max(128),
  confirmPassword: z.string(),
}).refine((value) => value.password === value.confirmPassword, { path: ['confirmPassword'], message: 'Passwords must match.' });
const input = 'block w-full rounded-xl border border-control bg-surface px-3 py-2.5 text-ink';
const label = 'block space-y-1 text-sm font-medium text-ink';
const errors: Record<string, string> = {
  INVALID_CREDENTIALS: 'Check your email and password.',
  NO_ACTIVE_ROLE_CONTEXT: 'Sign in with a verified patient account.',
  CHALLENGE_EXPIRED: 'This verification code has expired or has already been used. Request another code if you need one.',
  INVITATION_EXPIRED: 'This invitation is invalid or has expired. Ask the hospital for a new invitation.',
  RECIPIENT_MISMATCH: 'Sign in with the verified patient email that received the invitation.',
  PORTAL_EMAIL_UNAVAILABLE: 'Patient portal email is temporarily unavailable.',
  RATE_LIMITED: 'Too many requests. Try again in 15 minutes.',
  LINK_NOT_FOUND: 'This linked record is unavailable.',
};

function explain(failure: unknown) {
  return (failure instanceof PortalError && failure.code && errors[failure.code])
    || 'Could not complete the request. Try again.';
}

const requestLabels = { PENDING: 'Pending hospital review', APPROVED: 'Approved', REJECTED: 'Declined', REVOKED: 'Revoked' };

export function PatientAccess() {
  const [account, setAccount] = useState<PortalAccount | null>(null);
  const [mode, setMode] = useState<Mode>('login');
  const [checking, setChecking] = useState(true);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [requests, setRequests] = useState<LinkRequest[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [record, setRecord] = useState<VerifiedRecord | null>(null);
  const [emailAddress, setEmailAddress] = useState('');
  const operation = useRef<AbortController | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    restorePortal(controller.signal).then(async (session) => {
      if (controller.signal.aborted) return;
      setAccount(session);
      const page = await linkRequests(null, controller.signal);
      if (!controller.signal.aborted) {
        setRequests(page.items);
        setCursor(page.nextCursor);
      }
    }).catch((failure: unknown) => {
      if (!controller.signal.aborted && !(failure instanceof PortalError && failure.status === 401)) setError(explain(failure));
    }).finally(() => {
      if (!controller.signal.aborted) setChecking(false);
    });
    return () => {
      controller.abort();
      operation.current?.abort();
    };
  }, []);

  async function reload(signal: AbortSignal) {
    const session = await restorePortal(signal);
    if (signal.aborted) return;
    setAccount(session);
    setRecord(null);
    const page = await linkRequests(null, signal);
    if (!signal.aborted) {
      setRequests(page.items);
      setCursor(page.nextCursor);
    }
  }

  async function run(action: (signal: AbortSignal) => Promise<void>) {
    if (operation.current) return;
    const controller = new AbortController();
    operation.current = controller;
    setPending(true);
    setError('');
    setNotice('');
    try {
      await action(controller.signal);
    } catch (failure) {
      if (!controller.signal.aborted) {
        if (account && failure instanceof PortalError && failure.status === 401) {
          clearSession();
          setError('Your patient session ended. Sign in again.');
        } else setError(explain(failure));
      }
    } finally {
      operation.current = null;
      if (!controller.signal.aborted) setPending(false);
    }
  }

  function clearSession() {
    setAccount(null);
    setRecord(null);
    setRequests([]);
    setCursor(null);
    setMode('login');
  }

  function changeMode(next: Mode) {
    setMode(next);
    setError('');
    setNotice('');
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    if (mode === 'signup') {
      const result = email.safeParse(fields.email);
      if (!result.success) return setError('Enter a valid email address.');
      void run(async (signal) => {
        await startSignup(result.data, signal);
        if (signal.aborted) return;
        setEmailAddress(result.data);
        setMode('verify');
        setNotice('If this address can register, a verification code will arrive by email.');
      });
    } else if (mode === 'verify') {
      const result = verifyFields.safeParse(fields);
      if (!result.success) return setError(result.error.issues[0].message);
      void run(async (signal) => {
        await verifySignup(result.data, signal);
        if (signal.aborted) return;
        setMode('login');
        setNotice('Email verified. Sign in with your new password.');
      });
    } else {
      const result = loginFields.safeParse(fields);
      if (!result.success) return setError('Enter your email and password.');
      void run(async (signal) => {
        await loginPatient(result.data, signal);
        await reload(signal);
      });
    }
  }

  function redeem(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const result = code.safeParse(new FormData(form).get('invitation'));
    if (!result.success) return setError('Enter the full hospital invitation code from your email.');
    void run(async (signal) => {
      await acceptInvitation(result.data, signal);
      await reload(signal);
      if (signal.aborted) return;
      form.reset();
      setNotice('Link request received. Your hospital will review it.');
    });
  }

  const heading = account ? 'Your patient account' : mode === 'signup' ? 'Create a patient account' : mode === 'verify' ? 'Verify your email' : 'Patient sign in';

  return <PublicLayout title="Patient account | MediShield AI" description="Verify your account and link your hospital records">
    <main className="mx-auto w-full max-w-2xl flex-1 px-5 py-12 sm:px-10">
      <section className="space-y-5 rounded-3xl border border-border bg-surface p-5 sm:p-8">
        <h1 className="text-3xl font-bold text-ink">{heading}</h1>
        {checking ? <p role="status" className="text-sm text-secondary">Checking your patient session…</p>
          : !account ? <>
            <form key={mode} className="space-y-4" onSubmit={submit}>
              {mode !== 'verify' && <label className={label}>Email address
                <input className={input} name="email" defaultValue={emailAddress} type="email" autoComplete="email" required maxLength={254} />
              </label>}
              {mode === 'verify' && <>
                <p className="text-sm text-secondary">Enter the code sent to your email, then choose your password.</p>
                <label className={label}>Verification code
                  <input className={input} name="token" autoComplete="one-time-code" spellCheck={false} required />
                </label>
              </>}
              {mode !== 'signup' && <label className={label}>{mode === 'verify' ? 'New password' : 'Password'}
                <input className={input} name="password" type="password" autoComplete={mode === 'verify' ? 'new-password' : 'current-password'} required maxLength={128} minLength={mode === 'verify' ? 12 : undefined} />
              </label>}
              {mode === 'verify' && <label className={label}>Confirm password
                <input className={input} name="confirmPassword" type="password" autoComplete="new-password" required maxLength={128} />
              </label>}
              <button className={primaryButton} type="submit" disabled={pending}>
                {mode === 'signup' ? 'Send verification code' : mode === 'verify' ? 'Verify and create account' : 'Sign in'}
              </button>
            </form>
            <div className="flex flex-wrap gap-2">
              {mode !== 'login' && <button className={secondaryButton} type="button" disabled={pending} onClick={() => changeMode('login')}>Back to sign in</button>}
              {mode !== 'signup' && <button className={secondaryButton} type="button" disabled={pending} onClick={() => changeMode('signup')}>{mode === 'verify' ? 'Request a new code' : 'Create account'}</button>}
              {mode === 'login' && <button className={secondaryButton} type="button" disabled={pending} onClick={() => changeMode('verify')}>I already have a verification code</button>}
              <Link className={secondaryButton} href="/patient/dashboard">Explore the demo</Link>
            </div>
          </> : <>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="break-all text-sm text-secondary">{account.email}</p>
              <button className={secondaryButton} type="button" disabled={pending} onClick={() => {
                void run(async (signal) => {
                  await signOutPortal(signal);
                  if (!signal.aborted) clearSession();
                });
              }}>Sign out</button>
            </div>
            <div className="space-y-2 border-t border-border pt-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-xl font-bold text-ink">Linked hospital records</h2>
                <button className={secondaryButton} type="button" disabled={pending} onClick={() => { void run(reload); }}>Refresh links</button>
              </div>
              {!account.links.length && <p className="text-sm text-secondary">No hospital records are linked yet. Ask your hospital for an invitation.</p>}
              <ul className="divide-y divide-border">
                {account.links.map((link) => <li className="flex flex-wrap items-center justify-between gap-2 py-3" key={link.id}>
                  <p className="font-semibold text-ink">{link.hospitalName}</p>
                  <button className={secondaryButton} type="button" disabled={pending} onClick={() => {
                    setRecord(null);
                    void run(async (signal) => {
                      const linked = await readLink(link.id, signal);
                      if (!signal.aborted) setRecord(linked);
                    });
                  }}>View verified link</button>
                </li>)}
              </ul>
              {record && <div className="rounded-xl border border-border p-4">
                <h3 className="font-bold text-ink">{record.displayName}</h3>
                <p className="text-sm text-secondary">{record.hospitalName} · Verified {new Date(record.verifiedAt).toLocaleDateString()}</p>
              </div>}
            </div>
            <form className="space-y-3 border-t border-border pt-4" onSubmit={redeem}>
              <h2 className="text-xl font-bold text-ink">Link a hospital record</h2>
              <label className={label}>Hospital invitation code
                <input className={input} name="invitation" spellCheck={false} required />
              </label>
              <button className={primaryButton} type="submit" disabled={pending}>Submit link request</button>
            </form>
            {requests.length > 0 && <div className="space-y-2 border-t border-border pt-4">
              <h2 className="text-xl font-bold text-ink">Link requests</h2>
              <ul className="divide-y divide-border">
                {requests.map((request) => <li className="py-2 text-sm text-secondary" key={request.id}>
                  <span className="font-semibold text-ink">{request.hospitalName}</span> · {requestLabels[request.status]}
                </li>)}
              </ul>
              {cursor && <button className={secondaryButton} type="button" disabled={pending} onClick={() => {
                void run(async (signal) => {
                  const page = await linkRequests(cursor, signal);
                  if (!signal.aborted) {
                    setRequests((prior) => [...prior, ...page.items]);
                    setCursor(page.nextCursor);
                  }
                });
              }}>More requests</button>}
            </div>}
          </>}
        {pending && <p role="status" className="text-sm text-secondary">Working…</p>}
        {notice && <p role="status" className="text-sm text-secondary">{notice}</p>}
        {error && <p role="alert" className="text-sm text-ink">{error}</p>}
      </section>
    </main>
  </PublicLayout>;
}
