import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState, type FormEvent } from 'react';
import { z } from 'zod';

import { PublicLink } from '@/components/layout/PublicLink';
import { primaryButton, secondaryButton } from '@/features/home/styles';

import { hospitalsPath, platformApi, usePlatform } from './PlatformLayout';
import { PlatformSignIn } from './PlatformLogin';
import { hospitalStatuses, PlatformApiError, type HospitalStatus } from './platformApi';
import { control, DetailsSection, DisplayDate, PageHeading, PageNavigation, panel, StatusLabel, usePlatformResource } from './ui';

const hospitalIdSchema = z.guid();

export function PlatformHospitals() {
  const { session } = usePlatform();
  return session ? <HospitalDirectory token={session.accessToken} /> : <PlatformSignIn />;
}

function HospitalDirectory({ token }: { token: string }) {
  const [offset, setOffset] = useState(0);
  const [status, setStatus] = useState<HospitalStatus | ''>('');
  const [hospitalId, setHospitalId] = useState('');
  const [idError, setIdError] = useState(false);
  const router = useRouter();
  const load = useCallback((signal: AbortSignal) => platformApi.hospitals(token, offset, status || undefined, signal), [offset, status, token]);
  const { active, reload } = usePlatformResource(load);
  const page = active.kind === 'ready' ? active.data : null;

  function openById(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const id = hospitalIdSchema.safeParse(hospitalId.trim());
    if (!id.success) {
      setIdError(true);
      return;
    }
    router.push({ pathname: '/platform/hospitals/[hospitalId]', params: { hospitalId: id.data } });
  }

  return (
    <div className="grid gap-6">
      <PageHeading title="Hospitals" description="Browse provisioned hospitals or open a hospital by its ID." />
      <section className={`${panel} min-w-0 overflow-hidden`} aria-label="Hospital directory">
        <div className="grid gap-4 border-b border-border p-4 sm:p-5 md:grid-cols-[minmax(0,1fr)_auto] md:items-start">
          <form className="grid max-w-lg gap-1.5" onSubmit={openById}>
            <label htmlFor="hospital-lookup" className="text-sm font-semibold">Hospital ID</label>
            <div className="flex gap-2">
              <input id="hospital-lookup" className={`${control} min-w-0`} type="text" value={hospitalId} onChange={(event) => { setHospitalId(event.target.value); setIdError(false); }} aria-invalid={idError} aria-describedby={idError ? 'hospital-id-error' : undefined} required spellCheck={false} />
              <button type="submit" className={`${primaryButton} shrink-0`}>View hospital</button>
            </div>
            {idError ? <p id="hospital-id-error" role="alert" className="text-sm text-red-700 dark:text-red-300">Enter a valid hospital ID.</p> : null}
          </form>
          <div className="flex flex-wrap items-end gap-3">
            <div className="grid min-w-40 gap-1.5 text-sm font-semibold">
              <label htmlFor="hospital-status">Hospital status</label>
              <select id="hospital-status" className={control} value={status} onChange={(event) => { setStatus(event.target.value as HospitalStatus | ''); setOffset(0); }}>
                <option value="">All statuses</option>
                {Object.entries(hospitalStatuses).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </div>
            <button type="button" className={secondaryButton} onClick={reload}>Refresh</button>
          </div>
        </div>
        {active.kind === 'loading' ? <p className="p-5 text-sm text-secondary" role="status">Loading hospitals…</p> : null}
        {active.kind === 'error' ? <p className="p-5 text-sm text-secondary" role="alert">Couldn’t load hospitals. Select Refresh to try again.</p> : null}
        {page?.items.length ? (
          <ul className="divide-y divide-border">
            {page.items.map((hospital) => (
              <li key={hospital.id} className="grid gap-2 px-4 py-4 sm:grid-cols-[minmax(0,1fr)_minmax(8rem,auto)_minmax(10rem,auto)] sm:items-center sm:gap-4 sm:px-5">
                <div className="min-w-0">
                  <PublicLink href={{ pathname: '/platform/hospitals/[hospitalId]', params: { hospitalId: hospital.id } }} className="break-words font-semibold text-ink underline decoration-border underline-offset-4 hover:text-primary">{hospital.display_name || hospital.legal_name}</PublicLink>
                  <p className="mt-1 text-sm text-secondary">{[hospital.code, hospital.city, hospital.state].filter(Boolean).join(' · ')}</p>
                </div>
                <div><StatusLabel status={hospital.status} /></div>
                <p className="text-sm text-secondary"><span className="mr-1 font-medium">Activated</span><DisplayDate value={hospital.activated_at} /></p>
              </li>
            ))}
          </ul>
        ) : page ? <p className="p-5 text-sm text-secondary">{status ? 'No hospitals match this status.' : 'No hospitals on this page.'}</p> : null}
        <PageNavigation label="Hospital pages" page={page} offset={offset} onChange={setOffset} />
      </section>
    </div>
  );
}

export function PlatformHospital() {
  const { hospitalId } = useLocalSearchParams<{ hospitalId: string }>();
  const { session } = usePlatform();
  return session ? <HospitalProfile token={session.accessToken} hospitalId={hospitalId} /> : <PlatformSignIn />;
}

function HospitalProfile({ hospitalId, token }: { hospitalId: string; token: string }) {
  const load = useCallback((signal: AbortSignal) => platformApi.hospital(token, hospitalId, signal), [hospitalId, token]);
  const { active, reload } = usePlatformResource(load);
  const hospital = active.kind === 'ready' ? active.data : null;

  return (
    <div className="grid gap-5">
      <PublicLink href={hospitalsPath} className="w-fit text-sm font-semibold text-primary">← Back to hospitals</PublicLink>
      {active.kind === 'loading' ? <p role="status" className="text-sm text-secondary">Loading hospital…</p> : null}
      {active.kind === 'error' ? (
        <div className={`${panel} grid justify-items-start gap-3 p-5`}>
          <h1 className="text-xl font-semibold">Hospital unavailable</h1>
          <p role="alert" className="text-sm text-secondary">{active.error instanceof PlatformApiError && [404, 422].includes(active.error.status) ? 'This hospital could not be found.' : 'Couldn’t load this hospital. Refresh to try again.'}</p>
          <button type="button" className={secondaryButton} onClick={reload}>Refresh hospital</button>
        </div>
      ) : null}
      {hospital ? (
        <>
          <PageHeading title={hospital.display_name || hospital.legal_name} description={hospital.code}><StatusLabel status={hospital.status} /></PageHeading>
          <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.8fr)]">
            <div className="grid gap-5">
              <DetailsSection title="Hospital profile" fields={[
                ['Hospital ID', <span className="break-all" key="hospital-id">{hospital.id}</span>], ['Legal name', hospital.legal_name],
                ['Registration number', hospital.business_reference], ['Registration authority', hospital.registration_authority],
                ['Address', [hospital.address_line1, hospital.address_line2].filter(Boolean).join(', ')],
                ['Location', [hospital.city, hospital.state, hospital.postal_code, hospital.country_code].filter(Boolean).join(', ')],
                ['Time zone', hospital.timezone], ['Website', hospital.website_url],
              ]} />
              <DetailsSection title="Hospital contact" fields={[
                ['Email', hospital.contact_email], ['Phone', hospital.contact_phone],
              ]} />
            </div>
            <DetailsSection title="Lifecycle and onboarding" fields={[
              ['Status', <StatusLabel key="status" status={hospital.status} />], ['Version', String(hospital.version)],
              ['Created', <DisplayDate key="created" value={hospital.created_at} />], ['Activated', <DisplayDate key="activated" value={hospital.activated_at} />],
              ['Last updated', <DisplayDate key="updated" value={hospital.updated_at} />], ['Archived', <DisplayDate key="archived" value={hospital.archived_at} />],
              ['Onboarding application', hospital.application_id ? <PublicLink key="application" href={{ pathname: '/platform/hospital-applications/[applicationId]', params: { applicationId: hospital.application_id } }} className="font-semibold text-primary">View application</PublicLink> : null],
            ]} />
          </div>
        </>
      ) : null}
    </div>
  );
}
