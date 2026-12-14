import { type FormEvent, useEffect, useRef, useState } from 'react';
import { z } from 'zod';

import { AccessFrame } from '@/components/layout/AccessFrame.web';
import { PublicLayout } from '@/components/layout/PublicLayout';
import { PublicLink } from '@/components/layout/PublicLink';
import { Icon } from '@/features/home/Icon';
import { pageTitle, primaryButton, secondaryButton, surfaceCard, webField } from '@/features/home/styles';

import { ArrowRight } from './icons';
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
const label = 'grid gap-1.5 text-sm font-semibold text-ink';
const textAction = 'inline-flex min-h-11 items-center rounded-md bg-transparent px-1 text-sm font-semibold text-primary underline-offset-4 hover:underline disabled:opacity-60';
const patientPhoto = {
  source: require('@/assets/images/patient-consultation.webp'),
  title: 'Your hospital records',
  description: 'A hospital invitation and identity review connect your account to the right record.',
};
const accessCopy: Record<Mode, { title: string; description: string; action: string }> = {
  login: { title: 'Patient sign in', description: 'Sign in to view your hospital links and track link requests.', action: 'Sign in' },
  signup: { title: 'Create a patient account', description: 'Start with your email address to receive a verification code.', action: 'Send verification code' },
  verify: { title: 'Verify your email', description: 'Enter the code sent to your email, then choose your password.', action: 'Verify and create account' },
};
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
const requestColors = {
  PENDING: 'bg-[light-dark(#fff5df,#3c2b14)] text-[color:light-dark(#75460f,#f8d493)]',
  APPROVED: 'bg-accent text-on-accent',
  REJECTED: 'bg-subtle text-secondary',
  REVOKED: 'bg-subtle text-secondary',
};

function Feedback({ pending, notice, error }: { pending: boolean; notice: string; error: string }) {
  return (
    <>
      {pending && <p role="status" className="text-sm text-secondary">Working…</p>}
      {notice && <p role="status" className="rounded-xl border border-border bg-accent px-4 py-3 text-sm leading-6 text-on-accent">{notice}</p>}
      {error && <p role="alert" className="rounded-xl border border-[light-dark(#e4b4b6,#7a474c)] bg-[light-dark(#fff3f3,#3a2529)] px-4 py-3 text-sm leading-6 text-[color:light-dark(#80202b,#f8c6cc)]">{error}</p>}
    </>
  );
}

