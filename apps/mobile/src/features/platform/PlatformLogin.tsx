import { Redirect } from 'expo-router';
import { useRef, useState, type FormEvent } from 'react';

import { Icon } from '@/features/home/Icon';
import { primaryButton } from '@/features/home/styles';

import { dashboardPath, platformApi, usePlatform } from './PlatformLayout';
import { PlatformApiError } from './platformApi';
import { control } from './ui';

export function PlatformLogin() {
  const { session } = usePlatform();
  return session ? <Redirect href={dashboardPath} /> : <PlatformSignIn />;
}

export function PlatformSignIn() {
  const { signIn, sessionNotice } = usePlatform();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const requestPending = useRef(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (requestPending.current) return;
    requestPending.current = true;
    setSubmitting(true);
    setError('');
    try {
      signIn(await platformApi.login(email, password));
      setPassword('');
    } catch (error) {
      if (error instanceof PlatformApiError && [401, 403, 422].includes(error.status)) {
        setError('Sign-in failed. Check your Super Admin credentials and try again.');
      } else if (error instanceof PlatformApiError && error.code === 'NOT_CONFIGURED') {
        setError('The platform service hasn’t been configured.');
      } else {
        setError('Couldn’t reach the platform service. Try again in a moment.');
      }
    } finally {
      requestPending.current = false;
      setSubmitting(false);
    }
  }

  return (
    <section className="mx-auto grid w-full max-w-md overflow-hidden rounded-3xl border border-border bg-surface shadow-[0_24px_55px_-40px_#073b2c66] md:max-w-[58rem] md:grid-cols-[2fr_3fr]" aria-labelledby="platform-sign-in">
      <div className="flex min-w-0 items-center px-5 py-8 sm:px-8 md:px-10 md:py-12 lg:px-14">
        <div className="mx-auto w-full max-w-[420px]">
          <span className="mb-4 inline-flex size-11 items-center justify-center rounded-xl bg-accent text-on-accent md:hidden"><Icon name="shield" size={22} /></span>
          <h1 id="platform-sign-in" className="text-3xl font-semibold leading-tight tracking-[-.04em] sm:text-[2rem]">Super Admin sign-in</h1>
          <p className="mb-6 mt-2 text-sm leading-6 text-secondary">Use your platform administrator account to sign in.</p>
          {sessionNotice ? <p role="status" className="mb-4 rounded-lg bg-subtle px-3 py-2 text-sm text-secondary">{sessionNotice}</p> : null}
          <form onSubmit={submit} className="grid gap-4">
            <div className="grid gap-1.5">
              <label htmlFor="platform-email" className="text-sm font-semibold">Email address</label>
              <input id="platform-email" className={control} type="email" autoComplete="username" required value={email} onChange={(event) => setEmail(event.target.value)} readOnly={submitting} />
            </div>
            <div className="grid gap-1.5">
              <div className="flex items-center justify-between gap-3">
                <label htmlFor="platform-password" className="text-sm font-semibold">Password</label>
                <button type="button" onClick={() => setShowPassword(!showPassword)} className="inline-flex min-h-8 cursor-pointer items-center rounded bg-transparent px-1.5 text-sm font-semibold text-primary hover:bg-subtle hover:underline" aria-label={showPassword ? 'Hide password' : 'Show password'}>{showPassword ? 'Hide' : 'Show'}</button>
              </div>
              <input id="platform-password" className={control} type={showPassword ? 'text' : 'password'} autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} readOnly={submitting} />
            </div>
            {error ? <p role="alert" className="text-sm text-red-700 dark:text-red-300">{error}</p> : null}
            <button type="submit" className={`${primaryButton} mt-1 min-h-12 disabled:opacity-60`} disabled={submitting}>{submitting ? 'Signing in…' : 'Sign in'}</button>
          </form>
        </div>
      </div>
      <aside className="relative isolate hidden flex-col justify-between gap-10 overflow-hidden bg-[#08392d] bg-[radial-gradient(ellipse_at_top_right,#17654e,transparent_66%)] p-8 text-white md:order-first md:flex lg:p-10">
        <div aria-hidden="true" className="pointer-events-none absolute -right-28 -top-28 -z-10 size-80 rounded-full border border-white/[.15] ring-[2.5rem] ring-white/5" />
        <span className="inline-flex size-12 items-center justify-center rounded-xl border border-emerald-200/30 bg-emerald-200/10 text-emerald-200"><Icon name="shield" size={22} /></span>
        <div className="max-w-xs">
          <div className="mb-4 h-0.5 w-9 bg-emerald-300" aria-hidden="true" />
          <h2 className="text-[2rem] font-semibold leading-[1.09] tracking-[-.045em] lg:text-[2.5rem]">Hospital onboarding</h2>
          <p className="mt-4 text-sm leading-6 text-emerald-100 lg:text-base">Review hospital applications and record onboarding decisions.</p>
        </div>
      </aside>
    </section>
  );
}
