import { MaterialIcons } from "@expo/vector-icons";
import * as Location from "expo-location";
import { Href, router, useLocalSearchParams } from "expo-router";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { Platform, StyleSheet, Text, View } from "react-native";
import MapView, { PROVIDER_GOOGLE, Region } from "react-native-maps";

import { Button } from "@/src/components/Button";
import { Loading } from "@/src/components/Loading";
import { Screen } from "@/src/components/Screen";
import { colors, radii, spacing } from "@/src/theme/theme";

const INITIAL_DELTA = {
  latitudeDelta: 0.008,
  longitudeDelta: 0.008,
};

const brazilStateMap: Record<string, string> = {
  acre: "AC",
  alagoas: "AL",
  amapa: "AP",
  amazonas: "AM",
  bahia: "BA",
  ceara: "CE",
  "distrito federal": "DF",
  "espirito santo": "ES",
  goias: "GO",
  maranhao: "MA",
  "mato grosso": "MT",
  "mato grosso do sul": "MS",
  "minas gerais": "MG",
  para: "PA",
  paraiba: "PB",
  parana: "PR",
  pernambuco: "PE",
  piaui: "PI",
  "rio de janeiro": "RJ",
  "rio grande do norte": "RN",
  "rio grande do sul": "RS",
  rondonia: "RO",
  roraima: "RR",
  "santa catarina": "SC",
  "sao paulo": "SP",
  sergipe: "SE",
  tocantins: "TO",
};

type AddressPreview = {
  street: string;
  district: string;
  city: string;
  state: string;
  zipCode: string;
  complement: string;
};

type GeocodedAddress = Awaited<
  ReturnType<typeof Location.reverseGeocodeAsync>
>[number];

function getEmptyAddressPreview(): AddressPreview {
  return {
    street: "",
    district: "",
    city: "",
    state: "",
    zipCode: "",
    complement: "",
  };
}

function getParamValue(value: string | string[] | undefined) {
  if (Array.isArray(value)) {
    return value[0] ?? "";
  }

  return value ?? "";
}

function getFiniteParamNumber(value: string | string[] | undefined) {
  const normalizedValue = getParamValue(value).trim();

  if (!normalizedValue) {
    return null;
  }

  const parsed = Number(normalizedValue);

  return Number.isFinite(parsed) ? parsed : null;
}

function isValidLatitude(value: number) {
  return value >= -90 && value <= 90;
}

function isValidLongitude(value: number) {
  return value >= -180 && value <= 180;
}

