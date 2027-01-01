import { matchesDemoRestaurantQuery, shouldOfferDemoRestaurant } from '../lib/demoPlace';
import { useReleaseCopy } from '../hooks/useReleaseCopy';
import { searchAcrossProviders } from '../lib/placeSearch';
import { canonicalPlaceId, distanceKm, validCoordinates, isDiningSearch, submittedSearchContext, SearchContext } from '../lib/searchIntent';
import { fetchDiscoveryEvidence, DINING_NEEDS, matchNeed } from '../lib/discoveryEvidence';
import { currentEvidenceSignals } from '../lib/placeEvidence';
import React, { useState, useEffect, useRef, } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Image,
  Dimensions,
  ActivityIndicator,
  TextInput,
  ScrollView,
  Linking,
  Share,
  Animated,
  Keyboard,
  Platform,
  Alert,
  Modal,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { streetMapProps, TILES_IN_STYLE } from '../lib/streetMap';
import { useBackKey } from '../hooks/useBackKey';
import MapLibreGL from '@maplibre/maplibre-react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import BottomSheet, { BottomSheetFlatList, BottomSheetScrollView } from '@gorhom/bottom-sheet';
import { supabase } from '../lib/supabaseClient';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useThemeContext } from '../contexts/ThemeContext';
import { useAuth } from '../contexts/AuthContext';
import { fetchPlacesInBounds, } from '../lib/placeService';
import { getCachedAppSettings, setAppSetting } from '../lib/settingsPreferences';
import PlaceReviewGrid from '../components/PlaceReviewGrid';
import { usePlacePreviewSummaries } from '../hooks/usePlacePreviewSummaries';
import { onReviewSaved } from '../lib/reviewUpdates';
import { loadReviewSummaries } from '../lib/reviewSummaryLoader';
import { placePreviewImage, realPlacePhotos } from '../lib/placePreviewImage';
import { formatPlaceDistance } from '../lib/placeDistance';
import { buildPlaceReviewSummary } from '../lib/placeReviewSummary';
import { searchSuggestions as searchPlaceSuggestions, searchAddresses, prefetchNearbyPlaces, searchPrefetchedPlaces, SearchResult } from '../lib/searchService';
import { parseSearchQuery } from '../lib/smartQueryParser';
import { fetchWeatherData, WeatherData } from '../lib/weatherService';
// Integrated Discovery Components
import { StoriesRow } from '../components/StoriesRow';
import HomePage from '../components/home/HomePage';
import { useStepColors } from '../components/steps/StepScreen';
import { useCatalogCopy } from '../hooks/useCatalogCopy';
import { categoryName } from '../lib/categoryName';
import { useTranslation } from 'react-i18next';
import { withScreenErrorBoundary } from '../components/ScreenErrorBoundary';

const { width, } = Dimensions.get('window');

// ============================================
// CONSTANTS
// ============================================

// Debug flag for place fetching - set to true to see metrics
const DEBUG_PLACES = false;

// ============================================
// BOTTOM SHEET LAYOUT CONSTRAINTS (LOCKED)
// ============================================
// These values ensure the bottom sheet NEVER overlaps the fixed header elements
// Fixed header includes: search bar, category chips, and "Search this area" button
// This is a PERMANENT constraint - DO NOT change without explicit approval
//
// iOS Layout:
//   - Search bar: top 60px, height 44px → ends at 104px
//   - Category chips: top 116px, height ~36px → ends at ~152px  
//   - "Search this area" button: top 170px, height ~40px → ends at ~210px
//   - Add 10px padding below button = 220px total
//
// The topInset prop tells the bottom sheet where to STOP at the top
// This prevents the sheet from overlapping the fixed header elements
/** Where the map opens when we do not know where the person is. */
const START_POINT: [number, number] = [-97.7431, 30.2672];
const BOTTOM_SHEET_TOP_INSET = Platform.OS === 'ios' ? 220 : 200;

// Map Styles Configuration
const MAP_STYLES = {
  osm: {
    name: 'Standard',
    type: 'raster',
    tileUrl: 'https://a.tile.openstreetmap.org/{z}/{x}/{y}.png',
    icon: 'map',
  },
  dark: {
    name: 'Dark',
    type: 'raster',
    tileUrl: 'https://a.tile.openstreetmap.org/{z}/{x}/{y}.png',
    icon: 'moon',
  },
  satellite: {
    name: 'Satellite',
    type: 'raster',
    tileUrl: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    icon: 'image',
  },
};

function mapLayerSettingToStyleKey(layer: 'standard' | 'dark' | 'satellite'): keyof typeof MAP_STYLES {
  return layer === 'standard' ? 'osm' : layer;
}

function styleKeyToMapLayerSetting(key: keyof typeof MAP_STYLES): 'standard' | 'dark' | 'satellite' {
  return key === 'osm' ? 'standard' : key;
}

// Kinds people look for on a map.
const categories = ['All', 'Restaurants', 'Cafes', 'Bars', 'Gas', 'Shopping', 'RV & Camping', 'Hotels'];

// Searchable categories for autocomplete
const SEARCHABLE_CATEGORIES = [
  { name: 'Restaurants', icon: 'restaurant', type: 'category' },
  { name: 'Cafes', icon: 'cafe', type: 'category' },
  { name: 'Coffee Shops', icon: 'cafe', type: 'category' },
  { name: 'Bars', icon: 'beer', type: 'category' },
  { name: 'Nightlife', icon: 'moon', type: 'category' },
  { name: 'Shopping', icon: 'cart', type: 'category' },
  { name: 'Entertainment', icon: 'film', type: 'category' },
  { name: 'Services', icon: 'briefcase', type: 'category' },
  { name: 'Health', icon: 'fitness', type: 'category' },
  { name: 'Beauty', icon: 'sparkles', type: 'category' },
  // RV & Camping
  { name: 'RV & Camping', icon: 'bonfire', type: 'category' },
  { name: 'Campgrounds', icon: 'bonfire', type: 'category' },
  { name: 'RV Parks', icon: 'car', type: 'category' },
  { name: 'Dump Stations', icon: 'water', type: 'category' },
  { name: 'Propane', icon: 'flame', type: 'category' },
  // Gas & Automotive
  { name: 'Gas', icon: 'car', type: 'category' },
  { name: 'Gas Stations', icon: 'car', type: 'category' },
  { name: 'Fuel', icon: 'car', type: 'category' },
  // Hotels & Lodging
  { name: 'Hotels', icon: 'bed', type: 'category' },
  // Theme Parks
  { name: 'Theme Parks', icon: 'happy', type: 'category' },
  { name: 'Rides', icon: 'rocket', type: 'category' },
  // Amenities
  { name: 'Restrooms', icon: 'water', type: 'category' },
  { name: 'Showers', icon: 'water', type: 'category' },
  { name: 'Laundromat', icon: 'shirt', type: 'category' },
];

// Storage keys for user preferences
const STORAGE_KEYS = {
  RECENT_SEARCHES: '@tavvy_recent_searches',
  CATEGORY_VIEWS: '@tavvy_category_views',
  PLACE_VIEWS: '@tavvy_place_views',
  PARKING_LOCATION: '@tavvy_parking_location',
  SAVED_LOCATIONS: '@tavvy_saved_locations',
};

// ============================================
// TYPE DEFINITIONS
// ============================================

interface Signal {
  bucket: string;
  tap_total: number;
}

interface Place {
  id: string;
  name: string;
  address_line1: string;
  city?: string;
  state_region?: string;
  category: string;
  primary_category?: string;
  latitude: number;
  longitude: number;
  lat?: number;
  lng?: number;
  distance?: number;
  current_status?: string;
  cover_image_url?: string;
  phone?: string;
  website?: string;
  instagram_url?: string;
  description?: string;
  signals?: Signal[];
  photos?: string[];
}

interface SearchSuggestion {
  id: string;
  type: 'place' | 'category' | 'location' | 'recent' | 'address';
  title: string;
  subtitle?: string;
  icon: string;
  data?: any;
}

interface AddressInfo {
  displayName: string;
  shortName: string;
  coordinates: [number, number];
  road?: string;
  city?: string;
  state?: string;
  country?: string;
  postcode?: string;
}

interface ParkingLocation {
  coordinates: [number, number];
  address?: string;
  savedAt: number;
  note?: string;
}

interface SavedLocation {
  id: string;
  name: string;
  coordinates: [number, number];
  address: string;
  icon: string;
  createdAt: number;
}

interface GeocodingResult {
  display_name: string;
  lat: string;
  lon: string;
  type: string;
  address?: {
    road?: string;
    city?: string;
    state?: string;
    country?: string;
    postcode?: string;
  };
}



// ============================================
// MAIN COMPONENT
// ============================================

// Search-card photo header (mirrors web SignalCard): real photos swipe with a counter and
// step buttons, the name and facts sit on a dark shade; an illustration is a single labeled image.
function CardHero({ photos, isCategory, name, meta, address, onPress, surface, copy }: {
  photos: string[]; isCategory: boolean; name: string; meta: string; address: string; onPress: () => void; surface: string; copy: (message: string) => string;
}) {
  const [index, setIndex] = useState(0);
  const [width, setWidth] = useState(0);
  const scrollRef = useRef<ScrollView>(null);
  const uris = photos.map(src => src.startsWith('/') ? 'https://tavvy.com' + src : src);
  const current = Math.min(index, uris.length - 1);
  const step = (direction: number) => { const next = Math.max(0, Math.min(uris.length - 1, current + direction)); scrollRef.current?.scrollTo({ x: next * width, animated: true }); setIndex(next); };
  const badge = { color: '#fff', fontSize: 12, fontWeight: '600' as const };
  return (
    <View onLayout={event => setWidth(Math.round(event.nativeEvent.layout.width))} style={{ width: '100%', height: 172, backgroundColor: surface, overflow: 'hidden' }}>
      {width > 0 && <ScrollView ref={scrollRef} horizontal pagingEnabled showsHorizontalScrollIndicator={false} onMomentumScrollEnd={event => setIndex(Math.min(uris.length - 1, Math.max(0, Math.round(event.nativeEvent.contentOffset.x / width))))} accessibilityLabel={`${name} · ${copy(isCategory ? 'Category illustration' : 'Photos')}`}>
        {uris.map((uri, i) => <Image key={uri + i} source={{ uri }} style={{ width, height: 172 }} resizeMode="cover" accessibilityLabel={isCategory ? copy('Category illustration') : `${name} · ${i + 1} / ${uris.length}`} />)}
      </ScrollView>}
      <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: 0, height: 92, backgroundColor: 'rgba(0,0,0,.42)' }} />
      <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: 92, bottom: 0, backgroundColor: 'rgba(0,0,0,.14)' }} />
      <TouchableOpacity activeOpacity={0.9} onPress={onPress} style={{ position: 'absolute', left: 14, top: 12, right: 14 }} accessibilityRole="button" accessibilityLabel={name}>
        <Text style={{ color: '#fff', fontSize: 21, lineHeight: 25, fontWeight: '700', letterSpacing: -0.3 }}>{name}</Text>
        <Text style={{ color: 'rgba(255,255,255,.94)', fontSize: 13, lineHeight: 18, marginTop: 3 }}>{meta}</Text>
        {!!address && <Text style={{ color: 'rgba(255,255,255,.88)', fontSize: 12, lineHeight: 17, marginTop: 1 }}>{address}</Text>}
      </TouchableOpacity>
      {isCategory ? <Text style={[badge, { position: 'absolute', left: 12, bottom: 12, backgroundColor: 'rgba(0,0,0,.55)', borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4, overflow: 'hidden' }]}>{copy('Illustration')}</Text>
        : uris.length > 1 && (
        <View style={{ position: 'absolute', right: 10, bottom: 10, flexDirection: 'row', alignItems: 'center', gap: 2, backgroundColor: 'rgba(0,0,0,.55)', borderRadius: 20, padding: 2 }}>
          <TouchableOpacity disabled={current === 0} onPress={() => step(-1)} accessibilityRole="button" accessibilityLabel={copy('Previous photo')} style={{ width: 32, height: 32, alignItems: 'center', justifyContent: 'center', opacity: current === 0 ? 0.35 : 1 }}><Ionicons name="chevron-back" size={16} color="#fff" /></TouchableOpacity>
          <Text style={[badge, { paddingHorizontal: 4, fontVariant: ['tabular-nums'] }]} accessibilityLiveRegion="polite">{current + 1} / {uris.length}</Text>
          <TouchableOpacity disabled={current === uris.length - 1} onPress={() => step(1)} accessibilityRole="button" accessibilityLabel={copy('Next photo')} style={{ width: 32, height: 32, alignItems: 'center', justifyContent: 'center', opacity: current === uris.length - 1 ? 0.35 : 1 }}><Ionicons name="chevron-forward" size={16} color="#fff" /></TouchableOpacity>
        </View>
      )}
    </View>
  );
}

