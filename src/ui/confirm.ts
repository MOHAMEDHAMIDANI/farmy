import { Alert } from 'react-native';

export function confirmDelete(t: (k: string) => string, onYes: () => void) {
  if (process.env.EXPO_OS === 'web') { if (window.confirm(t('delete_ask'))) onYes(); return; }
  Alert.alert(t('delete_ask'), t('delete_ask_sub'), [{ text: t('cancel'), style: 'cancel' }, { text: t('delete'), style: 'destructive', onPress: onYes }]);
}
