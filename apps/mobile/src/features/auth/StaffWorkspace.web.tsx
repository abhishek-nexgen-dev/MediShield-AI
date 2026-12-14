import { Link, Redirect, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';

import { PublicLayout } from '@/components/layout/PublicLayout';
import { Icon } from '@/features/home/Icon';
import { primaryButton, secondaryButton, surfaceCard } from '@/features/home/styles';
import { HospitalDashboard } from '@/features/hospital/HospitalDashboard.web';
import { BedAvailability, WardOccupancy } from '@/features/hospital/HospitalInventory.web';
import { AdmissionDetails } from '@/features/patient-intake/AdmissionDetails.web';
import { DoctorAdmissionReviews, ReceptionAdmissions } from '@/features/patient-intake/AdmissionsViews.web';
import { CreatePatientForm } from '@/features/patient-intake/CreatePatientForm.web';
import { CleaningBeds, DoctorAdmissionDetails, DoctorAdmissionsList } from '@/features/patient-intake/LifecycleViews.web';
import { ReceptionPatientDetails } from '@/features/patient-intake/ReceptionPatientDetails.web';
import { ReceptionPatientSearch } from '@/features/patient-intake/ReceptionPatientSearch.web';

import { StaffHospitalPicker, staffHospitals } from './StaffHospitalPicker';
import { restoreStaffSession, signOutStaff, staffDestination, staffWorkspaces, switchStaffHospital, type StaffSession } from './staff-session';
import type { StaffWorkspaceProps } from './StaffWorkspace';

type WorkspaceState = 'loading' | 'ready' | 'expired' | 'error';

export function StaffWorkspace({ dashboard = false, inventory, wardId, bedFilter, reception, patientId, admissionId, reviewAdmissions, doctorAdmissions, cleaningBeds }: StaffWorkspaceProps) {
  const { workspace } = useLocalSearchParams<{ workspace: string }>();
  const router = useRouter();
  const [session, setSession] = useState<StaffSession | null>(null);
  const [state, setState] = useState<WorkspaceState>('loading');
  const [pending, setPending] = useState(false);
  const [picking, setPicking] = useState(false);
  const [message, setMessage] = useState('');
  const checkSession = useRef<(() => void) | null>(null);

  const recheckSession = useCallback(() => {
    checkSession.current?.();
  }, []);

  useFocusEffect(useCallback(() => {
    let active = true;
    let request = 0;
    function restore() {
      const currentRequest = ++request;
      setState('loading');
      setPicking(false);
      setMessage('');
      restoreStaffSession().then((current) => {
        if (!active || request !== currentRequest) return;
        setSession(current);
        setState(current ? 'ready' : 'expired');
      }).catch(() => {
        if (active && request === currentRequest) setState('error');
      });
    }
    function restoreHistory(event: PageTransitionEvent) {
      if (event.persisted) restore();
    }
    checkSession.current = restore;
    restore();
    window.addEventListener('focus', restore);
    window.addEventListener('pageshow', restoreHistory);
    return () => {
      active = false;
      checkSession.current = null;
      setState('loading');
      window.removeEventListener('focus', restore);
      window.removeEventListener('pageshow', restoreHistory);
    };
  }, []));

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
        else if (reception && reception !== 'search' && hospitalId !== session.context.hospitalId
          && result.session.context.role === 'RECEPTIONIST') {
          router.replace(reception === 'admission-detail' ? '/reception/admissions' : '/reception/register');
        }
        else if (hospitalId !== session.context.hospitalId) {
          if (inventory === 'beds' && wardId) router.replace('/beds');
          if (doctorAdmissions === 'details' && result.session.context.role === 'DOCTOR') router.replace('/doctor/admissions');
        }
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
  const isReceptionist = context?.role === 'RECEPTIONIST';
  const isDoctor = context?.role === 'DOCTOR';
  const isWardStaff = context?.role === 'WARD_STAFF';
  const canViewInventory = isAdmin || isReceptionist;
  const showReceptionActions = isReceptionist && !reception && !inventory;
  const showWorkspaceActions = dashboard || showReceptionActions || isDoctor || (isWardStaff && !cleaningBeds) || reception === 'admission';
  const canOpenRoute = dashboard ? isAdmin
    : inventory ? canViewInventory
    : reception ? isReceptionist
    : reviewAdmissions || doctorAdmissions ? isDoctor
    : cleaningBeds ? isWardStaff
    : !isAdmin && currentWorkspace?.slug === workspace;
  if (currentWorkspace && session && !canOpenRoute) {
    return <Redirect href={staffDestination(session)} />;
  }

  return (
    <PublicLayout title={`${currentWorkspace?.title ?? 'Staff workspace'} | MediShield AI`} description="Hospital staff workspace">
      <section className={`mx-auto w-full flex-1 space-y-5 px-4 py-7 sm:px-7 sm:py-10 ${dashboard || inventory ? 'max-w-6xl' : 'max-w-4xl'}`}>
        {state === 'loading' && <p role="status" className={`${surfaceCard} p-5 text-sm text-secondary`}>Checking your hospital session…</p>}
        {state === 'error' && (
          <div className={`${surfaceCard} space-y-4 p-5`}>
            <p role="alert" className="text-secondary">Could not check your hospital session.</p>
            <button type="button" className={primaryButton} onClick={recheckSession}>Try again</button>
          </div>
        )}
        {context && session && currentWorkspace && (
          <header className={`${surfaceCard} overflow-hidden`}>
            <div className="flex flex-wrap items-start justify-between gap-4 bg-[linear-gradient(115deg,var(--home-accent),var(--home-surface)_70%)] p-5 sm:p-7">
              <div className="flex min-w-0 items-start gap-3 sm:gap-4">
                <span className="grid size-11 shrink-0 place-items-center rounded-xl border border-border bg-surface text-primary sm:size-12"><Icon name="hospital" size={22} /></span>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-on-accent">{currentWorkspace.title}</p>
                  <h1 className="mt-1 break-words text-2xl font-semibold leading-tight tracking-[-.04em] text-ink sm:text-4xl">{context.hospitalName}</h1>
                  <p className="mt-2 break-words text-sm text-secondary">{context.hospitalCode} · Signed in as {session.user.displayName}</p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                {staffHospitals(session).length > 1 && (
                  <button type="button" disabled={pending} aria-expanded={picking} onClick={() => setPicking(!picking)} className={secondaryButton}>
                    {picking ? 'Cancel hospital switch' : 'Switch hospital'}
                  </button>
                )}
                <button type="button" disabled={pending} onClick={signOut} className={secondaryButton}>Sign out</button>
              </div>
            </div>
            {showWorkspaceActions && <nav aria-label="Hospital workspace" className="flex flex-wrap gap-2 border-t border-border px-5 py-3 sm:px-7">
              {showReceptionActions && <Link href="/reception/register" className={primaryButton}>Find a patient</Link>}
              {showReceptionActions && <Link href="/reception/admissions" className={secondaryButton}>Active admissions</Link>}
              {isDoctor && !reviewAdmissions && <Link href="/doctor/admission-requests" className={secondaryButton}>Admission requests</Link>}
              {isDoctor && !doctorAdmissions && <Link href="/doctor/admissions" className={secondaryButton}>Assigned admissions</Link>}
              {isWardStaff && !cleaningBeds && <Link href="/ward/beds" className={secondaryButton}>Beds awaiting cleaning</Link>}
              {(dashboard || showReceptionActions) && (
                <>
                  <Link href="/wards" className={secondaryButton}>Ward occupancy</Link>
                  <Link href="/beds" className={secondaryButton}>Bed availability</Link>
                </>
              )}
              {reception === 'admission' && (
                <Link href={{ pathname: '/beds', params: { status: 'AVAILABLE' } }} className={secondaryButton}>View available beds</Link>
              )}
            </nav>}
            {picking && <div className="border-t border-border p-5 sm:px-7"><StaffHospitalPicker session={session} pending={pending} onSelect={selectHospital} /></div>}
            {message && <p role="alert" className="border-t border-border px-5 py-3 text-sm text-secondary sm:px-7">{message}</p>}
          </header>
        )}
        {dashboard && context && isAdmin && (
          <HospitalDashboard key={context.hospitalId} hospitalId={context.hospitalId} />
        )}
        {inventory === 'wards' && context && canViewInventory && (
          <WardOccupancy key={context.hospitalId} hospitalId={context.hospitalId} onSessionChange={recheckSession} />
        )}
        {inventory === 'beds' && context && canViewInventory && (
          <BedAvailability key={context.hospitalId} hospitalId={context.hospitalId} wardId={wardId} filter={bedFilter} onSessionChange={recheckSession} />
        )}
        {reception === 'search' && context && isReceptionist && (
          <ReceptionPatientSearch key={context.hospitalId} hospitalId={context.hospitalId} onSessionChange={recheckSession} />
        )}
        {reception === 'create' && context && isReceptionist && (
          <CreatePatientForm key={context.hospitalId} hospitalId={context.hospitalId} onSessionChange={recheckSession} />
        )}
        {reception === 'details' && context && isReceptionist && (
          <ReceptionPatientDetails key={`${context.hospitalId}/${patientId}`} hospitalId={context.hospitalId} patientId={patientId} onSessionChange={recheckSession} />
        )}
        {reception === 'admission' && context && isReceptionist && (
          <ReceptionAdmissions key={`${context.hospitalId}/${patientId}`} hospitalId={context.hospitalId} patientId={patientId} onSessionChange={recheckSession} />
        )}
        {reception === 'admission-detail' && context && isReceptionist && (
          <AdmissionDetails key={`${context.hospitalId}/${admissionId}`} hospitalId={context.hospitalId} hospitalName={context.hospitalName} admissionId={admissionId} onSessionChange={recheckSession} />
        )}
        {reviewAdmissions && context && isDoctor && (
          <DoctorAdmissionReviews key={context.hospitalId} hospitalId={context.hospitalId} onSessionChange={recheckSession} />
        )}
        {doctorAdmissions === 'list' && context && isDoctor && (
          <DoctorAdmissionsList key={context.hospitalId} hospitalId={context.hospitalId} onSessionChange={recheckSession} />
        )}
        {doctorAdmissions === 'details' && context && isDoctor && (
          <DoctorAdmissionDetails key={`${context.hospitalId}/${admissionId}`} hospitalId={context.hospitalId} admissionId={admissionId} onSessionChange={recheckSession} />
        )}
        {cleaningBeds && context && isWardStaff && (
          <CleaningBeds key={context.hospitalId} hospitalId={context.hospitalId} onSessionChange={recheckSession} />
        )}
      </section>
    </PublicLayout>
  );
}