function HomeScreen({ navigation, route }: { navigation: any; route?: any }) {
  const copy = useReleaseCopy();
  const { i18n } = useTranslation();
  // Theme context for dark mode support
  const { theme, isDark } = useThemeContext();
  const c = useStepColors(), word = useCatalogCopy(), unit = getCachedAppSettings().distanceUnit === 'km' ? 'kilometers' : 'miles';
  
  // Auth context for current user
  const { user, } = useAuth();
  
  // View mode: 'standard' (default) or 'map' (search/swipe triggered)
  const insets = useSafeAreaInsets(), overlayTop = Platform.OS === 'ios' ? 60 : insets.top + 8;
  const [viewMode, setViewMode] = useState<'standard' | 'map'>("standard");
  
  // Data states - start with empty arrays, will be populated from database
  const [places, setPlaces] = useState<Place[]>([]);
  const [filteredPlaces, setFilteredPlaces] = useState<Place[]>([]);
  const [loading, setLoading] = useState(true);
  
  // Search states
  const [searchQuery, setSearchQuery] = useState('');
  const [searchLocation, setSearchLocation] = useState('');
  const [searchScopeLabel, setSearchScopeLabel] = useState('Any location');
  const [searchError, setSearchError] = useState('');
  const [showDemoFallback, setShowDemoFallback] = useState(false);
  const [diningNeed, setDiningNeed] = useState('');
  const [searchDining, setSearchDining] = useState(false);
  const submittedSearchRef = useRef(0);
  const activeSearchContext = useRef<SearchContext>({});
  const [prefetchedPlaces, setPrefetchedPlaces] = useState<SearchResult[]>([]); // Pre-fetched nearby places for instant search
  const searchDebounceRef = useRef<NodeJS.Timeout | null>(null);
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const [searchSuggestions, setSearchSuggestions] = useState<SearchSuggestion[]>([]);
  const [isSearchingAddress, setIsSearchingAddress] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState("All");
  const [selectedPlace, setSelectedPlace] = useState<Place | null>(null);
  const [targetLocation, setTargetLocation] = useState<[number, number] | null>(null);
  const [resultBounds, setResultBounds] = useState<[[number, number], [number, number]] | null>(null); // [north-east, south-west] of the first results
  const [searchedAddressName, setSearchedAddressName] = useState<string>('');
  const [searchedAddress, setSearchedAddress] = useState<AddressInfo | null>(null);
  
  // Category results view states
  const [showCategoryResults, setShowCategoryResults] = useState(false);
  const [categoryResultsPlaces, setCategoryResultsPlaces] = useState<Place[]>([]);
  const previewSummaries = usePlacePreviewSummaries([...filteredPlaces, ...categoryResultsPlaces]);
  // A place reviewed from these results shows its new numbers when the person comes back.
  useEffect(() => onReviewSaved(savedId => {
    const place = filteredPlaces.find(item => item.id === savedId && (item as any).reviewSummary) as any;
    if (!place) return;
    void loadReviewSummaries([{ id: place.id, category: place.tavvy_category || place.category, subcategory: place.subcategory }]).then(result => {
      const reviewSummary = result[place.id];
      if (reviewSummary?.status === 'ready') setFilteredPlaces(current => current.map(item => item.id === place.id ? { ...item, reviewSummary, evidenceStatus: 'ready' } as Place : item));
    });
  }), [filteredPlaces]);
  const [isLoadingCategoryResults, setIsLoadingCategoryResults] = useState(false);
  
  // Location states
  const [userLocation, setUserLocation] = useState<[number, number] | null>(null);
  const [locationName, setLocationName] = useState<string>('');
  
  // User location pulse animation
  const pulseAnim = useRef(new Animated.Value(1)).current;
  
  // Map states - style follows the user's explicit Settings > Default Map Layer choice,
  // never the device's light/dark theme (osm/standard unless the user picked otherwise).
  const [mapStyle, setMapStyleState] = useState<keyof typeof MAP_STYLES>(
    mapLayerSettingToStyleKey(getCachedAppSettings().defaultMapLayer)
  );
  const setMapStyle = (key: keyof typeof MAP_STYLES) => {
    setMapStyleState(key);
    setAppSetting('defaultMapLayer', styleKeyToMapLayerSetting(key));
  };
  const [currentMapBounds, setCurrentMapBounds] = useState<{
    minLat: number;
    maxLat: number;
    minLng: number;
    maxLng: number;
  } | null>(null);
  const [showSearchThisArea, setShowSearchThisArea] = useState(false);
  const [isSearchingArea, setIsSearchingArea] = useState(false);
  const [bottomSheetIndex, setBottomSheetIndex] = useState(1); // Track bottom sheet position (0=collapsed, 1=mid, 2=expanded)
  
  // Floating icon popup states
  const [showWeatherPopup, setShowWeatherPopup] = useState(false);
  const [showMapLayerPopup, setShowMapLayerPopup] = useState(false);
  
  // Weather data - fetched from real API
  const [weatherData, setWeatherData] = useState<WeatherData | null>(null);
  const [isLoadingWeather, setIsLoadingWeather] = useState(false);
  
  // Personalization states
  
  // Trending items from multiple sources
  
  // Explore Tavvy items (Atlas, Ride, Airport, Happening Now)
  
  // How Tavvy Works section - collapsed by default per v1 spec
  // Home = action, not explanation
  
  // Parking and saved locations
  const [parkingLocation, setParkingLocation] = useState<ParkingLocation | null>(null);
  const [savedLocations, setSavedLocations] = useState<SavedLocation[]>([]);
  const [recentSearches, setRecentSearches] = useState<string[]>([]);
  
  // Refs
  const cameraRef = useRef<any>(null);
  const bottomSheetRef = useRef<BottomSheet>(null);
  const categoryBottomSheetRef = useRef<BottomSheet>(null);
  const placesFlatListRef = useRef<any>(null);
  const categoryFlatListRef = useRef<any>(null);

  // ============================================
  // INITIALIZATION
  // ============================================

  useEffect(() => {
    initializeApp();
    
    // Cleanup debounce timer on unmount
    return () => {
      if (searchDebounceRef.current) {
        clearTimeout(searchDebounceRef.current);
      }
    };
  }, []);

  // Pulse animation for user location dot
  useEffect(() => {
    const startPulseAnimation = () => {
      Animated.loop(
        Animated.sequence([
          Animated.timing(pulseAnim, {
            toValue: 1.5,
            duration: 1500,
            useNativeDriver: true,
          }),
          Animated.timing(pulseAnim, {
            toValue: 1,
            duration: 1500,
            useNativeDriver: true,
          }),
        ])
      ).start();
    };
    startPulseAnimation();
  }, [pulseAnim]);

  // NOTE: Map style is now fixed to 'osm' (standard) regardless of device theme
  // Users can still manually switch map styles via the map layer popup
  // Removed auto-switch behavior per user requirement

  // Handle camera movement when targetLocation changes
  useEffect(() => {
    if (targetLocation && viewMode === 'map') {
      
      const attempts = [100, 300, 600, 1000];
      const timeoutIds: NodeJS.Timeout[] = [];
      
      attempts.forEach((delay) => {
        const timeoutId = setTimeout(() => {
          if (cameraRef.current) {
            try {
              // Several results: show them together above the list. One place or an address: go close.
              if (resultBounds) cameraRef.current.fitBounds(resultBounds[0], resultBounds[1], [190, 40, Dimensions.get('window').height * 0.5, 40], 500);
              else cameraRef.current.setCamera({
                centerCoordinate: targetLocation,
                zoomLevel: 16,
                animationDuration: 500,
              });
            } catch (e) {
            }
          }
        }, delay);
        timeoutIds.push(timeoutId);
      });
      
      return () => timeoutIds.forEach(id => clearTimeout(id));
    }
  }, [targetLocation, resultBounds, viewMode]);

  const initializeApp = async () => {
    loadRecentSearches();
    loadParkingLocation();
    loadSavedLocations();
    requestLocationPermission(false);
  };

  const goToFeature = (id: string) => {
    switch (id) {
      case "rides": navigation.navigate('RidesBrowse'); break;
      case "restaurants": handleCategorySelect("Restaurants"); switchToMapMode(); break;
      case "universes": navigation.navigate("Apps", { screen: 'UniverseDiscovery' }); break;
      case "hotels": handleCategorySelect("Hotels"); switchToMapMode(); break;
      case "cities": navigation.navigate('CitiesBrowse'); break;
      case 'rv-camping': navigation.navigate('RVCampingBrowse'); break;
      case "signals": navigation.navigate('SignalSearch'); break;
      case "atlas": navigation.navigate("Apps", { screen: 'AtlasMain' }); break;
      case "pros": navigation.navigate("Pros"); break;
      default: break;
    }
  };

  const loadRecentSearches = async () => {
    try {
      const stored = await AsyncStorage.getItem(STORAGE_KEYS.RECENT_SEARCHES);
      if (stored) {
        setRecentSearches(JSON.parse(stored));
      }
    } catch (error) {
    }
  };

  const saveRecentSearch = async (query: string) => {
    try {
      const updated = [query, ...recentSearches.filter(s => s.toLowerCase() !== query.toLowerCase())].slice(0, 10);
      setRecentSearches(updated);
      await AsyncStorage.setItem(STORAGE_KEYS.RECENT_SEARCHES, JSON.stringify(updated));
    } catch (error) {
    }
  };

  /**
   * Load weather data for user's location
   */
  const showTemp = (fahrenheit: number) => `${Math.round(getCachedAppSettings().distanceUnit === 'miles' ? fahrenheit : (fahrenheit - 32) * 5 / 9)}°`;
  const loadWeatherData = async (coords: [number, number]) => {
    setIsLoadingWeather(true);
    try {
      const data = await fetchWeatherData(coords[1], coords[0]); // lat, lng
      if (data) {
        setWeatherData(data);
      }
    } catch (error) {
    } finally {
      setIsLoadingWeather(false);
    }
  };

  /**
   * Center map on user's current location
   */
  const centerOnUserLocation = () => {
    if (userLocation && cameraRef.current) {
      cameraRef.current.setCamera({
        centerCoordinate: userLocation,
        zoomLevel: 14,
        animationDuration: 500,
      });
    }
  };

  // ============================================
  // PARKING LOCATION
  // ============================================

  const loadParkingLocation = async () => {
    try {
      const stored = await AsyncStorage.getItem(STORAGE_KEYS.PARKING_LOCATION);
      if (stored) {
        setParkingLocation(JSON.parse(stored));
      }
    } catch (error) {
    }
  };

  const saveParkingLocation = async (location?: [number, number], address?: string) => {
    try {
      const coords = location || userLocation;
      if (!coords) {
        Alert.alert(copy('We could not find where you are. Turn on location on your phone and try again.'));
        return;
      }
      
      const parking: ParkingLocation = {
        coordinates: coords,
        address: address || 'Current Location',
        savedAt: Date.now(),
      };
      
      setParkingLocation(parking);
      await AsyncStorage.setItem(STORAGE_KEYS.PARKING_LOCATION, JSON.stringify(parking));
      Alert.alert(copy('Parking saved'), copy('Tap the car on the map when you want to go back to it.'));
    } catch (error) {
    }
  };

  const clearParkingLocation = async () => {
    try {
      setParkingLocation(null);
      await AsyncStorage.removeItem(STORAGE_KEYS.PARKING_LOCATION);
    } catch (error) {
    }
  };

  const navigateToParking = () => {
    if (!parkingLocation) return;
    
    const [lon, lat] = parkingLocation.coordinates;
    const url = Platform.select({
      ios: `maps://app?daddr=${lat},${lon}`,
      android: `google.navigation:q=${lat},${lon}`,
    });
    
    if (url) {
      Linking.openURL(url).catch(() => {
        Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${lat},${lon}`);
      });
    }
  };

  const getParkingDuration = () => parkingLocation ? new Date(parkingLocation.savedAt).toLocaleTimeString(i18n.language, { hour: 'numeric', minute: '2-digit' }) : '';

  // ============================================
  // SAVED LOCATIONS
  // ============================================

  const loadSavedLocations = async () => {
    try {
      const stored = await AsyncStorage.getItem(STORAGE_KEYS.SAVED_LOCATIONS);
      if (stored) {
        setSavedLocations(JSON.parse(stored));
      }
    } catch (error) {
    }
  };

  const saveLocation = async (name: string, coordinates: [number, number], address: string, icon: string = 'bookmark') => {
    try {
      const newLocation: SavedLocation = {
        id: Date.now().toString(),
        name,
        coordinates,
        address,
        icon,
        createdAt: Date.now(),
      };
      
      const updated = [...savedLocations, newLocation];
      setSavedLocations(updated);
      await AsyncStorage.setItem(STORAGE_KEYS.SAVED_LOCATIONS, JSON.stringify(updated));
      Alert.alert(copy('Address saved'), copy('Type its name in the search to find it again.'));
    } catch (error) {
    }
  };

  // ============================================
  // LOCATION HANDLING
  // ============================================

  // Nobody is asked for their location until they tap something that needs it.
  const requestLocationPermission = async (ask = true, openSettings = false) => {
    if (!getCachedAppSettings().locationSharing) {
      if (ask) setSearchError('Location sharing is off in Settings. Enter a city to find places.');
      setLoading(false);
      return;
    }
    try {
      // iOS asks only once. After a no, the tap has to lead to the Settings app or nothing would happen.
      if (openSettings) { const before = await Location.getForegroundPermissionsAsync(); if (before.status === 'denied' && !before.canAskAgain) { await Linking.openSettings(); return; } }
      const { status } = ask ? await Location.requestForegroundPermissionsAsync() : await Location.getForegroundPermissionsAsync();
      if (status === 'granted') {
        const location = await Location.getCurrentPositionAsync({ mayShowUserSettingsDialog: false });
        const coords: [number, number] = [location.coords.longitude, location.coords.latitude];
        setUserLocation(coords);
        setSearchError('');
        
        fetchPlaces(coords);
        loadWeatherData(coords);
        
        // Pre-fetch nearby places for instant autocomplete
        prefetchNearbyPlaces({ latitude: coords[1], longitude: coords[0] }, 100)
          .then(places => {
            setPrefetchedPlaces(places);
          })
          .catch(err => console.log('[HomeScreen] Pre-fetch error:', err));
        
        const [address] = await Location.reverseGeocodeAsync({
          latitude: location.coords.latitude,
          longitude: location.coords.longitude,
        });
        if (address) {
          setLocationName(`${address.city || ''}, ${address.region || ''}`);
        }
      } else {
        if (ask) setSearchError('Location is off. Enter a city to find places.'); setLoading(false);
      }
    } catch (error) {
      if (ask) setSearchError('Location is unavailable. Enter a city to find places.'); setLoading(false);
    }
  };

  // ============================================
  // DATA FETCHING
  // ============================================

  const fetchPlaces = async (location?: [number, number]) => {
    try {
      setLoading(true);

      // Default to San Francisco for simulator testing
      const defaultLng = -122.4194; // San Francisco
      const defaultLat = 37.7749;
      
      const centerLng = location?.[0] || userLocation?.[0] || defaultLng;
      const centerLat = location?.[1] || userLocation?.[1] || defaultLat;
      
      const latDelta = 0.1;
      const lngDelta = 0.1;
      
      const minLat = centerLat - latDelta;
      const maxLat = centerLat + latDelta;
      const minLng = centerLng - lngDelta;
      const maxLng = centerLng + lngDelta;

      // Use centralized placeService with hybrid strategy:
      // 1. Query canonical `places` table first (fast path)
      // 2. Fallback to `fsq_places_raw` if results < threshold
      // 3. Sort by distance from user location
      const result = await fetchPlacesInBounds({
        bounds: { minLat, maxLat, minLng, maxLng },
        userLocation: userLocation ? { latitude: userLocation[1], longitude: userLocation[0] } : undefined,
        limit: 150,
        fallbackThreshold: 40,
        sortByDistance: true,
      });

      // Debug logging (only when DEBUG_PLACES is true)
      if (DEBUG_PLACES) {
      }

      if (result.places.length > 0) {
        // Get signal aggregates for the places
        const placeIds = result.places.map(p => p.source_id);
        
        let signalAggregates: any[] = [];
        try {
          // Aggregate server-side via RPC — raw tap_activity pulls are silently
          // capped at 1000 rows by PostgREST, under-counting popular places.
          // The RPC takes uuid[]; fsq source_ids are not uuids and have no taps.
          const uuidPlaceIds = placeIds.filter(id =>
            /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)
          );
          if (uuidPlaceIds.length > 0) {
            const { data: tapCounts } = await supabase
              .rpc('get_places_tap_activity_counts', { p_place_ids: uuidPlaceIds });
            if (tapCounts && tapCounts.length > 0) {
              signalAggregates = tapCounts.map((row: any) => ({
                place_id: row.place_id,
                signal_label: row.signal_name,
                total_taps: Number(row.tap_count) || 0,
              }));
            }
          }
        } catch (e) {
        }

        // Map PlaceCard[] to existing Place[] shape for UI compatibility
        const processedPlaces = result.places
          .filter((place) => {
            return typeof place.longitude === 'number' && typeof place.latitude === 'number' && 
                   !isNaN(place.longitude) && !isNaN(place.latitude) && 
                   place.longitude !== 0 && place.latitude !== 0;
          })
          .map(place => {
            // Get signals for this place
            const placeSignals = signalAggregates
              .filter(s => s.place_id === place.source_id)
              .map(s => ({
                bucket: s.signal_label || 'Unknown',
                tap_total: s.total_taps || 0,
              }));

            // Map PlaceCard to existing Place interface
            return {
              ...place,
              id: canonicalPlaceId(place.id, place.source), // Use canonical identity for navigation
              name: place.name,
              latitude: place.latitude,
              longitude: place.longitude,
              address_line1: place.address || '',
              city: place.city || '',
              state_region: place.region || '',
              country: place.country || '',
              category: place.category || 'Other',
              phone: place.phone || '',
              website: place.website || '',
              instagram_url: place.instagram || '',
              signals: placeSignals,
              photos: place.photos || [],
            };
          });

        setPlaces(processedPlaces as Place[]);
        setFilteredPlaces(processedPlaces as Place[]);
      } else {
        setPlaces([]);
        setFilteredPlaces([]);
      }
    } catch (error) {
      console.error('Error fetching places:', error);
      setPlaces([]);
      setFilteredPlaces([]);
    } finally {
      setLoading(false);
    }
  };

  /**
   * Handle map region change - show "Search this Area" button only when map is moved
   */
  const handleMapRegionChange = (feature: any) => {
    if (!feature?.properties?.visibleBounds) return;
    
    const visibleBounds = feature.properties.visibleBounds;
    // visibleBounds is [[ne_lng, ne_lat], [sw_lng, sw_lat]]
    const [[neLng, neLat], [swLng, swLat]] = visibleBounds;
    
    const newBounds = {
      minLat: swLat,
      maxLat: neLat,
      minLng: swLng,
      maxLng: neLng,
    };
    
    // Only show "Search this area" if bounds have significantly changed from current
    if (currentMapBounds) {
      const latDiff = Math.abs(newBounds.minLat - currentMapBounds.minLat) + 
                      Math.abs(newBounds.maxLat - currentMapBounds.maxLat);
      const lngDiff = Math.abs(newBounds.minLng - currentMapBounds.minLng) + 
                      Math.abs(newBounds.maxLng - currentMapBounds.maxLng);
      
      // Only show button if map moved significantly (threshold ~0.01 degrees = ~1km)
      if (latDiff > 0.01 || lngDiff > 0.01) {
        setShowSearchThisArea(true);
      }
    }
    
    setCurrentMapBounds(newBounds);
  };

  /**
   * Handle "Search this Area" button press
   */
  const mapAreaContext = (bounds: NonNullable<typeof currentMapBounds>): SearchContext => {
    const coordinates = { latitude: (bounds.minLat+bounds.maxLat)/2, longitude: (bounds.minLng+bounds.maxLng)/2 };
    const radiusKm = Math.min(20000, Math.hypot(bounds.maxLat-bounds.minLat, (bounds.maxLng-bounds.minLng)*Math.cos(coordinates.latitude*Math.PI/180))*111.32/2);
    return { mode: 'map', coordinates, bounds, radiusKm };
  };
  const handleSearchThisArea = () => {
    if (!currentMapBounds) return;
    setSearchLocation(''); setShowSearchThisArea(false);
    void handleSearchSubmit(parseSearchQuery(searchQuery).placeName || '*', diningNeed, mapAreaContext(currentMapBounds));
  };

  // ============================================
  // SEARCH FUNCTIONS
  // ============================================

  const searchRequestId = useRef(0);
  const handleSearchInputChange = (text: string) => {
    const requestId = ++searchRequestId.current;
    setIsSearchingAddress(false);
    // Use functional update to prevent unnecessary re-renders
    setSearchQuery(text);
    
    // Clear previous debounce timer
    if (searchDebounceRef.current) {
      clearTimeout(searchDebounceRef.current);
    }
    
    if (text.trim().length === 0) {
      setSearchSuggestions([]);
      return;
    }

    // INSTANT: Search pre-fetched places first (sub-millisecond)
    if (prefetchedPlaces.length > 0 && !parseSearchQuery(text).isParsed && !searchLocation && activeSearchContext.current.mode !== 'map') {
      const instantResults = searchPrefetchedPlaces(text, prefetchedPlaces, 5);
      if (instantResults.length > 0) {
        const instantSuggestions: SearchSuggestion[] = instantResults.map(place => ({
          id: `place-${place.source_id}`,
          type: "place" as const,
          title: place.name,
          subtitle: [word(categoryName(place.subcategory || place.category)), place.city].filter(Boolean).join(' · '),
          icon: "location",
          data: {
            id: canonicalPlaceId(place.id, place.source),
            name: place.name,
            latitude: place.latitude,
            longitude: place.longitude,
            address_line1: place.address || '',
            city: place.city || '',
            category: place.category || 'Other',
            signals: [],
            photos: [],
          },
        }));
        setSearchSuggestions(instantSuggestions); // Show instant results immediately
      }
    }

    // Debounce search by 200ms for faster response (optimized)
    searchDebounceRef.current = setTimeout(async () => {
      const suggestions: SearchSuggestion[] = [];
      const query = text.toLowerCase();

      // CATEGORY SUGGESTIONS FIRST - Show matching categories at the top
      // This allows users to quickly select a category to see map results
      // Addresses the person saved (Home, Work…) come first.
      savedLocations.filter(saved => saved.name.toLowerCase().includes(query)).slice(0, 3).forEach(saved => suggestions.push({ id: `saved-${saved.id}`, type: 'address', title: saved.name, subtitle: saved.address, icon: 'bookmark', data: { display_name: saved.address, lat: String(saved.coordinates[1]), lon: String(saved.coordinates[0]) } }));
      const matchingCategories = SEARCHABLE_CATEGORIES
        .filter(kind => kind.name.toLowerCase().includes(query) || copy(kind.name).toLowerCase().includes(query))
        .slice(0, 3); // Show up to 3 matching categories
      
      matchingCategories.forEach(cat => {
        suggestions.push({
          id: `category-${cat.name}`,
          type: "category",
          title: cat.name,
          subtitle: copy('See them on the map'),
          icon: cat.icon,
          data: cat,
        });
      });

      try {
        const searchResults = await searchPlaceSuggestions(text, 8, userLocation ? { latitude: userLocation[1], longitude: userLocation[0] } : undefined, submittedSearchContext(text, activeSearchContext.current, userLocation ? { latitude: userLocation[1], longitude: userLocation[0] } : undefined, searchLocation));
        for (const place of searchResults) suggestions.push({ id: `place-${place.id}`, type: "place", title: place.name,
          subtitle: [word(categoryName(place.subcategory || place.category)), place.city, place.region].filter(Boolean).join(' · '), icon: "location",
          data: { ...place, id: canonicalPlaceId(place.id, place.source), address_line1: place.address || '', state_region: place.region || '', signals: [], photos: realPlacePhotos(place) } });
      } catch (error) {
        if (requestId === searchRequestId.current) setSearchError(error instanceof Error ? error.message : 'Search is temporarily unavailable.');
      }

    // NOTE: Categories are now added at the TOP of suggestions (see above)
    // This ensures users see category options first when searching

    // Add recent searches
    const matchingRecent = recentSearches
      .filter(s => s.toLowerCase().includes(query))
      .slice(0, 2);
    
    matchingRecent.forEach(search => {
      suggestions.push({
        id: `recent-${search}`,
        type: "recent",
        title: search,
        subtitle: copy('You searched this before'),
        icon: "time",
      });
    });

    // Remove duplicates based on ID
    const uniqueSuggestions = suggestions.filter((suggestion, index, self) =>
      index === self.findIndex((s) => s.id === suggestion.id)
    );
    
    if (requestId !== searchRequestId.current) return;
    setSearchSuggestions(uniqueSuggestions);

    // Always search for addresses when query is long enough (using optimized location-biased search)
    if (text.length >= 3 && !parseSearchQuery(text).isParsed && !searchLocation) {
      setIsSearchingAddress(true);
      try {
        // Use optimized searchAddresses with location bias for faster, more relevant results
        const addressResults = await searchAddresses(
          text,
          5,
          userLocation ? { latitude: userLocation[1], longitude: userLocation[0] } : undefined
        );
        
        addressResults.forEach((result, index) => {
          suggestions.push({
            id: `address-${index}`,
            type: "address",
            title: result.shortName,
            subtitle: result.displayName,
            icon: "navigate",
            data: {
              display_name: result.displayName,
              lat: String(result.latitude),
              lon: String(result.longitude),
            },
          });
        });
        
        // Remove duplicates after adding addresses
        const finalUniqueSuggestions = suggestions.filter((suggestion, index, self) =>
          index === self.findIndex((s) => s.id === suggestion.id)
        );
        if (requestId === searchRequestId.current) setSearchSuggestions(finalUniqueSuggestions);
      } catch (error) {
      } finally {
        if (requestId === searchRequestId.current) setIsSearchingAddress(false);
      }
    }
    }, 200); // End of debounce setTimeout (optimized from 300ms)
  };

  const handleSearchFocus = () => {
    setIsSearchFocused(true);
  };

  const handleSearchBlur = () => {
    setTimeout(() => {
      setIsSearchFocused(false);
    }, 200);
  };

  const handleSearchSubmit = async (query = searchQuery, need = diningNeed, context?: SearchContext) => {
    // Submitted results own the screen; late autocomplete must not reopen it.
    ++searchRequestId.current;
    if (searchDebounceRef.current) { clearTimeout(searchDebounceRef.current); searchDebounceRef.current = null; }
    setIsSearchingAddress(false);
    setSearchSuggestions([]);
    const requestId = ++submittedSearchRef.current; setShowDemoFallback(false);
    if (matchesDemoRestaurantQuery(query)) {
      Keyboard.dismiss(); setIsSearchFocused(false); setLoading(false); navigation.navigate('DemoRestaurant' as never); return;
    }
    if (!query.trim()) { setLoading(false); return; }
    Keyboard.dismiss(); setIsSearchFocused(false); setSearchSuggestions([]); setLoading(true); setSearchError('');
    saveRecentSearch(query.trim()); setSearchQuery(query); setShowCategoryResults(false); switchToMapMode();
    const searchContext: SearchContext = context || submittedSearchContext(query, activeSearchContext.current, userLocation ? { latitude: userLocation[1], longitude: userLocation[0] } : undefined, searchLocation);
    try {
      const response = await searchAcrossProviders(query, 50, searchContext);
      const dining = isDiningSearch(response.intent.query) || response.places.some(place => isDiningSearch(`${place.category} ${place.subcategory}`));
      if (requestId !== submittedSearchRef.current) return;
      const demoFallback = shouldOfferDemoRestaurant(query, response.places, response.partial);
      setShowDemoFallback(demoFallback);
      const initialPlaces = response.places.filter(place => Number.isFinite(place.latitude) && Number.isFinite(place.longitude)).map(place => ({
        ...place, address_line1: place.address || '', state_region: place.region || '', category: place.subcategory || place.category || "Place",
        signals: [], currentSignals: [], reviewSummary: buildPlaceReviewSummary(null, { category: place.tavvy_category || place.category, subcategory: place.subcategory }, place.id.startsWith('fsq:') ? 'empty' : 'loading'), evidenceStatus: place.id.startsWith('fsq:') ? 'empty' : 'loading',
        photos: realPlacePhotos(place),
      }));
      activeSearchContext.current = searchContext; setSearchDining(dining); setDiningNeed(dining ? need : ''); setSearchScopeLabel(response.intent.label);
      setFilteredPlaces(initialPlaces as unknown as Place[]); setLoading(false);
      const first = initialPlaces.slice(0, 12), lngs = first.map(place => place.longitude!), lats = first.map(place => place.latitude!);
      setResultBounds(first.length > 1 && ['named', 'current'].includes(response.intent.kind) ? [[Math.max(...lngs), Math.max(...lats)], [Math.min(...lngs), Math.min(...lats)]] : null);
      if (initialPlaces[0] && response.intent.kind !== 'map') setTargetLocation([initialPlaces[0].longitude!, initialPlaces[0].latitude!]);
      const evidence = await fetchDiscoveryEvidence(response.places.filter(place => !place.id.startsWith('fsq:')).map(place => ({ id: place.id, category: place.tavvy_category || place.category, subcategory: place.subcategory })));
      const ranked = response.places.filter(place => Number.isFinite(place.latitude) && Number.isFinite(place.longitude)).map(place => {
        const current = evidence.get(place.id); const matching = dining && need ? matchNeed(current, need) : undefined;
        const currentSignals = current ? currentEvidenceSignals(current) : [];
        return { ...place, address_line1: place.address || '', state_region: place.region || '', category: place.subcategory || place.category || "Place",
          signals: currentSignals.map(signal => ({ bucket: signal.label, tap_total: signal.count, category: signal.category })), currentSignals,
          reviewSummary: buildPlaceReviewSummary(current, { category: place.tavvy_category || place.category, subcategory: place.subcategory }, current ? undefined : place.id.startsWith('fsq:') ? 'empty' : 'unavailable'),
          evidenceStatus: current?.dataStatus || (place.id.startsWith('fsq:') ? 'empty' : 'unavailable'), matchScore: matching?.score, matchReason: matching?.reason,
          photos: realPlacePhotos(place) };
      });
      if (dining && need) ranked.sort((a,b) => (b.matchScore ?? -1) - (a.matchScore ?? -1));
      if (requestId !== submittedSearchRef.current) return;
      activeSearchContext.current = searchContext; setSearchDining(dining); setDiningNeed(dining ? need : ''); setSearchScopeLabel(response.intent.label);
      setFilteredPlaces(ranked as unknown as Place[]);

      if (!ranked.length && !demoFallback) setSearchError(`No places found · ${response.intent.label}. Try another search or location.`);
    } catch (error) {
      if (requestId === submittedSearchRef.current) { setFilteredPlaces([]); setSearchError(error instanceof Error ? error.message : 'Search is temporarily unavailable.'); }
    } finally { if (requestId === submittedSearchRef.current) setLoading(false); }
  };

  const openAddPlace = () => navigation.navigate('Apps', { screen: 'UniversalAdd' });
  // The initial map load is a nearby fetch, not a search, so the scope reads "Near you" once the location is known.
  const scopeText = searchScopeLabel === 'Any location' ? (userLocation ? copy('Near you') : copy('Any location')) : searchScopeLabel;
  // One compact header instead of three stacked lines: title, "N places · scope", and the Add a place button.
  const addPlaceButton = <TouchableOpacity accessibilityRole="button" accessibilityLabel={copy('Add a place')} onPress={openAddPlace} style={[styles.addPlaceBtn, { backgroundColor: c.panel }]}><Ionicons name="add" size={20} color={c.link} /><Text style={[styles.addPlaceBtnText, { color: c.link }]}>{copy('Add a place')}</Text></TouchableOpacity>;
  const renderResultsHeader = (title: string, count: number) => <View style={styles.resultsHeader}>
    <View style={{ flex: 1, minWidth: 0 }}>
      <Text style={[styles.resultsTitle, { color: c.text }]} numberOfLines={1}>{title}</Text>
      <Text accessibilityLiveRegion="polite" style={[styles.resultsMeta, { color: c.muted }]} numberOfLines={1}>{scopeText}</Text>
    </View>
    {addPlaceButton}
  </View>;
  // Anything that can get a review is a place, so an empty (or thin) result always offers to add one.
  const renderAddPlacePrompt = () => <TouchableOpacity accessibilityRole="button" onPress={openAddPlace} style={[styles.addPlacePrompt, { backgroundColor: theme.surface, }]}>
    <View style={[styles.addPlacePromptIcon, { backgroundColor: c.soft }]}><Ionicons name="add-circle" size={22} color={c.link} /></View>
    <View style={{ flex: 1 }}><Text style={{ color: theme.text, fontWeight: '700' }}>{copy('Missing something?')}</Text><Text style={{ color: theme.textSecondary, fontSize: 15, lineHeight: 21, marginTop: 2 }}>{copy('Add it. A restaurant, a ride, even a public restroom.')}</Text></View>
    <Ionicons name="chevron-forward" size={18} color={theme.textSecondary} />
  </TouchableOpacity>;
  const renderSearchControls = () => <View style={{ paddingVertical: 4, gap: 8 }}>
    {(searchDining || isDiningSearch(searchQuery)) && <ScrollView horizontal showsHorizontalScrollIndicator={false}>{DINING_NEEDS.map(need => <TouchableOpacity key={need.id} accessibilityRole="button" accessibilityState={{ selected: diningNeed === need.id }} onPress={() => { const next = diningNeed === need.id ? '' : need.id; setDiningNeed(next); void handleSearchSubmit(searchQuery || "restaurants", next); }} style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 12, marginRight: 7, borderRadius: 22, backgroundColor: diningNeed === need.id ? theme.primary : theme.surface }}><Text style={{ color: diningNeed === need.id ? '#fff' : theme.text }}>{copy(need.label)}</Text></TouchableOpacity>)}</ScrollView>}
    {showDemoFallback && <TouchableOpacity accessibilityRole="button" accessibilityLabel={copy('View demo') + ' · Trattoria Tavvy'} onPress={() => navigation.navigate('DemoRestaurant' as never)} style={{ padding: 16, gap: 6, borderWidth: 1, borderColor: theme.border, borderRadius: 12, backgroundColor: theme.surface }}><Text style={{ color: theme.text, fontWeight: '700' }}>Trattoria Tavvy</Text><Text style={{ color: theme.textSecondary }}>{copy('Illustrative demo')}</Text><Text style={{ color: theme.primary }}>{copy('View demo')} →</Text></TouchableOpacity>}
    {!!searchError && <Text accessibilityRole="alert" style={{ color: theme.text }}>{copy(searchError)}</Text>}
  </View>;

  const handleSuggestionSelect = (suggestion: SearchSuggestion) => {
    Keyboard.dismiss();
    setIsSearchFocused(false);
    
    switch (suggestion.type) {
      case "place":
        // Navigate directly to place details screen
        const place = suggestion.data;
        handlePlacePress(place);
        break;
      case "category":
        void handleSearchSubmit(suggestion.data.name); break;
      case "address":
        const result = suggestion.data as GeocodingResult;
        const coords: [number, number] = [parseFloat(result.lon), parseFloat(result.lat)];
        setResultBounds(null);
        setTargetLocation(coords);
        setSearchedAddressName(suggestion.title);
        setSearchedAddress({
          displayName: result.display_name,
          shortName: suggestion.title,
          coordinates: coords,
          road: result.address?.road,
          city: result.address?.city,
          state: result.address?.state,
          country: result.address?.country,
          postcode: result.address?.postcode,
        });
        setSearchQuery(suggestion.title);
        switchToMapMode();
        break;
      case "recent":
        setSearchQuery(suggestion.title);
        void handleSearchSubmit(suggestion.title);
        break;
    }
  };

  const clearSearch = () => {
    setSearchQuery('');
    setSearchSuggestions([]);
    setTargetLocation(null);
    setSearchedAddress(null);
    setSearchedAddressName('');
    setDiningNeed(''); setSearchDining(false); setSearchError(''); setShowDemoFallback(false); activeSearchContext.current = {};
    setFilteredPlaces(places);
  };

  // ============================================
  // CATEGORY HANDLING
  // ============================================

  const handleCategorySelect = async (category: string) => {
    setSelectedCategory(category);
    
    if (category === 'All') {
      setFilteredPlaces(places);
      setShowCategoryResults(false);
    } else {
      // Show category results view with filter bottom sheet
      setShowCategoryResults(true);
      setIsLoadingCategoryResults(true);
      
      // Fetch places for this category from database
      await fetchCategoryPlaces(category);
    }
  };

  const fetchCategoryPlaces = async (category: string) => {
    setIsLoadingCategoryResults(true); setSearchError('');
    try {
      // Without a location, look where the map is. Otherwise "Bars" would list bars from anywhere in the world.
      const [lng, lat] = START_POINT, shown = viewMode === 'map' && currentMapBounds ? currentMapBounds : { minLat: lat - 0.05, maxLat: lat + 0.05, minLng: lng - 0.05, maxLng: lng + 0.05 };
      const response = await searchAcrossProviders(category, 50, userLocation || searchLocation ? { coordinates: userLocation ? { latitude: userLocation[1], longitude: userLocation[0] } : undefined, location: searchLocation || undefined } : mapAreaContext(shown));
      setSearchScopeLabel(response.intent.label);
      setCategoryResultsPlaces(response.places.filter(p => Number.isFinite(p.latitude) && Number.isFinite(p.longitude)).map(p => ({ ...p, address_line1: p.address || '', state_region: p.region || '', category: p.subcategory || p.category || "Place", signals: [], photos: realPlacePhotos(p) })) as unknown as Place[]);
    } catch (error) { setCategoryResultsPlaces([]); setSearchError(error instanceof Error ? error.message : 'Search is temporarily unavailable.'); }
    finally { setIsLoadingCategoryResults(false); }
  };

  const closeCategoryResults = () => {
    setShowCategoryResults(false);
    setSelectedCategory("All");
    setCategoryResultsPlaces([]);
  };

  // ============================================
  // VIEW MODE SWITCHING
  // ============================================

  const openMap = () => { if (!userLocation) void requestLocationPermission(); switchToMapMode(); };
  const switchToMapMode = () => {
    setViewMode('map');
    setSearchedAddress(null);
    setTargetLocation(null);
  };

  const switchToStandardMode = () => {
    setViewMode("standard");
    setSearchedAddress(null);
    setTargetLocation(null);
  };

  useBackKey(viewMode === 'map' || showCategoryResults ? () => { if (showCategoryResults) closeCategoryResults(); if (viewMode === 'map') switchToStandardMode(); } : undefined);

  // `view: 'map'` opens the map directly (deep links and other screens).
  useEffect(() => { if (route?.params?.view === 'map') switchToMapMode(); }, [route?.params?.view]);

  // Tapping the Discover tab while the map or a category sheet is open returns to the home page.
  const homeTabResetRef = useRef({ viewMode, showCategoryResults });
  homeTabResetRef.current = { viewMode, showCategoryResults };
  useEffect(() => {
    const tabs = navigation?.getParent?.();
    if (!tabs?.addListener) return;
    return tabs.addListener('tabPress', () => {
      if (!navigation.isFocused?.()) return;
      const { viewMode: mode, showCategoryResults: sheetOpen } = homeTabResetRef.current;
      if (mode === 'map') switchToStandardMode();
      if (sheetOpen) closeCategoryResults();
    });
  }, [navigation]);

  // ============================================
  // PLACE HANDLING
  // ============================================

  const handlePlacePress = (place: Place) => {
    setSelectedPlace(place);
    if (navigation?.navigate) {
      // Use the place ID directly - it's already in the correct format (source_id)
      const placeId = place.id;
      navigation.navigate('PlaceDetails', { placeId });
    }
  };

  const handleMarkerPress = (place: Place) => {
    setSelectedPlace(place);
    
    // Find the index of the place in the appropriate list
    if (showCategoryResults) {
      const index = categoryResultsPlaces.findIndex(p => p.id === place.id);
      if (index !== -1) {
        // Scroll to the place card
        setTimeout(() => {
          categoryFlatListRef.current?.scrollToIndex({
            index,
            animated: true,
            viewPosition: 0.5, // Center the item
          });
        }, 300); // Wait for bottom sheet to open
      }
      categoryBottomSheetRef.current?.snapToIndex(1);
    } else {
      const index = filteredPlaces.findIndex(p => p.id === place.id);
      if (index !== -1) {
        // Scroll to the place card
        setTimeout(() => {
          placesFlatListRef.current?.scrollToIndex({
            index,
            animated: true,
            viewPosition: 0.5, // Center the item
          });
        }, 300); // Wait for bottom sheet to open
      }
      bottomSheetRef.current?.snapToIndex(1);
    }
  };

  // ============================================
  // ACTION HANDLERS
  // ============================================

  const handleCall = (phone?: string) => {
    if (phone) {
      Linking.openURL(`tel:${phone}`);
    }
  };

  const handleDirections = (place: Place) => {
    const lat = place.latitude || place.lat;
    const lon = place.longitude || place.lng;
    if (lat && lon) {
      const url = Platform.select({
        ios: `maps://app?daddr=${lat},${lon}`,
        android: `google.navigation:q=${lat},${lon}`,
      });
      if (url) {
        Linking.openURL(url).catch(() => {
          Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${lat},${lon}`);
        });
      }
    }
  };

  const handleWebsite = (website?: string) => {
    if (website) {
      Linking.openURL(website);
    }
  };

  // Get icon name based on category
  const getMarkerIcon = (category?: string): string => {
    if (!category) return "location";
    const icons: Record<string, string> = {
      // Food & Drink
      restaurants: 'restaurant',
      restaurant: 'restaurant',
      'food': 'restaurant',
      'dining': 'restaurant',
      cafes: 'cafe',
      cafe: 'cafe',
      'coffee': 'cafe',
      'coffee shop': 'cafe',
      bars: 'beer',
      bar: 'beer',
      'nightlife': 'moon',
      'pub': 'beer',
      'brewery': 'beer',
      // Shopping
      shopping: 'cart',
      'retail': 'cart',
      'store': 'storefront',
      'mall': 'storefront',
      // Travel & Lodging
      'rv & camping': 'bonfire',
      'camping': 'bonfire',
      'outdoors': 'leaf',
      'parks': 'leaf',
      'park': 'leaf',
      hotels: 'bed',
      hotel: 'bed',
      'lodging': 'bed',
      // Gas & Automotive
      'gas': 'car',
      'gas station': 'car',
      'fuel': 'car',
      'automotive': 'car',
      // Entertainment
      'entertainment': 'game-controller',
      'arts': 'color-palette',
      'museum': "business",
      'theater': 'film',
      'cinema': 'film',
      // Services
      'services': 'construct',
      'health': 'medical',
      'medical': 'medical',
      'fitness': 'fitness',
      'gym': 'fitness',
      // Travel
      'travel': 'airplane',
      'airport': 'airplane',
      'transit': 'bus',
      // Attractions
      'attractions': 'star',
      'theme park': 'happy',
      'landmark': 'flag',
    };
    return icons[category.toLowerCase()] || "location";
  };



  // ============================================
  // RENDER: ADDRESS INFO CARD
  // ============================================

  const renderAddressInfoCard = () => {
    if (!searchedAddress) return null;

    const handleShare = async () => {
      try {
        const [lon, lat] = searchedAddress.coordinates;
        const message = `${searchedAddress.displayName}\nhttps://www.google.com/maps?q=${lat},${lon}`;
        
        await Share.share({
          message,
        });
      } catch (error) {
      }
    };

    const handleAddressDirections = () => {
      const [lon, lat] = searchedAddress.coordinates;
      const url = Platform.select({
        ios: `maps://app?daddr=${lat},${lon}`,
        android: `google.navigation:q=${lat},${lon}`,
      });
      
      if (url) {
        Linking.openURL(url).catch(() => {
          Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${lat},${lon}`);
        });
      }
    };

    const handleSaveParking = () => { void saveParkingLocation(searchedAddress.coordinates, searchedAddress.shortName); };
    const handleSaveLocation = () => {
      const save = (name: string) => void saveLocation(name, searchedAddress.coordinates, searchedAddress.displayName);
      Alert.alert(copy('Save this address as'), searchedAddress.shortName, [{ text: copy('Home'), onPress: () => save(copy('Home')) }, { text: copy('Work'), onPress: () => save(copy('Work')) }, { text: copy('Just save it'), onPress: () => save(searchedAddress.shortName) }], { cancelable: true });
    };

    const getDistance = (): string => {
      if (!userLocation || !searchedAddress?.coordinates) return '';
      const [lon1, lat1] = userLocation;
      const [lon2, lat2] = searchedAddress.coordinates;
      
      // Validate coordinates
      if (typeof lat1 !== 'number' || typeof lon1 !== 'number' || 
          typeof lat2 !== 'number' || typeof lon2 !== 'number' ||
          isNaN(lat1) || isNaN(lon1) || isNaN(lat2) || isNaN(lon2)) {
        return '';
      }
      
      const R = 3959;
      const dLat = (lat2 - lat1) * Math.PI / 180;
      const dLon = (lon2 - lon1) * Math.PI / 180;
      const a = Math.sin(dLat/2) * Math.sin(dLat/2) +
                Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
                Math.sin(dLon/2) * Math.sin(dLon/2);
      const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
      const distance = R * c;
      
      // Validate distance calculation
      if (!isFinite(distance) || isNaN(distance)) return '';
      
      const away = formatPlaceDistance(distance * 1609.34, unit);
      return away === 'Nearby' ? copy(away) : away;
    };

    const nearbyPlaces = places.filter(place => {
      const [lon, lat] = searchedAddress.coordinates;
      const placeLat = place.latitude || place.lat || 0;
      const placeLon = place.longitude || place.lng || 0;
      const distance = Math.sqrt(Math.pow(placeLat - lat, 2) + Math.pow(placeLon - lon, 2));
      return distance < 0.01;
    }).slice(0, 3);

    const row = (icon: any, text: string, press: () => void) => <TouchableOpacity key={text} accessibilityRole="button" onPress={press} style={[styles.addressRow, { backgroundColor: c.panel }]}><Ionicons name={icon} size={22} color={c.link} /><Text style={{ flex: 1, color: c.text, fontSize: 17 }}>{text}</Text></TouchableOpacity>;
    return (
      <View style={{ padding: 20, gap: 9 }}>
        <Text accessibilityRole="header" style={{ fontSize: 23, lineHeight: 28, fontWeight: '700', letterSpacing: -0.5, color: c.text }}>{searchedAddress.shortName}</Text>
        <Text style={{ fontSize: 16, lineHeight: 22, color: c.muted, marginBottom: 8 }}>{[getDistance(), searchedAddress.displayName].filter(Boolean).join(' · ')}</Text>
        {row('navigate', copy('Directions'), handleAddressDirections)}
        {row('share-outline', copy('Share'), handleShare)}
        {row('car-outline', copy('I parked here'), handleSaveParking)}
        {row('bookmark-outline', copy('Save this address'), handleSaveLocation)}
        {nearbyPlaces.length > 0 && <Text accessibilityRole="header" style={{ fontSize: 19, fontWeight: '700', color: c.text, marginTop: 20, marginBottom: 4 }}>{copy('Places here')}</Text>}
        {nearbyPlaces.map(place => <TouchableOpacity key={place.id} accessibilityRole="button" onPress={() => handlePlacePress(place)} style={[styles.addressRow, { backgroundColor: c.panel }]}><View style={{ flex: 1 }}><Text style={{ color: c.text, fontSize: 17, fontWeight: '600' }}>{place.name}</Text><Text style={{ color: c.muted, fontSize: 15, marginTop: 2 }}>{word(categoryName(place.category))}</Text></View><Ionicons name="chevron-forward" size={20} color={c.muted} /></TouchableOpacity>)}
      </View>
    );
  };

  // ============================================
  // RENDER: PLACE CARD (for bottom sheet)
  // ============================================

  const renderPlaceCard = ({ item: place }: { item: Place }) => {
    const fullAddress = [place.address_line1, place.city, place.state_region].filter(Boolean).join(', ');
    const image = placePreviewImage(place);
    const photos = realPlacePhotos(place);
    const distance = formatPlaceDistance(userLocation && validCoordinates(place) ? distanceKm({latitude:userLocation[1],longitude:userLocation[0]},place)*1000 : place.distance, unit);

    return (
      <TouchableOpacity
        style={[styles.card, { backgroundColor: c.panel }]}
        onPress={() => handlePlacePress(place)}
        activeOpacity={0.95}
      >
        {/* Photo header with the identity on top (mirrors web SignalCard). */}
        <CardHero photos={photos.length ? photos.slice(0, 5) : [image.src]} isCategory={image.isCategory} name={place.name} meta={[word(categoryName((place as any).subcategory || place.category || place.primary_category)), distance === 'Nearby' ? copy(distance) : distance].filter(Boolean).join(' · ')} address={fullAddress} onPress={() => handlePlacePress(place)} surface={theme.surface} copy={copy} />
        {/* One expandable review row per section keeps the card comparable. */}
        <View style={{paddingHorizontal:14,paddingTop:10,paddingBottom:2}}>
          <PlaceReviewGrid explain summary={(place as any).reviewSummary || previewSummaries[place.id] || buildPlaceReviewSummary(null, { category: (place as any).tavvy_category || place.primary_category || place.category, subcategory: (place as any).subcategory }, (place as any).evidenceStatus || 'unavailable')} onOpen={() => handlePlacePress(place)} />
        </View>
        
        {/* Quick Actions */}
        {/* Icon shortcuts, the same set as the place screen's action row. */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{paddingHorizontal:8,paddingTop:6,paddingBottom:10,gap:4}}>
          {([
            ...(place.phone ? [['call','call-outline',copy('Call'),() => handleCall(place.phone)]] : []),
            ['directions','navigate-outline',copy('Directions'),() => handleDirections(place)],
            ...(place.website ? [['website','globe-outline',copy('Website'),() => handleWebsite(place.website)]] : []),
            ['details','open-outline',copy('Details'),() => handlePlacePress(place)],
          ] as [string, any, string, () => void][]).map(([key, icon, label, onPress]) => (
            <TouchableOpacity key={key} style={{minWidth:78,paddingHorizontal:4,alignItems:'center',gap:5,paddingVertical:2}} onPress={onPress} accessibilityLabel={label} accessibilityRole="button">
              <View style={{width:44,height:44,borderRadius:22,backgroundColor:c.soft,alignItems:'center',justifyContent:'center'}}><Ionicons name={icon} size={20} color={c.link} /></View>
              <Text style={{fontSize:15,color:c.muted}} numberOfLines={1}>{label}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </TouchableOpacity>
    );
  };

  const nearPlaces = userLocation ? places.map(place => validCoordinates(place) ? { ...place, distance: distanceKm({ latitude: userLocation[1], longitude: userLocation[0] }, place) * 1000 } : place) : [];
  const renderStandardMode = () => <HomePage
    query={searchQuery} onQuery={handleSearchInputChange} onSearch={() => void handleSearchSubmit()} onClear={clearSearch} onFocus={handleSearchFocus} onBlur={handleSearchBlur} searching={isSearchFocused}
    suggestions={searchSuggestions} onSuggestion={handleSuggestionSelect} controls={renderSearchControls()}
    places={nearPlaces} loading={loading} located={!!userLocation} onLocate={() => userLocation ? void fetchPlaces(userLocation) : void requestLocationPermission(true, true)} onPlace={handlePlacePress}
    onMap={openMap} onKind={kind => { void handleCategorySelect(kind); switchToMapMode(); }} onWorld={goToFeature} onTools={() => navigation.navigate('Apps')}
    onECard={() => user ? navigation.navigate('Apps', { screen: 'ECardHub' }) : navigation.navigate('Login')} onAdd={openAddPlace} onHelp={() => navigation.navigate('Apps', { screen: 'HelpSupport' })}
    stories={userLocation ? <StoriesRow title={copy('Stories near you')} currentUserId={user?.id} userLocation={userLocation} maxDistance={20} /> : null}
  />;

  // ============================================

  const renderMapMode = () => (
    <View style={styles.mapModeContainer}>
      {/* Full Map */}
      {/* @ts-ignore - MapLibreGL types are incomplete */}
      <MapLibreGL.MapView
        key={mapStyle}
        style={styles.fullMap}
        // @ts-ignore
        styleURL={MAP_STYLES[mapStyle].type === 'vector' ? (MAP_STYLES[mapStyle] as any).url : undefined}
        {...(MAP_STYLES[mapStyle].type === 'raster' ? streetMapProps((MAP_STYLES[mapStyle] as any).tileUrl, mapStyle === 'dark' ? { 'raster-brightness-min': 0.9, 'raster-brightness-max': 0.08, 'raster-hue-rotate': 180, 'raster-saturation': -0.5 } : {}) : {})}
        logoEnabled={false}
        attributionEnabled={false}
        zoomEnabled={true}
        scrollEnabled={true}
        rotateEnabled={true}
        pitchEnabled={true}
        onRegionDidChange={handleMapRegionChange}
      >
        <MapLibreGL.Camera
          ref={cameraRef}
          defaultSettings={{
            centerCoordinate: targetLocation || userLocation || START_POINT,
            zoomLevel: targetLocation ? 16 : 14,
          }}
          animationMode="flyTo"
          animationDuration={800}
          minZoomLevel={3}
          maxZoomLevel={19}
        />
        
        {/* Target location marker (for address searches) */}
        {targetLocation && (
          <MapLibreGL.PointAnnotation
            id="target-location"
            coordinate={targetLocation}
          >
            <View style={styles.targetLocationMarker}>
              <Ionicons name={"location"} size={32} color={c.link} />
            </View>
          </MapLibreGL.PointAnnotation>
        )}

        {/* Parking Location Marker */}
        {parkingLocation && (
          <MapLibreGL.PointAnnotation
            id="parking-location"
            coordinate={parkingLocation.coordinates}
            onSelected={() => {
              Alert.alert(
                copy('Your car'),
                [getParkingDuration(), parkingLocation.address].filter(Boolean).join('\n'),
                [
                  { text: copy('Take me there'), onPress: navigateToParking },
                  { text: copy('Remove'), onPress: clearParkingLocation, style: 'destructive' },
                  { text: copy('Close'), style: 'cancel' },
                ]
              );
            }}
          >
            <View style={styles.parkingMarker}>
              <View style={styles.parkingMarkerInner}>
                <Ionicons name="car" size={20} color="#fff" />
              </View>
              <Text style={styles.parkingMarkerTime}>{getParkingDuration()}</Text>
            </View>
          </MapLibreGL.PointAnnotation>
        )}

        {MAP_STYLES[mapStyle].type === 'raster' && !TILES_IN_STYLE && (
          <MapLibreGL.RasterSource
            key={mapStyle}
            id="raster-source"
            tileUrlTemplates={[(MAP_STYLES[mapStyle] as any).tileUrl]}
            tileSize={256}
          >
            <MapLibreGL.RasterLayer
              id="raster-layer"
              sourceID="raster-source"
              // The dark map is the same free map with its light and dark swapped, so it needs no paid key.
              style={mapStyle === 'dark' ? { rasterOpacity: 1, rasterBrightnessMin: 0.9, rasterBrightnessMax: 0.08, rasterHueRotate: 180, rasterSaturation: -0.5 } : { rasterOpacity: 1 }}
            />
          </MapLibreGL.RasterSource>
        )}

        {userLocation && (
          <MapLibreGL.PointAnnotation
            id="user-location"
            coordinate={userLocation}
          >
            <View style={styles.userLocationMarker}>
              <Animated.View 
                style={[
                  styles.userLocationPulse,
                  {
                    transform: [{ scale: pulseAnim }],
                    opacity: pulseAnim.interpolate({
                      inputRange: [1, 1.5],
                      outputRange: [0.6, 0],
                    }),
                  },
                ]} 
              />
              <View style={styles.userLocationDot} />
            </View>
          </MapLibreGL.PointAnnotation>
        )}

        {/* Show category-filtered pins when category is selected, otherwise show all places */}
        {(showCategoryResults ? categoryResultsPlaces : filteredPlaces)
          .filter((place) => {
            const lon = place.longitude || place.lng;
            const lat = place.latitude || place.lat;
            return typeof lon === 'number' && typeof lat === 'number' && 
                   !isNaN(lon) && !isNaN(lat) && 
                   lon !== 0 && lat !== 0;
          })
          .map((place, mapIndex) => (
          <MapLibreGL.PointAnnotation
            key={`map-${place.id}-${mapIndex}`}
            id={`${place.id}-${mapIndex}`}
            coordinate={[place.longitude || place.lng || 0, place.latitude || place.lat || 0]}
            onSelected={() => handleMarkerPress(place)}
          >
            <TouchableOpacity 
              style={styles.markerContainer}
              onPress={() => handleMarkerPress(place)}
              activeOpacity={0.7}
            >
              <View
                style={[
                  styles.marker,
                  { 
                    backgroundColor: selectedPlace?.id === place.id || (!selectedPlace && mapIndex === 0) ? '#4F1572' : '#8A3BB8'
                  },
                  selectedPlace?.id === place.id || (!selectedPlace && mapIndex === 0) ? styles.selectedMarker : null
                ]}
              >
                <Ionicons
                  name={getMarkerIcon(place.category) as any}
                  size={selectedPlace?.id === place.id || (!selectedPlace && mapIndex === 0) ? 20 : 18}
                  color="#fff"
                />
              </View>
            </TouchableOpacity>
          </MapLibreGL.PointAnnotation>
        ))}
      </MapLibreGL.MapView>

      {/* Search Overlay - Transparent, just search bar and chips */}
      <View style={[styles.mapSearchOverlay, { top: overlayTop }]}>
        {/* Search Row - Back button + Search Bar */}
        <View style={styles.mapSearchRow}>
          {/* Back button */}
          <TouchableOpacity 
            style={[styles.backButton, { backgroundColor: c.panel }]}
            onPress={switchToStandardMode} accessibilityLabel={copy('Back')} accessibilityRole="button"
          >
            <Ionicons name="arrow-back" size={24} color={c.text} />
          </TouchableOpacity>
          
          {/* Search Bar */}
          <View style={[styles.mapSearchBar, targetLocation && styles.mapSearchBarWithAddress, { backgroundColor: c.panel }]}>
          {targetLocation ? (
            <Ionicons name={"location"} size={20} color={c.link} />
          ) : (
            <Ionicons name={"search"} size={20} color={c.muted} />
          )}
          <TextInput
            style={[styles.mapSearchInput, { color: c.text }]}
            placeholder={copy('Search for a place or a town')}
            placeholderTextColor={c.muted}
            value={searchQuery}
            onChangeText={(text) => {
              handleSearchInputChange(text);
              if (targetLocation && text !== searchedAddressName) {
                setTargetLocation(null);
                setSearchedAddressName('');
              }
            }}
          />
          {searchQuery.length > 0 && (
            <TouchableOpacity onPress={() => {
              setSearchQuery('');
              setTargetLocation(null);
              setSearchedAddressName('');
            }}>
              <Ionicons name="close-circle" size={20} color={c.muted} />
            </TouchableOpacity>
          )}
          </View>
        </View>
        
        {/* Category Chips Row - Always visible */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.mapCategoryChipsRow}
          contentContainerStyle={styles.mapCategoryChipsContent}
        >
          {categories.map((category) => (
            <TouchableOpacity
              key={category}
              style={[
                styles.mapCategoryChip,
                { backgroundColor: selectedCategory === category ? c.accent : c.panel },
              ]}
              accessibilityRole="button" accessibilityState={{ selected: selectedCategory === category }} onPress={() => handleCategorySelect(category)}
            >
              <Text style={[
                styles.mapCategoryChipText,
                { color: selectedCategory === category ? '#fff' : c.text },
              ]}>
                {copy(category)}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>
      
      {/* Full-Screen Search Suggestions Overlay - Google Maps Style */}
      {isSearchFocused && searchQuery.trim().length > 0 && (searchSuggestions.length > 0 || isSearchingAddress) && (
        <View style={[styles.fullScreenSearchOverlay, { backgroundColor: c.bg }]}>
          {/* Search Header */}
          <SafeAreaView style={styles.fullScreenSearchHeader}>
            <TouchableOpacity 
              style={styles.fullScreenBackButton}
              onPress={() => {
                setSearchQuery('');
                setSearchSuggestions([]);
              }}
            >
              <Ionicons name="chevron-back" size={28} color={c.text} />
            </TouchableOpacity>
            <View style={[styles.fullScreenSearchInputContainer, { backgroundColor: c.panel }]}>
              <TextInput
                style={[styles.fullScreenSearchInput, { color: c.text }]}
                value={searchQuery}
                onChangeText={handleSearchInputChange}
                placeholder={copy('Search for a place or a town')}
                placeholderTextColor={c.muted}
                returnKeyType="search"
                onFocus={handleSearchFocus}
                onSubmitEditing={() => void handleSearchSubmit()}
                autoFocus
              />
              {searchQuery.length > 0 && (
                <TouchableOpacity onPress={() => setSearchQuery('')}>
                  <Ionicons name="close-circle" size={20} color={c.muted} />
                </TouchableOpacity>
              )}
            </View>
          </SafeAreaView>
          
          {/* Suggestions List */}
          <ScrollView style={styles.fullScreenSuggestionsList} keyboardShouldPersistTaps="handled">
            {searchSuggestions.map((suggestion) => (
              <TouchableOpacity
                key={suggestion.id}
                style={styles.fullScreenSuggestionItem}
                onPress={() => handleSuggestionSelect(suggestion)}
              >
                <View style={[
                  styles.fullScreenSuggestionIcon,
                  { backgroundColor: c.soft }
                ]}>
                  <Ionicons
                    name={suggestion.type === 'address' ? 'location-outline' : (suggestion.icon as any)}
                    size={20}
                    color={c.muted}
                  />
                </View>
                <View style={styles.fullScreenSuggestionText}>
                  <Text style={[styles.fullScreenSuggestionTitle, { color: c.text }]} numberOfLines={1}>
                    {suggestion.title}
                  </Text>
                  {suggestion.subtitle && (
                    <Text style={[styles.fullScreenSuggestionSubtitle, { color: c.muted }]} numberOfLines={1}>
                      {suggestion.subtitle}
                    </Text>
                  )}
                </View>
                <Ionicons name="arrow-forward" size={20} color={c.muted} style={{ transform: [{ rotate: '-45deg' }] }} />
              </TouchableOpacity>
            ))}
            
            {isSearchingAddress && (
              <View style={styles.fullScreenSuggestionItem}>
                <View style={[
                  styles.fullScreenSuggestionIcon,
                  { backgroundColor: c.soft }
                ]}>
                  <ActivityIndicator size="small" color="#666" />
                </View>
                <View style={styles.fullScreenSuggestionText}>
                  <Text style={[styles.fullScreenSuggestionTitle, { color: c.text }]}>{copy('Searching…')}</Text>
                </View>
              </View>
            )}
          </ScrollView>
        </View>
      )}
      
      {/* Category Filters moved to bottom sheet for cleaner map view */}

      {/* Search this Area Button - only show when bottom sheet is collapsed (full-screen map view) */}
      {showSearchThisArea && viewMode === 'map' && bottomSheetIndex === 0 && (
        <TouchableOpacity
          style={[
            styles.searchThisAreaButton, { top: overlayTop + 128 },
            { backgroundColor: c.accent },
          ]}
          onPress={handleSearchThisArea} accessibilityLabel={copy('Search this area')} accessibilityRole="button"
          disabled={isSearchingArea}
        >
          {isSearchingArea ? (
            <ActivityIndicator size="small" color="#fff" />
          ) : (
            <>
              <Ionicons name={"refresh"} size={18} color="#fff" style={{ marginRight: 6 }} />
              <Text style={styles.searchThisAreaText}>{copy('Search this area')}</Text>
            </>
          )}
        </TouchableOpacity>
      )}

      {/* Floating Icons - Right Side (Weather, Layers, Location) */}
      <View style={styles.floatingIconsRight}>
        <TouchableOpacity
          style={[styles.floatingIcon, { backgroundColor: c.panel }]}
          onPress={() => setShowWeatherPopup(true)} accessibilityLabel={copy('Weather here')} accessibilityRole="button"
        >
          <Ionicons name="partly-sunny-outline" size={24} color={c.text} />
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.floatingIcon, { backgroundColor: c.panel }]}
          onPress={() => setShowMapLayerPopup(true)} accessibilityLabel={copy('Choose a map')} accessibilityRole="button"
        >
          <Ionicons name="layers-outline" size={24} color={c.text} />
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.floatingIcon, { backgroundColor: c.panel }]}
          onPress={centerOnUserLocation} accessibilityLabel={copy('Use my location')} accessibilityRole="button"
        >
          <Ionicons name="locate-outline" size={24} color={c.text} />
        </TouchableOpacity>
      </View>

      {/* Weather: real numbers for this area, or a plain message */}
      <Modal visible={showWeatherPopup} statusBarTranslucent navigationBarTranslucent transparent animationType="fade" onRequestClose={() => setShowWeatherPopup(false)}>
        <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPress={() => setShowWeatherPopup(false)} accessibilityLabel={copy('Close')}>
          <View style={[styles.popupContainer, { backgroundColor: c.panel }]}>
            <Text style={[styles.popupTitle, { color: c.text }]}>{copy('Weather here')}</Text>
            {weatherData ? <>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
                <Text style={{ fontSize: 54, lineHeight: 62, fontWeight: '300', color: c.text }}>{showTemp(weatherData.temp)}</Text>
                <View style={{ flex: 1 }}><Text style={{ fontSize: 17, fontWeight: '600', color: c.text }}>{copy(weatherData.condition)}</Text><Text style={{ fontSize: 16, lineHeight: 22, color: c.muted }}>{copy('Feels like')} {showTemp(weatherData.feelsLike)}</Text></View>
              </View>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 20 }}>
                {weatherData.hourly.map((hour, index) => <View key={index} style={{ alignItems: 'center', gap: 6 }}><Text style={{ fontSize: 15, color: c.muted }}>{index === 0 ? copy('Now') : new Date(Date.now() + index * 3600000).toLocaleTimeString(i18n.language, { hour: 'numeric' })}</Text><Ionicons name={hour.icon as any} size={24} color={c.link} /><Text style={{ fontSize: 17, fontWeight: '600', color: c.text }}>{showTemp(hour.temp)}</Text></View>)}
              </View>
            </> : <Text style={{ fontSize: 17, lineHeight: 24, color: c.muted }}>{copy(isLoadingWeather ? 'Checking the weather…' : 'We could not load the weather. Allow location for Tavvy, then try again.')}</Text>}
          </View>
        </TouchableOpacity>
      </Modal>

      {/* Which map to show */}
      <Modal visible={showMapLayerPopup} statusBarTranslucent navigationBarTranslucent transparent animationType="fade" onRequestClose={() => setShowMapLayerPopup(false)}>
        <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPress={() => setShowMapLayerPopup(false)} accessibilityLabel={copy('Close')}>
          <View style={[styles.popupContainer, { backgroundColor: c.panel }]}>
            <Text style={[styles.popupTitle, { color: c.text }]}>{copy('Choose a map')}</Text>
            {Object.entries(MAP_STYLES).map(([key, value]) => {
              const on = mapStyle === key;
              return <TouchableOpacity key={key} accessibilityRole="radio" accessibilityState={{ checked: on }} onPress={() => { setMapStyle(key as keyof typeof MAP_STYLES); setShowMapLayerPopup(false); }} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 56 }}>
                <Ionicons name={value.icon as any} size={23} color={on ? (c.link) : (c.muted)} />
                <Text style={{ flex: 1, fontSize: 17, fontWeight: on ? '700' : '400', color: c.text }}>{copy(value.name)}</Text>
                {on ? <Ionicons name="checkmark" size={23} color={c.link} /> : null}
              </TouchableOpacity>;
            })}
          </View>
        </TouchableOpacity>
      </Modal>

      {/* Bottom Sheet with Place Cards or Address Card - hide when category results showing */}
      {!showCategoryResults && (
        <BottomSheet
          ref={bottomSheetRef}
          index={1}
          snapPoints={searchedAddress ? [40, '50%', '85%'] : (selectedPlace ? [40, '55%', '85%'] : [40, '50%', '85%'])}
          topInset={BOTTOM_SHEET_TOP_INSET}
          accessible={false}
          backgroundStyle={[styles.bottomSheetBackground, { backgroundColor: c.bg }]}
          handleIndicatorStyle={[styles.bottomSheetHandle, { backgroundColor: isDark ? '#5b5568' : '#d9d5e0' }]}
          enablePanDownToClose={false}
          enableContentPanningGesture={true}
          animateOnMount={true}
          onChange={(index) => setBottomSheetIndex(index)}
        >
          {/* Category chips are now only shown under the search bar - removed duplicate from bottom sheet */}
          
          {searchedAddress ? (
            <ScrollView 
              style={styles.addressCardScrollView}
              showsVerticalScrollIndicator={false}
            >
              {renderAddressInfoCard()}
            </ScrollView>
          ) : selectedPlace ? (
            /* Show selected place card when pin is clicked */
            <BottomSheetScrollView contentContainerStyle={styles.bottomSheetContent}>
              <View style={styles.selectedPlaceHeader}>
                <Text style={[styles.selectedPlaceTitle, { color: c.text }]}>{copy('This place')}</Text>
                <TouchableOpacity onPress={() => setSelectedPlace(null)} style={styles.clearSelectionBtn}>
                  <Ionicons name="close-circle" size={24} color={c.muted} />
                </TouchableOpacity>
              </View>
              {renderPlaceCard({ item: selectedPlace })}
            </BottomSheetScrollView>
          ) : (
            <BottomSheetFlatList
              ref={placesFlatListRef}
              data={filteredPlaces}
              keyExtractor={(item, index) => `${item.id}-${index}`}
              renderItem={renderPlaceCard}
              contentContainerStyle={styles.bottomSheetContent}
              showsVerticalScrollIndicator={false}
              onScrollToIndexFailed={(info) => {
                // Fallback if scrollToIndex fails
                setTimeout(() => {
                  placesFlatListRef.current?.scrollToOffset({
                    offset: info.averageItemLength * info.index,
                    animated: true,
                  });
                }, 100);
              }}
              ListHeaderComponent={<View>{renderResultsHeader(searchQuery.trim() || copy('Nearby places'), filteredPlaces.length)}{renderSearchControls()}</View>}
              ListEmptyComponent={renderAddPlacePrompt()}
              ListFooterComponent={filteredPlaces.length > 0 ? <View style={{ marginTop: 12 }}>{renderAddPlacePrompt()}</View> : null}
            />
          )}
        </BottomSheet>
      )}

      {/* Category Results Bottom Sheet - overlay on map */}
      {showCategoryResults && (
        <BottomSheet
          ref={categoryBottomSheetRef}
          index={1}
          snapPoints={['15%', '55%', '90%']}
          topInset={BOTTOM_SHEET_TOP_INSET}
          accessible={false}
          backgroundStyle={[styles.bottomSheetBackground, { backgroundColor: c.bg }]}
          handleIndicatorStyle={[styles.bottomSheetHandle, { backgroundColor: isDark ? '#5b5568' : '#d9d5e0' }]}
          enablePanDownToClose={false}
          onChange={(index) => setBottomSheetIndex(index)}
        >
          {/* Category Header - Google Maps Style */}
          <View style={[styles.categorySheetHeader, { backgroundColor: c.bg }]}>
            {/* Title Row with Close Button */}
            <View style={styles.categoryResultsTitleRow}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={[styles.categoryResultsTitle, { color: c.text }]} numberOfLines={1}>{copy(selectedCategory)}</Text>
                <Text style={[styles.resultsMeta, { color: c.muted }]} numberOfLines={1}>{isLoadingCategoryResults ? copy('Searching…') : scopeText}</Text>
              </View>
              {addPlaceButton}
              <TouchableOpacity 
                onPress={closeCategoryResults} 
                style={[styles.categoryResultsCloseBtn, { backgroundColor: c.soft }]}
              >
                <Ionicons name={"close"} size={20} color={c.text} />
              </TouchableOpacity>
            </View>
            
          </View>

          {/* Results List */}
          {isLoadingCategoryResults ? (
            <View style={styles.categoryResultsLoading}>
              <ActivityIndicator size="large" color={c.link} />
              <Text style={[styles.loadingText, { color: c.muted }]}>{copy('Searching…')}</Text>
            </View>
          ) : (
            <BottomSheetScrollView contentContainerStyle={styles.categoryResultsList}>
              {categoryResultsPlaces.length === 0 ? (
                <View style={styles.noResultsContainer}>
                  <Ionicons name="search-outline" size={48} color={c.muted} />
                  <Text style={[styles.noResultsText, { color: c.muted }]}>{searchError ? copy('We could not load this. Check your internet and try again.') : copy('No places here yet')}</Text>
                  {searchError ? <TouchableOpacity accessibilityRole="button" onPress={() => void fetchCategoryPlaces(selectedCategory)} style={{ minHeight: 44, justifyContent: 'center' }}><Text style={{ color: c.link, fontSize: 17, fontWeight: '700' }}>{copy('Try again')}</Text></TouchableOpacity>
                    : <Text style={[styles.noResultsSubtext, { color: c.muted }]}>{copy('Zoom out, move the map or search for a name.')}</Text>}
                </View>
              ) : (
                categoryResultsPlaces.map(place => <React.Fragment key={place.id}>{renderPlaceCard({ item: place })}</React.Fragment>)
              )}
            </BottomSheetScrollView>
          )}
        </BottomSheet>
      )}

    </View>
  );

  // ============================================
  // MAIN RENDER
  // ============================================

  return viewMode === 'standard' ? renderStandardMode() : renderMapMode();
}

// ============================================
// STYLES
// ============================================

const styles = StyleSheet.create({
  loadingText: {
    marginTop: 12,
    fontSize: 16,
    color: '#666',
  },

  // Map Mode
  mapModeContainer: {
    flex: 1,
  },
  fullMap: {
    flex: 1,
  },
  mapSearchOverlay: {
    position: 'absolute',
    left: 0,
    right: 0,
    paddingHorizontal: 16,
    paddingBottom: 12,
    zIndex: 10,
    // Transparent background - no container background
  },
  mapSearchRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  mapCategoryChipsRow: {
    marginTop: 10,
    marginLeft: -16,
    marginRight: -16,
  },
  mapCategoryChipsContent: {
    paddingHorizontal: 16,
    gap: 8,
  },
  mapCategoryChip: {
    paddingHorizontal: 17,
    minHeight: 44,
    justifyContent: 'center',
    borderRadius: 22,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.12,
    shadowRadius: 5,
    elevation: 2,
  },
  mapCategoryChipText: {
    fontSize: 16,
  },
  backButton: {
    width: 50,
    height: 50,
    borderRadius: 25,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
    elevation: 4,
  },
  mapSearchBar: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    height: 50,
    borderRadius: 25,
    paddingHorizontal: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
    elevation: 4,
  },
  mapSearchBarWithAddress: {
    borderWidth: 2,
    borderColor: '#8A3BB8',
  },
  mapSearchInput: {
    flex: 1,
    marginLeft: 10,
    fontSize: 17,
  },
  // Full-Screen Search Overlay - Google Maps Style
  fullScreenSearchOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 1000,
  },
  fullScreenSearchHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingTop: Platform.OS === 'ios' ? 0 : 10,
    paddingBottom: 10,
  },
  fullScreenBackButton: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fullScreenSearchInputContainer: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    height: 50,
    borderRadius: 25,
    paddingHorizontal: 18,
    marginRight: 8,
  },
  fullScreenSearchInput: {
    flex: 1,
    fontSize: 17,
    paddingVertical: 0,
  },
  fullScreenSuggestionsList: {
    flex: 1,
  },
  fullScreenSuggestionItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#E5E5EA',
  },
  fullScreenSuggestionIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  fullScreenSuggestionText: {
    flex: 1,
  },
  fullScreenSuggestionTitle: {
    fontSize: 17,
    fontWeight: '600',
  },
  fullScreenSuggestionSubtitle: {
    fontSize: 15,
    marginTop: 2,
  },
  // Search this Area Button
  searchThisAreaButton: {
    position: 'absolute',
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    minHeight: 44,
    borderRadius: 22,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 5,
    zIndex: 15,
  },
  searchThisAreaText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },

  // Bottom Sheet
  bottomSheetBackground: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 10,
  },
  bottomSheetHandle: {
    width: 40,
    height: 4,
    borderRadius: 2,
  },
  resultsHeader: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 4, paddingTop: 2, paddingBottom: 6 },
  resultsTitle: { fontSize: 22, fontWeight: '700' },
  resultsMeta: { fontSize: 15, marginTop: 2 },
  addPlaceBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 44, paddingLeft: 12, paddingRight: 16, borderRadius: 22, marginRight: 6 },
  addPlaceBtnText: { fontSize: 16, fontWeight: '700' },
  addPlacePrompt: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16, borderRadius: 18, marginVertical: 6 },
  addPlacePromptIcon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  bottomSheetContent: {
    paddingHorizontal: 16,
    paddingTop: 4, // Reduced top padding
    paddingBottom: 20,
  },
  selectedPlaceHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
    paddingHorizontal: 4,
  },
  selectedPlaceTitle: {
    fontSize: 18,
    fontWeight: '600',
  },
  clearSelectionBtn: {
    padding: 4,
  },

  // Place Card (for bottom sheet)
  card: {
    borderRadius: 16,
    marginBottom: 16,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 4,
  },

  // Map Markers
  markerContainer: {
    alignItems: 'center',
  },
  marker: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 4,
  },
  selectedMarker: {
    width: 42,
    height: 42,
    borderRadius: 21,
    borderWidth: 3,
    borderColor: '#fff',
    shadowOpacity: 0.4,
    shadowRadius: 6,
    elevation: 6,
  },
  userLocationMarker: {
    width: 60,
    height: 60,
    borderRadius: 30,
    alignItems: 'center',
    justifyContent: 'center',
  },
  userLocationPulse: {
    position: 'absolute',
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: 'rgba(0, 122, 255, 0.3)',
  },
  userLocationDot: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#007AFF',
    borderWidth: 4,
    borderColor: '#fff',
    shadowColor: '#007AFF',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.8,
    shadowRadius: 8,
    elevation: 6,
  },
  targetLocationMarker: {
    alignItems: 'center',
  },
  parkingMarker: {
    alignItems: 'center',
  },
  parkingMarkerInner: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#4F1572',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
    elevation: 5,
  },
  parkingMarkerTime: {
    fontSize: 13,
    color: '#4F1572',
    fontWeight: '700',
    marginTop: 2,
    backgroundColor: '#fff',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 8,
    overflow: 'hidden',
  },

  // Address Card
  addressCardScrollView: {
    flex: 1,
  },

  // Category Results View
  categorySheetHeader: {
    paddingHorizontal: 16,
    paddingTop: 4, // Reduced from 8
    paddingBottom: 4, // Reduced from 8
  },
  categoryResultsTitleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8, // Reduced from 16
  },
  categoryResultsTitle: {
    fontSize: 22,
    fontWeight: '700',
  },
  categoryResultsCloseBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  categoryResultsLoading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 100,
  },
  categoryResultsList: {
    padding: 16,
    gap: 12,
  },
  noResultsContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 80,
    paddingHorizontal: 40,
  },
  noResultsText: {
    fontSize: 18,
    fontWeight: '600',
    marginTop: 16,
    textAlign: 'center',
  },
  noResultsSubtext: {
    fontSize: 16,
    marginTop: 8,
    textAlign: 'center',
  },
  floatingIconsRight: {
    position: 'absolute',
    right: 16,
    bottom: 100,
    gap: 12,
  },
  floatingIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
    elevation: 4,
  },

  // Modal & Popups
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.4)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  popupContainer: {
    borderRadius: 20,
    padding: 20,
    width: '88%',
    maxWidth: 420,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 16,
    elevation: 8,
  },
  popupTitle: {
    fontSize: 22,
    fontWeight: '700',
    marginBottom: 16,
  },

  addressRow: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 58, borderRadius: 18, paddingHorizontal: 17, paddingVertical: 12 },
});

export default withScreenErrorBoundary(HomeScreen, 'HomeScreen');
