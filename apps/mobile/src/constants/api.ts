import { Platform } from 'react-native';

export const apiOrigin = process.env.EXPO_PUBLIC_API_URL?.trim() || (__DEV__ && Platform.OS === 'web' ? 'http://localhost:4000' : '');
