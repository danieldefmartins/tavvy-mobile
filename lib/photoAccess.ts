import * as ImagePicker from 'expo-image-picker';
import { Platform } from 'react-native';

/** Android's photo picker hands over only the chosen pictures and needs no permission; asking for one there would be refused. */
export async function requestPhotoAccess(): Promise<{ status: string }> {
  return Platform.OS === 'android' ? { status: 'granted' } : ImagePicker.requestMediaLibraryPermissionsAsync();
}
