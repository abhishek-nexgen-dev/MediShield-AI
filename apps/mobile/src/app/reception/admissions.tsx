import { useLocalSearchParams } from 'expo-router';

import { StaffWorkspace } from '@/features/auth/StaffWorkspace';

export default function ReceptionAdmissions() {
  const { patientId } = useLocalSearchParams<{ patientId?: string }>();
  return <StaffWorkspace reception="admission" patientId={patientId} />;
}
