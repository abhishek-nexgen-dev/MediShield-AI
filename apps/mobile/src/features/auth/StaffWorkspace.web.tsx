import { Link, Redirect, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';

import { PublicLayout } from '@/components/layout/PublicLayout';
import { primaryButton, secondaryButton } from '@/features/home/styles';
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
      <section className={`mx-auto w-full flex-1 space-y-6 px-5 py-12 sm:px-10 ${dashboard || inventory ? 'max-w-6xl' : 'max-w-3xl'}`}>
        {state === 'loading' && <p role="status" className="text-secondary">Checking your hospital session…</p>}
        {state === 'error' && (
          <div className="space-y-4">
            <p role="alert" className="text-secondary">Could not check your hospital session.</p>
            <button className="min-h-12 rounded-xl bg-primary px-4 font-semibold text-on-primary" onClick={recheckSession}>Try again</button>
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
              {isReceptionist && !reception && !inventory && <Link href="/reception/register" className={primaryButton}>Find a patient</Link>}
              {isReceptionist && !reception && !inventory && <Link href="/reception/admissions" className={secondaryButton}>Active admissions</Link>}
              {isDoctor && !reviewAdmissions && <Link href="/doctor/admission-requests" className={secondaryButton}>Admission requests</Link>}
              {isDoctor && !doctorAdmissions && <Link href="/doctor/admissions" className={secondaryButton}>Assigned admissions</Link>}
              {isWardStaff && !cleaningBeds && <Link href="/ward/beds" className={secondaryButton}>Beds awaiting cleaning</Link>}
              {(dashboard || (isReceptionist && !inventory && !reception)) && (
                <>
                  <Link href="/wards" className={secondaryButton}>Ward occupancy</Link>
                  <Link href="/beds" className={secondaryButton}>Bed availability</Link>
                </>
              )}
              {reception === 'admission' && (
                <Link href={{ pathname: '/beds', params: { status: 'AVAILABLE' } }} className={secondaryButton}>View available beds</Link>
              )}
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
