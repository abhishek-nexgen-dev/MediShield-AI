import { useLocalSearchParams } from 'expo-router';

import { StaffWorkspace } from '@/features/auth/StaffWorkspace';

export default function AdmissionDetailsRoute() {
  const { admissionId } = useLocalSearchParams<{ admissionId: string }>();
  return <StaffWorkspace reception="admission-detail" admissionId={admissionId} />;
}
