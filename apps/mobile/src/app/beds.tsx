import { useLocalSearchParams } from 'expo-router';

import { StaffWorkspace } from '@/features/auth/StaffWorkspace';

export default function Beds() {
  const { wardId, status } = useLocalSearchParams<{ wardId?: string; status?: string }>();
  return <StaffWorkspace inventory="beds" wardId={wardId} bedFilter={status} />;
}
