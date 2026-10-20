import { MaterialIcons } from "@expo/vector-icons";
import * as Location from "expo-location";
import { Href, router, useLocalSearchParams } from "expo-router";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { Platform, StyleSheet, Text, View } from "react-native";
import MapView, { PROVIDER_GOOGLE, Region } from "react-native-maps";

import { Button } from "@/src/components/Button";
import { Loading } from "@/src/components/Loading";
import { Screen } from "@/src/components/Screen";
import { citizenAddressService } from "@/src/services/citizenAddressService";
import { colors, radii, spacing } from "@/src/theme/theme";
import type { CitizenAddress } from "@/src/types/citizen-address";

const INITIAL_DELTA = {
  latitudeDelta: 0.008,
  longitudeDelta: 0.008,
};

const SAVED_ADDRESS_FALLBACK_MESSAGE =
  "Não foi possível posicionar o mapa no endereço salvo. Usamos sua localização atual como fallback.";
const COORDINATE_TOLERANCE = 0.000001;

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
  label: string;
  street: string;
  number: string;
  noNumber: boolean;
  district: string;
  city: string;
  state: string;
  zipCode: string;
  complement: string;
  noComplement: boolean;
};

type ResolveAddressOptions = {
  fallback: AddressPreview;
  preserveError?: boolean;
};

type LoadCurrentLocationOptions = {
  invalidateSavedAddressRequest?: boolean;
  preserveError?: boolean;
  preservedLabel?: string;
};

function getEmptyAddressPreview(label = ""): AddressPreview {
  return {
    label,
    street: "",
    number: "",
    noNumber: false,
    district: "",
    city: "",
    state: "",
    zipCode: "",
    complement: "",
    noComplement: false,
  };
}

