import { Pressable, Text, View } from 'react-native';

import { type StaffMembership, type StaffSession, staffWorkspaces } from './staff-session';

export function staffHospitals(session: StaffSession) {
  const hospitals = new Map<string, StaffMembership>();
  for (const membership of session.hospitalMemberships) {
    if (!hospitals.has(membership.hospital_id) || membership.membership_id === session.context.membershipId) {
      hospitals.set(membership.hospital_id, membership);
    }
  }
  return [...hospitals.values()].sort((a, b) => a.hospital_name.localeCompare(b.hospital_name));
}

export function StaffHospitalPicker({ session, pending, onSelect }: {
  session: StaffSession;
  pending: boolean;
  onSelect: (hospitalId: string) => void;
}) {
  return (
    <View className="gap-2">
      <Text accessibilityRole="header" className="text-lg font-bold text-ink">Choose a hospital</Text>
      {staffHospitals(session).map((membership) => (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${membership.hospital_name}, ${membership.hospital_code}`}
          className="min-h-12 rounded-xl border border-control bg-surface px-4 py-3 hover:bg-accent disabled:opacity-60"
          disabled={pending}
          key={membership.hospital_id}
          onPress={() => onSelect(membership.hospital_id)}
        >
          <Text className="font-semibold text-ink">{membership.hospital_name}</Text>
          <Text className="text-sm text-secondary">
            {membership.hospital_code} · {staffWorkspaces[membership.role].title}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}