function PasswordField({ mode, confirm = false }: { mode: Mode; confirm?: boolean }) {
  const [visible, setVisible] = useState(false);
  const name = confirm ? 'confirmPassword' : 'password';
  const title = confirm ? 'Confirm password' : mode === 'verify' ? 'New password' : 'Password';

  return (
    <div className="grid gap-1.5">
      <label className={label} htmlFor={name}>{title}</label>
      <div className="relative">
        <input id={name} className={`${webField} pr-[4.5rem]`} name={name} type={visible ? 'text' : 'password'}
          autoComplete={mode === 'verify' ? 'new-password' : 'current-password'} required maxLength={128}
          minLength={mode === 'verify' ? 12 : undefined} />
        <button className="absolute right-1 top-1 inline-flex min-h-10 items-center rounded-lg bg-transparent px-3 text-sm font-semibold text-primary hover:bg-subtle"
          type="button" aria-label={`${visible ? 'Hide' : 'Show'} ${title.toLowerCase()}`} onClick={() => setVisible(!visible)}>
          {visible ? 'Hide' : 'Show'}
        </button>
      </div>
    </div>
  );
}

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

  const copy = accessCopy[mode];

  return (
    <PublicLayout title="Patient account | MediShield AI" description="Verify your account and link your hospital records">
      <div className="mx-auto w-full px-4 py-7 sm:px-7 sm:py-10 lg:py-14">
        {checking || !account ? (
          <AccessFrame title={copy.title} description={copy.description} photo={patientPhoto} icon="shield">
            {checking ? <p role="status" className="text-sm text-secondary">Checking your patient session…</p> : (
              <div className="grid gap-5">
                {mode !== 'verify' && (
                  <div className="grid grid-cols-2 gap-1 rounded-xl border border-border bg-subtle p-1" role="group" aria-label="Patient account access">
                    {(['login', 'signup'] as const).map((option) => {
                      const title = option === 'login' ? 'Sign in' : 'Create account';
                      return mode === option ? (
                        <span key={option} aria-current="true" className="grid min-h-11 place-items-center rounded-lg border border-border bg-surface px-2 text-sm font-semibold text-ink shadow-sm">{title}</span>
                      ) : (
                        <button key={option} type="button" onClick={() => changeMode(option)} disabled={pending}
                          className="min-h-11 rounded-lg bg-transparent px-2 text-sm font-semibold text-secondary hover:text-ink disabled:opacity-60">{title}</button>
                      );
                    })}
                  </div>
                )}
                <form key={mode} className="grid gap-4" onSubmit={submit}>
                  {mode !== 'verify' && <label className={label}>Email address
                    <input className={webField} name="email" defaultValue={emailAddress} type="email" autoComplete="email" placeholder="you@example.com" required maxLength={254} />
                  </label>}
                  {mode === 'verify' && <label className={label}>Verification code
                    <input className={webField} name="token" autoComplete="one-time-code" spellCheck={false} required />
                  </label>}
                  {mode !== 'signup' && <PasswordField mode={mode} />}
                  {mode === 'verify' && <PasswordField mode={mode} confirm />}
                  <Feedback pending={pending} notice={notice} error={error} />
                  <button className={`${primaryButton} min-h-12 justify-between px-4 text-base`} type="submit" disabled={pending}>
                    {copy.action} <ArrowRight size={18} aria-hidden />
                  </button>
                </form>
                <div className="flex flex-wrap justify-between gap-x-4 gap-y-0 border-t border-border pt-2">
                  {mode === 'verify' ? (
                    <>
                      <button className={textAction} type="button" disabled={pending} onClick={() => changeMode('login')}>Back to sign in</button>
                      <button className={textAction} type="button" disabled={pending} onClick={() => changeMode('signup')}>Request a new code</button>
                    </>
                  ) : (
                    <button className={textAction} type="button" disabled={pending} onClick={() => changeMode('verify')}>I already have a verification code</button>
                  )}
                  <PublicLink className={textAction} href="/patient/dashboard">Explore the demo</PublicLink>
                </div>
              </div>
            )}
          </AccessFrame>
        ) : (
          <div className="mx-auto grid w-full max-w-[70rem] gap-5">
            <header className={`${surfaceCard} flex flex-wrap items-center justify-between gap-4 p-5 sm:p-7`}>
              <div className="flex min-w-0 items-start gap-3 sm:gap-4">
                <span className="inline-grid size-11 shrink-0 place-items-center rounded-xl border border-border bg-accent text-on-accent"><Icon name="shield" size={22} /></span>
                <div className="min-w-0">
                  <h1 className={pageTitle}>Your patient account</h1>
                  <p className="mt-2 break-all text-sm text-secondary">{account.email}</p>
                </div>
              </div>
              <button className={secondaryButton} type="button" disabled={pending} onClick={() => {
                void run(async (signal) => {
                  await signOutPortal(signal);
                  if (!signal.aborted) clearSession();
                });
              }}>Sign out</button>
            </header>
            <Feedback pending={pending} notice={notice} error={error} />
            <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]">
              <section className={`${surfaceCard} min-w-0`} aria-labelledby="hospital-links">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border p-5 sm:px-6">
                  <h2 id="hospital-links" className="text-xl font-semibold tracking-tight text-ink">Linked hospital records</h2>
                  <button className={secondaryButton} type="button" disabled={pending} onClick={() => { void run(reload); }}>Refresh links</button>
                </div>
                {!account.links.length ? (
                  <div className="grid justify-items-start gap-3 p-5 sm:p-6">
                    <span className="grid size-11 place-items-center rounded-xl bg-subtle text-secondary"><Icon name="hospital" size={22} /></span>
                    <p className="max-w-sm text-sm leading-6 text-secondary">No hospital records are linked yet. Ask your hospital for an invitation.</p>
                  </div>
                ) : (
                  <ul className="list-none divide-y divide-border px-5 sm:px-6">
                    {account.links.map((link) => <li className="flex flex-wrap items-center justify-between gap-2 py-4" key={link.id}>
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-accent text-on-accent"><Icon name="hospital" size={17} /></span>
                        <p className="break-words font-semibold text-ink">{link.hospitalName}</p>
                      </div>
                      <button className={textAction} type="button" disabled={pending} onClick={() => {
                        setRecord(null);
                        void run(async (signal) => {
                          const linked = await readLink(link.id, signal);
                          if (!signal.aborted) setRecord(linked);
                        });
                      }}>View verified link <ArrowRight size={16} aria-hidden /></button>
                    </li>)}
                  </ul>
                )}
                {record && <div className="mx-5 mb-5 rounded-xl border border-border bg-subtle p-4 sm:mx-6 sm:mb-6">
                  <h3 className="break-words font-semibold text-ink">{record.displayName}</h3>
                  <p className="mt-1 text-sm leading-6 text-secondary">{record.hospitalName} · Verified <time dateTime={record.verifiedAt}>{new Date(record.verifiedAt).toLocaleDateString()}</time></p>
                </div>}
              </section>
              <form className={`${surfaceCard} min-w-0 space-y-4 p-5 sm:p-6`} onSubmit={redeem}>
                <div className="flex items-center gap-3">
                  <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-accent text-on-accent"><Icon name="link" /></span>
                  <h2 className="text-xl font-semibold tracking-tight text-ink">Link a hospital record</h2>
                </div>
                <label className={label}>Hospital invitation code
                  <input className={webField} name="invitation" spellCheck={false} required />
                </label>
                <button className={`${primaryButton} min-h-12 w-full justify-between`} type="submit" disabled={pending}>Submit link request <ArrowRight size={16} aria-hidden /></button>
              </form>
            </div>
            {requests.length > 0 && (
              <section className={surfaceCard} aria-labelledby="link-requests">
                <h2 id="link-requests" className="border-b border-border p-5 text-xl font-semibold tracking-tight text-ink sm:px-6">Link requests</h2>
                <ul className="list-none divide-y divide-border px-5 sm:px-6">
                  {requests.map((request) => <li className="flex flex-wrap items-center justify-between gap-3 py-3.5" key={request.id}>
                    <div className="min-w-0">
                      <p className="break-words text-sm font-semibold text-ink">{request.hospitalName}</p>
                      <time className="text-xs text-secondary" dateTime={request.createdAt}>{new Date(request.createdAt).toLocaleDateString()}</time>
                    </div>
                    <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${requestColors[request.status]}`}>{requestLabels[request.status]}</span>
                  </li>)}
                </ul>
                {cursor && <div className="border-t border-border p-4 sm:px-6"><button className={secondaryButton} type="button" disabled={pending} onClick={() => {
                  void run(async (signal) => {
                    const page = await linkRequests(cursor, signal);
                    if (!signal.aborted) {
                      setRequests((prior) => [...prior, ...page.items]);
                      setCursor(page.nextCursor);
                    }
                  });
                }}>More requests</button></div>}
              </section>
            )}
          </div>
        )}
      </div>
    </PublicLayout>
  );
}
