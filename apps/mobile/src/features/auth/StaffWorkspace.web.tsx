import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';

import { PublicLayout } from '@/components/layout/PublicLayout';
import { HospitalDashboard } from '@/features/hospital/HospitalDashboard.web';

import { StaffHospitalPicker, staffHospitals } from './StaffHospitalPicker';
import { restoreStaffSession, signOutStaff, staffDestination, staffWorkspaces, switchStaffHospital, type StaffSession } from './staff-session';

type WorkspaceState = 'loading' | 'ready' | 'expired' | 'error';

export function StaffWorkspace({ dashboard = false }: { dashboard?: boolean }) {
  const { workspace } = useLocalSearchParams<{ workspace: string }>();
  const router = useRouter();
  const [session, setSession] = useState<StaffSession | null>(null);
  const [state, setState] = useState<WorkspaceState>('loading');
  const [attempt, setAttempt] = useState(0);
  const [pending, setPending] = useState(false);
  const [picking, setPicking] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    let active = true;
    function restore() {
      setState('loading');
      setPicking(false);
      setMessage('');
      restoreStaffSession().then((current) => {
        if (!active) return;
        setSession(current);
        setState(current ? 'ready' : 'expired');
      }).catch(() => {
        if (active) setState('error');
      });
    }
    restore();
    window.addEventListener('focus', restore);
    return () => {
      active = false;
      window.removeEventListener('focus', restore);
    };
  }, [workspace, attempt]);

  async function selectHospital(hospitalId: string) {
    if (!session || pending) return;
    setPending(true);
    setMessage('');
    try {
      const result = hospitalId === session.context.hospitalId
        ? { session }
        : await switchStaffHospital(hospitalId);
      if ('error' in result) {
        setMessage(result.error ?? 'Could not switch hospitals.');
      } else {
        setPicking(false);
        setSession(result.session);
        if (!result.session) setState('expired');
      }
    } catch {
      setMessage('Could not switch hospitals. Try again.');
    } finally {
      setPending(false);
    }
  }

  async function signOut() {
    if (pending) return;
    setPending(true);
    setMessage('');
    try {
      await signOutStaff();
      setSession(null);
      router.replace('/login');
    } catch {
      setMessage('Could not sign out. Try again.');
      setPending(false);
    }
  }

  if (state === 'expired') {
    return <Redirect href={{ pathname: '/login', params: { expired: '1' } }} />;
  }
  const context = state === 'ready' ? session?.context : undefined;
  const currentWorkspace = context && staffWorkspaces[context.role];
  const isAdmin = context?.role === 'HOSPITAL_ADMIN';
  if (currentWorkspace && session && (dashboard ? !isAdmin : isAdmin || currentWorkspace.slug !== workspace)) {
    return <Redirect href={staffDestination(session)} />;
  }

  return (
    <PublicLayout title={`${currentWorkspace?.title ?? 'Staff workspace'} | MediShield AI`} description="Hospital staff workspace">
      <section className={`mx-auto w-full flex-1 space-y-6 px-5 py-12 sm:px-10 ${dashboard ? 'max-w-6xl' : 'max-w-3xl'}`}>
        {state === 'loading' && <p role="status" className="text-secondary">Checking your hospital session…</p>}
        {state === 'error' && (
          <div className="space-y-4">
            <p role="alert" className="text-secondary">Could not check your hospital session.</p>
            <button className="min-h-12 rounded-xl bg-primary px-4 font-semibold text-on-primary" onClick={() => setAttempt(attempt + 1)}>Try again</button>
          </div>
        )}
        {context && session && currentWorkspace && (
          <div className="space-y-6 rounded-3xl border border-border bg-surface p-5 sm:p-8">
            <div className="space-y-2">
              <p className="text-sm font-medium text-secondary">{context.hospitalCode}</p>
              <h1 className="text-3xl font-bold text-ink">{context.hospitalName}</h1>
              <p className="text-lg text-secondary">{currentWorkspace.title}</p>
            </div>
            <p className="text-sm text-secondary">Signed in as {session.user.displayName}.</p>
            <div className="flex flex-wrap gap-3">
              {staffHospitals(session).length > 1 && (
                <button type="button" disabled={pending} aria-expanded={picking} onClick={() => setPicking(!picking)} className="min-h-12 rounded-xl bg-primary px-4 font-semibold text-on-primary disabled:opacity-60">
                  {picking ? 'Cancel hospital switch' : 'Switch hospital'}
                </button>
              )}
              <button type="button" disabled={pending} onClick={signOut} className="min-h-12 rounded-xl border border-control px-4 font-semibold text-ink disabled:opacity-60">Sign out</button>
            </div>
            {picking && <StaffHospitalPicker session={session} pending={pending} onSelect={selectHospital} />}
            {message && <p role="alert" className="text-sm text-secondary">{message}</p>}
          </div>
        )}
        {dashboard && context && isAdmin && (
          <HospitalDashboard key={context.hospitalId} hospitalId={context.hospitalId} />
        )}
      </section>
    </PublicLayout>
  );
}