function normalizeText(value?: string | null) {
  return value
    ?.normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function normalizeState(region?: string | null) {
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

function isValidLatitude(value: number) {
  return value >= -90 && value <= 90;
}

function isValidLongitude(value: number) {
  return value >= -180 && value <= 180;
}

function getValidRegion(
  latitude?: number | null,
  longitude?: number | null,
): Region | null {
  if (
    latitude === null ||
    latitude === undefined ||
    longitude === null ||
    longitude === undefined ||
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    !isValidLatitude(latitude) ||
    !isValidLongitude(longitude)
  ) {
    return null;
  }

  return {
    latitude,
    longitude,
    ...INITIAL_DELTA,
  };
}

function getAddressPreviewFromSavedAddress(
  address: CitizenAddress,
): AddressPreview {
  return {
    label: address.label ?? "",
    street: address.street ?? "",
    number: address.number ?? "",
    noNumber: address.noNumber,
    district: address.district ?? "",
    city: address.city ?? "",
    state: address.state ?? "",
    zipCode: address.zipCode ?? "",
    complement: address.complement ?? "",
    noComplement: address.noComplement,
  };
}

function getAddressPreviewFromGeocode(
  result: Awaited<ReturnType<typeof Location.reverseGeocodeAsync>>[number],
  label: string,
): AddressPreview {
  const streetCandidate = result?.street ?? result?.name ?? "";
  const districtCandidate = result?.district ?? "";

  const streetIsQuadra = isQuadraLike(streetCandidate);
  const districtIsQuadra = isQuadraLike(districtCandidate);

  const complementCandidate = streetIsQuadra
    ? streetCandidate
    : districtIsQuadra
      ? districtCandidate
      : "";

  return {
    label,
    street: streetIsQuadra ? "" : streetCandidate,
    number: result?.streetNumber ?? "",
    noNumber: false,
    district: districtIsQuadra ? "" : districtCandidate,
    city: result?.city ?? result?.subregion ?? "",
    state: normalizeState(result?.region),
    zipCode: result?.postalCode ?? "",
    complement: complementCandidate,
    noComplement: false,
  };
}

function getAddressPreviewText(addressPreview: AddressPreview) {
  const previewText = [
    addressPreview.street,
    addressPreview.district,
    addressPreview.city,
  ]
    .filter(Boolean)
    .join(", ");

  return previewText || "Endereço aproximado não identificado";
}

function isSameCoordinate(firstRegion: Region, secondRegion: Region) {
  return (
    Math.abs(firstRegion.latitude - secondRegion.latitude) <=
      COORDINATE_TOLERANCE &&
    Math.abs(firstRegion.longitude - secondRegion.longitude) <=
      COORDINATE_TOLERANCE
  );
}

export default function AddressMapScreen() {
  const params = useLocalSearchParams();
  const mode = Array.isArray(params.mode) ? params.mode[0] : params.mode;
  const isEditingAddress = mode === "edit";

  const [region, setRegion] = useState<Region | null>(null);
  const [addressPreview, setAddressPreview] =
    useState<AddressPreview>(getEmptyAddressPreview);
  const [error, setError] = useState("");
  const [isLoadingLocation, setIsLoadingLocation] = useState(true);
  const [isResolvingAddress, setIsResolvingAddress] = useState(false);

  const mapRef = useRef<MapView | null>(null);
  const pendingRegionAnimationRef = useRef<Region | null>(null);
  const savedRegionToIgnoreRef = useRef<Region | null>(null);
  const isMountedRef = useRef(true);
  const savedAddressRequestRef = useRef(0);
  const locationRequestRef = useRef(0);
  const addressRequestRef = useRef(0);

  function setRegionAndAnimate(nextRegion: Region) {
    setRegion(nextRegion);

    if (mapRef.current) {
      mapRef.current.animateToRegion(nextRegion, 600);
      return;
    }

    pendingRegionAnimationRef.current = nextRegion;
  }

  function handleMapRef(nextMap: MapView | null) {
    mapRef.current = nextMap;

    if (nextMap && pendingRegionAnimationRef.current) {
      nextMap.animateToRegion(pendingRegionAnimationRef.current, 600);
      pendingRegionAnimationRef.current = null;
    }
  }

  async function resolveAddress(
    latitude: number,
    longitude: number,
    options: ResolveAddressOptions = { fallback: getEmptyAddressPreview() },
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
          setAddressPreview(options.fallback);
          setError(
            "Você pode continuar com as coordenadas, mas o endereço aproximado não pôde ser atualizado sem permissão de localização.",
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

      setAddressPreview(
        result
          ? getAddressPreviewFromGeocode(result, options.fallback.label)
          : options.fallback,
      );

      if (!options.preserveError) {
        setError("");
      }
    } catch {
      if (!isMountedRef.current || addressRequestRef.current !== requestId) {
        return;
      }

      setAddressPreview(options.fallback);
    } finally {
      if (isMountedRef.current && addressRequestRef.current === requestId) {
        setIsResolvingAddress(false);
      }
    }
  }

  async function loadCurrentLocation(
    options: LoadCurrentLocationOptions = {},
  ) {
    const requestId = locationRequestRef.current + 1;
    locationRequestRef.current = requestId;

    if (options.invalidateSavedAddressRequest !== false) {
      savedAddressRequestRef.current += 1;
    }

    try {
      if (!options.preserveError) {
        setError("");
      }

      setIsLoadingLocation(true);

      const permission = await Location.requestForegroundPermissionsAsync();

      if (!isMountedRef.current || locationRequestRef.current !== requestId) {
        return;
      }

      if (permission.status !== Location.PermissionStatus.GRANTED) {
        setError(
          "Permissão de localização negada. Ative a localização para confirmar seu endereço.",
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

      savedRegionToIgnoreRef.current = null;
      setRegionAndAnimate(nextRegion);
      await resolveAddress(nextRegion.latitude, nextRegion.longitude, {
        fallback: getEmptyAddressPreview(
          options.preservedLabel ?? addressPreview.label,
        ),
        preserveError: options.preserveError,
      });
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

  async function loadSavedAddressForEdit() {
    const requestId = savedAddressRequestRef.current + 1;
    savedAddressRequestRef.current = requestId;

    try {
      setError("");
      setIsLoadingLocation(true);

      const savedAddress = await citizenAddressService.getMyAddress();

      if (
        !isMountedRef.current ||
        savedAddressRequestRef.current !== requestId
      ) {
        return;
      }

      const savedRegion = savedAddress
        ? getValidRegion(savedAddress.latitude, savedAddress.longitude)
        : null;

      if (!savedAddress || !savedRegion) {
        setError(SAVED_ADDRESS_FALLBACK_MESSAGE);
        await loadCurrentLocation({
          invalidateSavedAddressRequest: false,
          preserveError: true,
          preservedLabel: savedAddress?.label ?? "",
        });
        return;
      }

      addressRequestRef.current += 1;
      setAddressPreview(getAddressPreviewFromSavedAddress(savedAddress));
      savedRegionToIgnoreRef.current = savedRegion;
      setRegionAndAnimate(savedRegion);
    } catch {
      if (
        !isMountedRef.current ||
        savedAddressRequestRef.current !== requestId
      ) {
        return;
      }

      setError(SAVED_ADDRESS_FALLBACK_MESSAGE);
      await loadCurrentLocation({
        invalidateSavedAddressRequest: false,
        preserveError: true,
      });
    } finally {
      if (
        isMountedRef.current &&
        savedAddressRequestRef.current === requestId
      ) {
        setIsLoadingLocation(false);
      }
    }
  }

  const initializeMapOnMount = useEffectEvent(() => {
    if (isEditingAddress) {
      void loadSavedAddressForEdit();
      return;
    }

    void loadCurrentLocation();
  });

  useEffect(() => {
    isMountedRef.current = true;

    const timeoutId = setTimeout(() => {
      initializeMapOnMount();
    }, 0);

    return () => {
      clearTimeout(timeoutId);
      isMountedRef.current = false;
      savedAddressRequestRef.current += 1;
      locationRequestRef.current += 1;
      addressRequestRef.current += 1;
    };
  }, []);

  function handleRegionChangeComplete(nextRegion: Region) {
    const savedRegionToIgnore = savedRegionToIgnoreRef.current;

    if (savedRegionToIgnore) {
      savedRegionToIgnoreRef.current = null;

      if (isSameCoordinate(savedRegionToIgnore, nextRegion)) {
        setRegion(nextRegion);
        return;
      }
    }

    setRegion(nextRegion);
    void resolveAddress(nextRegion.latitude, nextRegion.longitude, {
      fallback: getEmptyAddressPreview(addressPreview.label),
    });
  }

  function handleConfirmAddress() {
    if (!region) {
      setError("Localização não encontrada. Tente novamente.");
      return;
    }

    if (isLoadingLocation || isResolvingAddress) {
      setError("Aguarde a atualização do local antes de continuar.");
      return;
    }

    const formHref = {
      pathname: "/(citizen)/address-setup/form",
      params: {
        mode: isEditingAddress ? "edit" : "create",
        latitude: String(region.latitude),
        longitude: String(region.longitude),
        label: addressPreview.label,
        street: addressPreview.street,
        number: addressPreview.number,
        noNumber: addressPreview.noNumber ? "true" : "false",
        district: addressPreview.district,
        city: addressPreview.city,
        state: addressPreview.state,
        zipCode: addressPreview.zipCode,
        complement: addressPreview.complement,
        noComplement: addressPreview.noComplement ? "true" : "false",
      },
    } as unknown as Href;

    router.push(formHref);
  }

  const headerText = isEditingAddress
    ? {
        description:
          "O mapa começa no endereço salvo. Ajuste o ponto se precisar e continue para revisar os dados.",
        eyebrow: "Edição de endereço",
        title: "Atualize sua localização",
      }
    : {
        description:
          "Confira se o ponto no mapa está próximo do seu endereço. Você poderá completar os dados na próxima tela.",
        eyebrow: "Endereço do cidadão",
        title: "Confirme sua localização",
      };

  if (isLoadingLocation && !region) {
    return <Loading />;
  }

  return (
    <Screen>
      <View style={styles.container}>
        <View style={styles.header}>
          <Text style={styles.eyebrow}>{headerText.eyebrow}</Text>
          <Text style={styles.title}>{headerText.title}</Text>
          <Text style={styles.description}>{headerText.description}</Text>
        </View>

        <View style={styles.mapCard}>
          {region ? (
            <>
              <MapView
                ref={handleMapRef}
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
            <Text style={styles.previewLabel}>Localização no mapa</Text>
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
            onPress={() => {
              void loadCurrentLocation();
            }}
            title="Usar localização atual"
            variant="ghost"
          />
          <Button
            disabled={!region || isLoadingLocation || isResolvingAddress}
            onPress={handleConfirmAddress}
            title={isEditingAddress ? "Continuar edição" : "Confirmar endereço"}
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
    height: 360,
    overflow: "hidden",
    position: "relative",
    shadowColor: colors.text,
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.08,
    shadowRadius: 16,
    elevation: 4,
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
    height: 48,
    justifyContent: "center",
    shadowColor: "#064E3B",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.24,
    shadowRadius: 12,
    width: 48,
    elevation: 8,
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
