import { useLocalSearchParams } from 'expo-router';

import { StaffWorkspace } from '@/features/auth/StaffWorkspace';

export default function ReceptionPatient() {
  const { patientId } = useLocalSearchParams<{ patientId: string }>();
  return <StaffWorkspace reception="details" patientId={patientId} />;
}
