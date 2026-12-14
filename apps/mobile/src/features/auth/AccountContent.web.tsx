import { AccessFrame } from '@/components/layout/AccessFrame.web';
import { PublicLink } from '@/components/layout/PublicLink';
import { aboutPhoto, heroPhoto } from '@/features/home/photos';

import { AccountForm, accountPages, type AccountMode } from './AccountForm';
import { HospitalRegistrationForm } from './HospitalRegistrationForm';
import { StaffLoginForm } from './StaffLoginForm';

export function AccountContent({ mode }: { mode: AccountMode }) {
  const page = mode === 'login' ? accountPages.staff : accountPages[mode];
  const hospital = mode === 'hospital';
  const photo = hospital ? {
    source: aboutPhoto.source,
    title: 'Hospital onboarding',
    description: page.sidebarText,
  } : {
    source: heroPhoto.source,
    title: 'Your hospital workspace',
    description: 'Sign in with the account assigned by your hospital to open your workspace.',
  };

  return (
    <div className="mx-auto w-full px-4 py-7 sm:px-7 sm:py-10 lg:py-14">
      <AccessFrame title={page.title} description={page.description} photo={photo} icon={hospital ? 'hospital' : 'shield'}>
        {hospital ? <HospitalRegistrationForm submitLabel={page.submit} />
          : mode === 'login' ? <StaffLoginForm />
            : <AccountForm mode={mode} />}
        {mode === 'login' && (
          <p className="mt-5 border-t border-border pt-4 text-sm text-secondary">
            Here as a patient? <PublicLink href="/patient-access" className="font-semibold text-primary underline underline-offset-4">Open the patient portal</PublicLink>
          </p>
        )}
      </AccessFrame>
    </div>
  );
}