function normalizeText(value?: string | null) {
  return value
    ?.normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function getUfFromRegion(region?: string | null) {
  const normalizedRegion = normalizeText(region);

  if (!normalizedRegion) {
    return "";
  }

  if (normalizedRegion.length === 2) {
    return normalizedRegion.toUpperCase();
  }

  return brazilStateMap[normalizedRegion] ?? "";
}

function isQuadraLike(value?: string | null) {
  const normalizedValue = value?.trim().toUpperCase() ?? "";

  return /^(QD\.?|QUADRA)\s*[A-Z0-9-]+/.test(normalizedValue);
}

function getAddressPreviewFromParams(
  params: ReturnType<typeof useLocalSearchParams>,
): AddressPreview {
  return {
    street: getParamValue(params.street),
    district: getParamValue(params.district),
    city: getParamValue(params.city),
    state: getParamValue(params.state),
    zipCode: getParamValue(params.zipCode),
    complement: getParamValue(params.complement),
  };
}

function getAddressPreviewFromGeocode(
  result: GeocodedAddress | undefined,
  fallback: AddressPreview,
): AddressPreview {
  if (!result) {
    return fallback;
  }

  const streetCandidate = result.street ?? result.name ?? "";
  const districtCandidate = result.district ?? "";

  const streetIsQuadra = isQuadraLike(streetCandidate);
  const districtIsQuadra = isQuadraLike(districtCandidate);

  const complementCandidate = streetIsQuadra
    ? streetCandidate
    : districtIsQuadra
      ? districtCandidate
      : "";

  return {
    street: streetIsQuadra ? "" : streetCandidate || fallback.street,
    district: districtIsQuadra
      ? ""
      : districtCandidate || result.subregion || fallback.district,
    city: result.city || result.subregion || fallback.city,
    state: getUfFromRegion(result.region) || fallback.state,
    zipCode: result.postalCode || fallback.zipCode,
    complement: complementCandidate || fallback.complement,
  };
}

function getAddressPreviewText(addressPreview: AddressPreview) {
  const previewText = [
    addressPreview.street,
    addressPreview.district,
    addressPreview.city,
    addressPreview.state,
  ]
    .filter(Boolean)
    .join(", ");

  return previewText || "Endereço aproximado não identificado";
}

export default function RequestLocationPickerScreen() {
  const params = useLocalSearchParams();

  const latitudeParam = getFiniteParamNumber(params.latitude);
  const longitudeParam = getFiniteParamNumber(params.longitude);
  const hasValidRouteCoordinates =
    latitudeParam !== null &&
    longitudeParam !== null &&
    isValidLatitude(latitudeParam) &&
    isValidLongitude(longitudeParam);

  const initialRegion = hasValidRouteCoordinates
    ? {
        latitude: latitudeParam,
        longitude: longitudeParam,
        ...INITIAL_DELTA,
      }
    : null;
  const initialAddressPreview = getAddressPreviewFromParams(params);

  const [region, setRegion] = useState<Region | null>(initialRegion);
  const [addressPreview, setAddressPreviewState] =
    useState<AddressPreview>(initialAddressPreview);
  const [error, setError] = useState("");
  const [isLoadingLocation, setIsLoadingLocation] =
    useState(!hasValidRouteCoordinates);
  const [isResolvingAddress, setIsResolvingAddress] = useState(false);

  const mapRef = useRef<MapView | null>(null);
  const isMountedRef = useRef(true);
  const locationRequestRef = useRef(0);
  const addressRequestRef = useRef(0);
  const addressPreviewRef = useRef(initialAddressPreview);

  function setAddressPreview(nextAddressPreview: AddressPreview) {
    addressPreviewRef.current = nextAddressPreview;
    setAddressPreviewState(nextAddressPreview);
  }

  async function resolveAddress(
    latitude: number,
    longitude: number,
    fallback: AddressPreview,
  ) {
    const requestId = addressRequestRef.current + 1;
    addressRequestRef.current = requestId;

    try {
      setIsResolvingAddress(true);

      if (Platform.OS === "android") {
        const permission = await Location.getForegroundPermissionsAsync();

        if (
          !isMountedRef.current ||
          addressRequestRef.current !== requestId
        ) {
          return;
        }

        if (permission.status !== Location.PermissionStatus.GRANTED) {
          setAddressPreview(fallback);
          setError(
            "Você pode confirmar o ponto, mas o endereço aproximado não pôde ser atualizado sem permissão de localização.",
          );
          return;
        }
      }

      const [result] = await Location.reverseGeocodeAsync({
        latitude,
        longitude,
      });

      if (!isMountedRef.current || addressRequestRef.current !== requestId) {
        return;
      }

      setAddressPreview(getAddressPreviewFromGeocode(result, fallback));
      setError("");

      if (!result) {
        setError(
          "Não foi possível identificar o endereço aproximado deste ponto.",
        );
      }
    } catch {
      if (!isMountedRef.current || addressRequestRef.current !== requestId) {
        return;
      }

      setAddressPreview(fallback);
      setError(
        "Não foi possível buscar o endereço aproximado. Você ainda pode confirmar o ponto no mapa.",
      );
    } finally {
      if (isMountedRef.current && addressRequestRef.current === requestId) {
        setIsResolvingAddress(false);
      }
    }
  }

  async function loadCurrentLocation() {
    const requestId = locationRequestRef.current + 1;
    locationRequestRef.current = requestId;

    try {
      setError("");
      setIsLoadingLocation(true);

      const permission = await Location.requestForegroundPermissionsAsync();

      if (!isMountedRef.current || locationRequestRef.current !== requestId) {
        return;
      }

      if (permission.status !== Location.PermissionStatus.GRANTED) {
        setError(
          "Permita o acesso à localização para escolher o local do problema.",
        );
        return;
      }

      const location = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.High,
      });

      if (!isMountedRef.current || locationRequestRef.current !== requestId) {
        return;
      }

      const nextRegion = {
        latitude: location.coords.latitude,
        longitude: location.coords.longitude,
        ...INITIAL_DELTA,
      };

      setRegion(nextRegion);
      mapRef.current?.animateToRegion(nextRegion, 600);
      await resolveAddress(
        nextRegion.latitude,
        nextRegion.longitude,
        getEmptyAddressPreview(),
      );
    } catch {
      if (!isMountedRef.current || locationRequestRef.current !== requestId) {
        return;
      }

      setError("Não foi possível carregar sua localização atual.");
    } finally {
      if (isMountedRef.current && locationRequestRef.current === requestId) {
        setIsLoadingLocation(false);
      }
    }
  }

  const initializeLocationOnMount = useEffectEvent(() => {
    if (initialRegion) {
      void resolveAddress(
        initialRegion.latitude,
        initialRegion.longitude,
        addressPreviewRef.current,
      );
      return;
    }

    void loadCurrentLocation();
  });

  useEffect(() => {
    isMountedRef.current = true;
    initializeLocationOnMount();

    return () => {
      isMountedRef.current = false;
      locationRequestRef.current += 1;
      addressRequestRef.current += 1;
    };
  }, []);

  function handleRegionChangeComplete(nextRegion: Region) {
    setRegion(nextRegion);
    void resolveAddress(
      nextRegion.latitude,
      nextRegion.longitude,
      getEmptyAddressPreview(),
    );
  }

  function handleConfirmLocation() {
    if (!region) {
      setError("Escolha um ponto válido no mapa antes de continuar.");
      return;
    }

    if (isLoadingLocation || isResolvingAddress) {
      setError("Aguarde a atualização do local antes de continuar.");
      return;
    }

    const newRequestHref = {
      pathname: "/(citizen)/new-request",
      params: {
        latitude: String(region.latitude),
        longitude: String(region.longitude),
        street: addressPreview.street,
        district: addressPreview.district,
        city: addressPreview.city,
        state: addressPreview.state,
        zipCode: addressPreview.zipCode,
        complement: addressPreview.complement,
      },
    } as unknown as Href;

    router.dismissTo(newRequestHref);
  }

  if (isLoadingLocation && !region) {
    return <Loading />;
  }

  return (
    <Screen>
      <View style={styles.container}>
        <View style={styles.header}>
          <Text style={styles.eyebrow}>Local do problema</Text>
          <Text style={styles.title}>Escolha o ponto no mapa</Text>
          <Text style={styles.description}>
            Posicione o marcador exatamente onde o problema urbano deve ser
            registrado. Este local será usado apenas para esta solicitação.
          </Text>
        </View>

        <View style={styles.mapCard}>
          {region ? (
            <>
              <MapView
                ref={mapRef}
                provider={
                  Platform.OS === "android" ? PROVIDER_GOOGLE : undefined
                }
                initialRegion={region}
                onRegionChangeComplete={handleRegionChangeComplete}
                style={styles.map}
              />

              <View pointerEvents="none" style={styles.centerPicker}>
                <View style={styles.centerPickerBadge}>
                  <MaterialIcons color="#FFFFFF" name="location-on" size={28} />
                </View>

                <View style={styles.centerPickerArrow} />
                <View style={styles.centerPickerShadow} />
              </View>
            </>
          ) : (
            <View style={styles.mapFallback}>
              <MaterialIcons
                color={colors.textMuted}
                name="location-off"
                size={36}
              />
              <Text style={styles.mapFallbackText}>
                Localização indisponível
              </Text>
            </View>
          )}
        </View>

        <View style={styles.previewCard}>
          <View style={styles.previewIcon}>
            <MaterialIcons
              color={colors.primary}
              name="my-location"
              size={22}
            />
          </View>

          <View style={styles.previewText}>
            <Text style={styles.previewLabel}>Local da solicitação</Text>
            <Text style={styles.previewValue}>
              {isResolvingAddress
                ? "Buscando endereço aproximado..."
                : getAddressPreviewText(addressPreview)}
            </Text>
          </View>
        </View>

        {error ? <Text style={styles.error}>{error}</Text> : null}

        <View style={styles.actions}>
          <Button
            isLoading={isLoadingLocation}
            onPress={loadCurrentLocation}
            title="Usar minha localização atual"
            variant="ghost"
          />
          <Button
            disabled={!region || isLoadingLocation || isResolvingAddress}
            onPress={handleConfirmLocation}
            title="Confirmar local do problema"
          />
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    gap: spacing.md,
    paddingBottom: spacing.xl,
  },
  header: {
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  eyebrow: {
    color: colors.primary,
    fontSize: 13,
    fontWeight: "900",
    textTransform: "uppercase",
  },
  title: {
    color: colors.text,
    fontSize: 28,
    fontWeight: "900",
    lineHeight: 34,
  },
  description: {
    color: colors.textMuted,
    fontSize: 15,
    lineHeight: 22,
  },
  mapCard: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: 28,
    borderWidth: 1,
    elevation: 4,
    height: 360,
    overflow: "hidden",
    position: "relative",
    shadowColor: colors.text,
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.08,
    shadowRadius: 16,
  },
  map: {
    flex: 1,
  },
  centerPicker: {
    alignItems: "center",
    left: "50%",
    position: "absolute",
    top: "50%",
    transform: [{ translateX: -24 }, { translateY: -58 }],
  },
  centerPickerBadge: {
    alignItems: "center",
    backgroundColor: "#10B981",
    borderColor: "#FFFFFF",
    borderRadius: 24,
    borderWidth: 3,
    elevation: 8,
    height: 48,
    justifyContent: "center",
    shadowColor: "#064E3B",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.24,
    shadowRadius: 12,
    width: 48,
  },
  centerPickerArrow: {
    borderLeftColor: "transparent",
    borderLeftWidth: 8,
    borderRightColor: "transparent",
    borderRightWidth: 8,
    borderTopColor: "#10B981",
    borderTopWidth: 12,
    marginTop: -3,
  },
  centerPickerShadow: {
    backgroundColor: "rgba(15, 23, 42, 0.22)",
    borderRadius: 999,
    height: 8,
    marginTop: 6,
    width: 28,
  },
  mapFallback: {
    alignItems: "center",
    flex: 1,
    gap: spacing.sm,
    justifyContent: "center",
  },
  mapFallbackText: {
    color: colors.textMuted,
    fontSize: 14,
    fontWeight: "800",
  },
  previewCard: {
    alignItems: "center",
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: radii.lg,
    borderWidth: 1,
    flexDirection: "row",
    gap: spacing.md,
    padding: spacing.md,
  },
  previewIcon: {
    alignItems: "center",
    backgroundColor: colors.primaryLight,
    borderRadius: 16,
    height: 44,
    justifyContent: "center",
    width: 44,
  },
  previewText: {
    flex: 1,
    gap: 2,
  },
  previewLabel: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: "800",
    textTransform: "uppercase",
  },
  previewValue: {
    color: colors.text,
    fontSize: 15,
    fontWeight: "800",
    lineHeight: 21,
  },
  error: {
    color: colors.danger,
    fontSize: 14,
    fontWeight: "700",
    lineHeight: 20,
  },
  actions: {
    gap: spacing.sm,
    marginTop: "auto",
  },
});
