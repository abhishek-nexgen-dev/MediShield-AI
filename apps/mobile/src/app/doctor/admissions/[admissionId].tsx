import { useLocalSearchParams } from 'expo-router';

import { StaffWorkspace } from '@/features/auth/StaffWorkspace';

export default function DoctorAdmissionRoute() {
  const { admissionId } = useLocalSearchParams<{ admissionId: string }>();
  return <StaffWorkspace doctorAdmissions="details" admissionId={admissionId} />;
}
