import React, { createContext, useContext, useEffect, useState, useRef, ReactNode } from 'react';
import { View, Text, StyleSheet, Animated, AppState, AppStateStatus, Platform } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useReleaseCopy } from '../hooks/useReleaseCopy';

// Safe import of expo-network with fallback
let Network: any = null;
let NetworkStateType: any = null;

try {
  // Dynamic require to catch native module errors
  const ExpoNetwork = require('expo-network');
  Network = ExpoNetwork;
  NetworkStateType = ExpoNetwork.NetworkStateType;
} catch (error) {
  console.warn('[NetworkContext] expo-network not available, using fallback');
}

interface NetworkContextType {
  isConnected: boolean;
  isInternetReachable: boolean;
  connectionType: any;
}

const NetworkContext = createContext<NetworkContextType>({
  isConnected: true,
  isInternetReachable: true,
  connectionType: null,
});

export const useNetwork = () => useContext(NetworkContext);

interface NetworkProviderProps {
  children: ReactNode;
}

/**
 * Network Provider that monitors connectivity and shows offline banner.
 * Uses expo-network with safe fallback if native module is unavailable.
 */
export const NetworkProvider: React.FC<NetworkProviderProps> = ({ children }) => {
  const copy = useReleaseCopy(), { bottom } = useSafeAreaInsets();
  const [networkState, setNetworkState] = useState<NetworkContextType>({
    isConnected: true,
    isInternetReachable: true,
    connectionType: null,
  });
  const [showBanner, setShowBanner] = useState(false);
  const bannerAnim = useRef(new Animated.Value(0)).current;
  const checkIntervalRef = useRef<NodeJS.Timeout | null>(null);

  const checkNetwork = async () => {
    // If expo-network is not available, assume connected
    if (!Network || !Network.getNetworkStateAsync) {
      setNetworkState({
        isConnected: true,
        isInternetReachable: true,
        connectionType: null,
      });
      return;
    }

    try {
      const state = await Network.getNetworkStateAsync();
      const isConnected = state.isConnected ?? true;
      const isInternetReachable = state.isInternetReachable ?? true;
      
      setNetworkState({
        isConnected,
        isInternetReachable,
        connectionType: state.type ?? null,
      });

      // Show banner when offline
      if (!isConnected || !isInternetReachable) {
        if (!showBanner) {
          setShowBanner(true);
          Animated.timing(bannerAnim, {
            toValue: 1,
            duration: 300,
            useNativeDriver: true,
          }).start();
        }
      } else {
        // Hide banner when back online
        if (showBanner) {
          Animated.timing(bannerAnim, {
            toValue: 0,
            duration: 300,
            useNativeDriver: true,
          }).start(() => setShowBanner(false));
        }
      }
    } catch (error) {
      console.warn('[Network] Error checking network state:', error);
      // On error, assume connected to prevent false offline states
      setNetworkState({
        isConnected: true,
        isInternetReachable: true,
        connectionType: null,
      });
    }
  };

  useEffect(() => {
    // Only set up network monitoring if expo-network is available
    if (!Network) {
      console.log('[NetworkContext] Running without network monitoring');
      return;
    }

    // Check initial state
    checkNetwork();

    // Poll network state every 10 seconds
    checkIntervalRef.current = setInterval(checkNetwork, 10000);

    // Also check when app comes to foreground
    const subscription = AppState.addEventListener('change', (nextAppState: AppStateStatus) => {
      if (nextAppState === 'active') {
        checkNetwork();
      }
    });

    return () => {
      if (checkIntervalRef.current) {
        clearInterval(checkIntervalRef.current);
      }
      subscription.remove();
    };
  }, [showBanner]);

  const offlineText = networkState.isConnected ? copy('Your internet is not stable') : copy('No internet connection');
  return (
    <NetworkContext.Provider value={networkState}>
      {children}
      
      {/* Offline Banner */}
      {showBanner && (
        // Above the tab bar and never in the way of a tap: at the top it covered the Back button.
        <Animated.View pointerEvents="none"
          style={[
            styles.banner,
            { bottom: bottom + 68 },
            {
              opacity: bannerAnim,
              transform: [{
                translateY: bannerAnim.interpolate({
                  inputRange: [0, 1],
                  outputRange: [50, 0],
                }),
              }],
            },
          ]}
          accessibilityRole="alert"
          accessibilityLabel={offlineText}
        >
          <Ionicons name="cloud-offline" size={18} color="#fff" />
          <Text style={styles.bannerText}>
            {offlineText}
          </Text>
        </Animated.View>
      )}
    </NetworkContext.Provider>
  );
};

const styles = StyleSheet.create({
  banner: {
    position: 'absolute',
    left: 16,
    right: 16,
    backgroundColor: '#EF4444',
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
    zIndex: 9999,
  },
  bannerText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
    flex: 1,
  },
});

export default NetworkProvider;
