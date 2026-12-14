import { Link } from 'expo-router';
import { Text, View } from 'react-native';

export function PatientAccess() {
  return <View className="flex-1 justify-center gap-4 bg-surface p-6">
    <Text className="text-2xl font-bold text-ink">Patient access on web</Text>
    <Text className="text-secondary">Open the MediShield website to verify your account and link a hospital record.</Text>
    <Link href="/" className="text-primary">Back home</Link>
  </View>;
}
