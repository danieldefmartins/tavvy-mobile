import React, { useEffect, useState, useRef } from 'react';
import { AppState, Linking, View, Text, StyleSheet, TouchableOpacity, Image, Alert, ActivityIndicator, TextInput } from 'react-native';
import { KeyboardAvoidingView } from '../components/KeyboardSpace';
import { CameraView, CameraType, useCameraPermissions } from 'expo-camera';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { Hint, Main, Quiet, StepScreen, Title } from '../components/steps/StepScreen';
import { useReleaseCopy } from '../hooks/useReleaseCopy';
import { uploadPlacePhoto } from '../lib/placePhotoUpload';
import { useAuth } from '../contexts/AuthContext';

interface AddPhotoScreenProps {
  route: {
    params: {
      placeId: string;
      placeName: string;
    };
  };
  navigation: any;
}

export default function AddPhotoScreen({ route, navigation }: AddPhotoScreenProps) {
  const copy = useReleaseCopy();
  const { user } = useAuth();
  const { placeId, placeName } = route?.params || {};
  const [permission, requestPermission, readPermission] = useCameraPermissions();
  const [facing, setFacing] = useState<CameraType>('back');
  const [capturedImage, setCapturedImage] = useState<string | null>(null);
  const [isCameraReady, setIsCameraReady] = useState(false);
  const [caption, setCaption] = useState('');
  const [isUploading, setIsUploading] = useState(false);
  const cameraRef = useRef<CameraView>(null);
  // Somebody who allows the camera in the phone's settings comes back to a working camera.
  useEffect(() => { const change = AppState.addEventListener('change', state => { if (state === 'active') void readPermission().catch(() => {}); }); return () => change.remove(); }, [readPermission]);

  const takePicture = async () => {
    if (cameraRef.current && isCameraReady) {
      try {
        const photo = await cameraRef.current.takePictureAsync({
          quality: 0.8,
          skipProcessing: true,
        });
        if (photo) {
          setCapturedImage(photo.uri);
        }
      } catch (error) {
        Alert.alert(copy('The photo was not taken. Please try again.'));
      }
    }
  };

  const pickImage = async () => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [4, 3], quality: 0.8 });
      if (!result.canceled) setCapturedImage(result.assets[0].uri);
    } catch (error) {
      console.warn('[photo] gallery', error);
      Alert.alert(copy('Your photos could not open. Allow photos for Tavvy in your phone settings.'));
    }
  };

  const handleSave = async () => {
    if (!capturedImage || !placeId || isUploading) return;

    if (!user?.id) {
      Alert.alert(copy('Sign in to add a photo.'));
      return;
    }

    setIsUploading(true);

    try {
      const response = await fetch(capturedImage);
      const arrayBuffer = await response.arrayBuffer();
      await uploadPlacePhoto(placeId, user.id, new Uint8Array(arrayBuffer), caption);

      // 5. Success!
      Alert.alert(copy('Thank you'), copy('Your photo was added.'), [
        { text: copy('OK'), onPress: () => navigation.goBack() }
      ]);

    } catch (error: any) {
      console.error('Photo upload error:', error);
      Alert.alert(copy('That did not save. Check your internet and try again.'));
    } finally {
      setIsUploading(false);
    }
  };

  const handleRetake = () => {
    setCapturedImage(null);
    setCaption('');
  };

  if (!permission && !capturedImage) {
    return <View style={styles.container}><ActivityIndicator size="large" color="#2DD4BF" /></View>;
  }

  // No camera allowed is no reason to stop: a picture from the phone works without it.
  if (!permission?.granted && !capturedImage) {
    const askable = permission?.canAskAgain !== false;
    return <StepScreen step={0} of={0} onBack={() => navigation.goBack()}><Title kicker={placeName}>{copy('Add a photo')}</Title>
      <Main text={copy('Choose from your photos')} onPress={() => void pickImage()} />
      <Quiet text={copy(askable ? 'Take a photo' : 'Open Settings')} onPress={() => { if (askable) void requestPermission().catch(() => {}); else void Linking.openSettings().catch(() => {}); }} />
      {!askable && <Hint center>{copy('To take a photo here, allow the camera for Tavvy in your phone settings.')}</Hint>}</StepScreen>;
  }

  return (
    <View style={styles.container}>
      {capturedImage ? (
        <KeyboardAvoidingView 
          style={styles.previewContainer}
          behavior="padding"
        >
          <Image source={{ uri: capturedImage }} style={styles.previewImage} />
          <View style={styles.previewOverlay}>
            <View style={styles.previewHeader}>
              <TouchableOpacity accessibilityRole="button" accessibilityLabel={copy('Close')} onPress={handleRetake} style={styles.iconButton}>
                <Ionicons name="close" size={28} color="#fff" />
              </TouchableOpacity>
            </View>
            <View style={styles.previewBottom}>
              {/* Caption input */}
              <View style={styles.captionContainer}>
                <TextInput
                  style={styles.captionInput}
                  placeholder={copy('Add a caption (optional)')}
                  accessibilityLabel={copy('Add a caption (optional)')}
                  placeholderTextColor="rgba(255,255,255,0.5)"
                  value={caption}
                  onChangeText={setCaption}
                  maxLength={200}
                  multiline={false}
                  returnKeyType="done"
                />
              </View>
              <View style={styles.previewFooter}>
                <TouchableOpacity onPress={handleRetake} style={styles.secondaryButton} disabled={isUploading}>
                  <Text style={styles.secondaryButtonText}>{copy(permission?.granted ? 'Retake' : 'Cancel')}</Text>
                </TouchableOpacity>
                <TouchableOpacity 
                  onPress={handleSave} 
                  style={[styles.primaryButton, isUploading && styles.primaryButtonDisabled]} 
                  disabled={isUploading}
                >
                  {isUploading ? (
                    <View style={styles.uploadingRow}>
                      <ActivityIndicator size="small" color="#fff" />
                      <Text style={[styles.primaryButtonText, { marginLeft: 8 }]}>{copy('Uploading…')}</Text>
                    </View>
                  ) : (
                    <Text style={styles.primaryButtonText}>{copy('Use photo')}</Text>
                  )}
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </KeyboardAvoidingView>
      ) : (
        <CameraView 
          style={styles.camera} 
          facing={facing}
          ref={cameraRef}
          onCameraReady={() => setIsCameraReady(true)}
        >
          <View style={styles.cameraOverlay}>
            <View style={styles.cameraHeader}>
              <TouchableOpacity accessibilityRole="button" accessibilityLabel={copy('Close')} onPress={() => navigation.goBack()} style={styles.iconButton}>
                <Ionicons name="close" size={28} color="#fff" />
              </TouchableOpacity>
              <Text style={styles.cameraTitle}>{placeName || copy('Add a photo')}</Text>
              <TouchableOpacity accessibilityRole="button" accessibilityLabel={copy('Turn the camera')}
                onPress={() => setFacing(facing === 'back' ? 'front' : 'back')} 
                style={styles.iconButton}
              >
                <Ionicons name="camera-reverse-outline" size={28} color="#fff" />
              </TouchableOpacity>
            </View>

            <View style={styles.cameraFooter}>
              <TouchableOpacity accessibilityRole="button" accessibilityLabel={copy('Choose from your photos')} onPress={() => void pickImage()} style={styles.galleryButton}>
                <Ionicons name="images-outline" size={24} color="#fff" />
              </TouchableOpacity>
              
              <TouchableOpacity accessibilityRole="button" accessibilityLabel={copy('Take the photo')} onPress={takePicture} style={styles.captureButton}>
                <View style={styles.captureInner} />
              </TouchableOpacity>
              
              <View style={styles.placeholderButton} /> 
            </View>
          </View>
        </CameraView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000',
    justifyContent: 'center',
    alignItems: 'center',
  },
  camera: {
    flex: 1,
    width: '100%',
  },
  cameraOverlay: {
    flex: 1,
    backgroundColor: 'transparent',
    justifyContent: 'space-between',
    paddingTop: 50,
    paddingBottom: 40,
    paddingHorizontal: 20,
  },
  cameraHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  cameraTitle: {
    color: '#fff',
    fontSize: 18,
    fontWeight: '600',
    textShadowColor: 'rgba(0,0,0,0.5)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  iconButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(0,0,0,0.3)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  cameraFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 30,
  },
  galleryButton: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: 'rgba(255,255,255,0.2)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  captureButton: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: 'rgba(255,255,255,0.3)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  captureInner: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: '#fff',
  },
  placeholderButton: {
    width: 50,
    height: 50,
  },
  previewContainer: {
    flex: 1,
    backgroundColor: '#000',
    width: '100%',
  },
  previewImage: {
    flex: 1,
    resizeMode: 'contain',
  },
  previewOverlay: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'space-between',
    paddingTop: 50,
    paddingBottom: 40,
    paddingHorizontal: 20,
  },
  previewHeader: {
    alignItems: 'flex-start',
  },
  previewBottom: {
    gap: 12,
  },
  captionContainer: {
    backgroundColor: 'rgba(0,0,0,0.5)',
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  captionInput: {
    color: '#fff',
    fontSize: 15,
    fontWeight: '500',
  },
  previewFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  secondaryButton: {
    paddingVertical: 12,
    paddingHorizontal: 24,
    borderRadius: 24,
    backgroundColor: 'rgba(255,255,255,0.2)',
  },
  secondaryButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  primaryButton: {
    paddingVertical: 12,
    paddingHorizontal: 32,
    borderRadius: 24,
    backgroundColor: '#2DD4BF',
  },
  primaryButtonDisabled: {
    opacity: 0.7,
  },
  primaryButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '700',
  },
  uploadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
});
