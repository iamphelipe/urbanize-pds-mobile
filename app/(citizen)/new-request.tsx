import { MaterialIcons } from "@expo/vector-icons";
import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import * as Location from "expo-location";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Href, router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { Button } from "@/src/components/Button";
import { Input } from "@/src/components/Input";
import { useOnlineStatus } from "@/hooks/useOnlineStatus";

import { Screen } from "@/src/components/Screen";
import { PlatformDisclosure } from "@/src/components/PlatformDisclosure";
import {
  getCachedCitizenAddress,
  getCachedMunicipalityAvailability,
  getCachedServiceCategories,
} from "@/src/offline/requestFormCacheStorage";
import { savePendingServiceRequest } from "@/src/offline/pendingServiceRequestStorage";
import { citizenAddressService } from "@/src/services/citizenAddressService";
import { municipalityRegionService } from "@/src/services/municipalityRegionService";
import { serviceRequestService } from "@/src/services/serviceRequestService";
import { useAuthStore } from "@/src/store/authStore";
import { colors, radii, spacing } from "@/src/theme/theme";
import { AvailableServiceCategory } from "@/src/types";

const MAX_IMAGES = 5;
const MANUAL_TRIAGE_AREA_ID = "MANUAL_TRIAGE";
const MANUAL_TRIAGE_CATEGORY_KEY = "OTHER";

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

type SelectedImage = {
  uri: string;
  name?: string;
  type?: string;
};

type RequestAddressFields = {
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

function getAddressFieldsFromGeocode(
  address: GeocodedAddress,
): RequestAddressFields {
  const streetCandidate = address.street ?? address.name ?? "";
  const districtCandidate = address.district ?? "";

  const streetIsQuadra = isQuadraLike(streetCandidate);
  const districtIsQuadra = isQuadraLike(districtCandidate);

  const complementCandidate = streetIsQuadra
    ? streetCandidate
    : districtIsQuadra
      ? districtCandidate
      : "";

  return {
    street: streetIsQuadra ? "" : streetCandidate,
    district: districtIsQuadra
      ? ""
      : districtCandidate || address.subregion || "",
    city: address.city || address.subregion || "",
    state: getUfFromRegion(address.region),
    zipCode: address.postalCode ?? "",
    complement: complementCandidate,
  };
}

function getImageName(uri: string, index: number) {
  return uri.split("/").pop() || `solicitacao-${index + 1}.jpg`;
}

function getImageMimeType(fileName: string) {
  const extension = fileName.split(".").pop()?.toLowerCase();

  if (extension === "png") {
    return "image/png";
  }

  if (extension === "webp") {
    return "image/webp";
  }

  return "image/jpeg";
}

function getParamValue(value: string | string[] | undefined) {
  if (Array.isArray(value)) {
    return value[0] ?? "";
  }

  return value ?? "";
}

function hasValidCoordinates(latitude: string, longitude: string) {
  const normalizedLatitude = latitude.trim();
  const normalizedLongitude = longitude.trim();

  if (!normalizedLatitude || !normalizedLongitude) {
    return false;
  }

  const parsedLatitude = Number(normalizedLatitude);
  const parsedLongitude = Number(normalizedLongitude);

  return (
    Number.isFinite(parsedLatitude) &&
    Number.isFinite(parsedLongitude) &&
    parsedLatitude >= -90 &&
    parsedLatitude <= 90 &&
    parsedLongitude >= -180 &&
    parsedLongitude <= 180
  );
}

function logRequestScreenError(context: string, error: unknown) {
  console.log("[Urbanize Request Error]", {
    context,
    name: error instanceof Error ? error.name : "UnknownError",
    message: error instanceof Error ? error.message : "Erro desconhecido",
  });
}

export default function NewRequestScreen() {
  const queryClient = useQueryClient();
  const isOnline = useOnlineStatus();
  const userId = useAuthStore(
    (store) => store.user?.id ?? null,
  );
  const authStatus = useAuthStore((store) => store.status);
  const isAuthenticated =
    authStatus === "authenticated" && Boolean(userId);

  const params = useLocalSearchParams();

  const selectedLatitude = getParamValue(params.latitude);
  const selectedLongitude = getParamValue(params.longitude);
  const selectedStreet = getParamValue(params.street);
  const selectedDistrict = getParamValue(params.district);
  const selectedCity = getParamValue(params.city);
  const selectedState = getParamValue(params.state);
  const selectedZipCode = getParamValue(params.zipCode);
  const selectedComplement = getParamValue(params.complement);
  const hasSelectedAddressFromParams = hasValidCoordinates(
    selectedLatitude,
    selectedLongitude,
  );
  const [description, setDescription] = useState("");

  const [street, setStreet] = useState(selectedStreet);
  const [district, setDistrict] = useState(selectedDistrict);
  const [city, setCity] = useState(selectedCity);
  const [state, setState] = useState(selectedState);
  const [complement, setComplement] = useState(selectedComplement);
  const [zipCode, setZipCode] = useState(selectedZipCode);
  const [latitude, setLatitude] = useState(selectedLatitude);
  const [longitude, setLongitude] = useState(selectedLongitude);
  const [availabilityLocation, setAvailabilityLocation] = useState({
    city: selectedCity.trim(),
    state: selectedState.trim().toUpperCase(),
    district: selectedDistrict.trim(),
  });
  const [selectedAreaId, setSelectedAreaId] = useState<string | null>(null);
  const [selectedCategoryKey, setSelectedCategoryKey] = useState<string | null>(
    null,
  );
  const [images, setImages] = useState<SelectedImage[]>([]);
  const [isPickingPhotos, setIsPickingPhotos] = useState(false);
  const photoPickerActiveRef = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const [isLoadingLocation, setIsLoadingLocation] = useState(false);
  const [isSavingOffline, setIsSavingOffline] = useState(false);

  const hasLocation = hasValidCoordinates(latitude, longitude);
  const normalizedOccurrenceCity = city.trim();
  const normalizedOccurrenceState = state.trim().toUpperCase();
  const normalizedOccurrenceDistrict = district.trim();

  const canResolveAvailability =
    hasLocation &&
    normalizedOccurrenceCity.length >= 2 &&
    normalizedOccurrenceState.length === 2 &&
    availabilityLocation.city === normalizedOccurrenceCity &&
    availabilityLocation.state === normalizedOccurrenceState &&
    availabilityLocation.district === normalizedOccurrenceDistrict;

  const isMountedRef = useRef(true);
  const currentLocationRequestRef = useRef(0);
  const savedAddressRequestRef = useRef(0);
  const hasSelectedAddressFromParamsRef = useRef(
    hasSelectedAddressFromParams,
  );

  const availabilityQuery = useQuery({
    enabled: canResolveAvailability,
    queryKey: [
      "municipality-region-availability",
      isOnline ? "online" : "offline",
      availabilityLocation.city,
      availabilityLocation.state,
      availabilityLocation.district,
    ],
    queryFn: async () => {
      if (isOnline) {
        return municipalityRegionService.checkAvailability(
          availabilityLocation.city,
          availabilityLocation.state,
          availabilityLocation.district,
        );
      }

      const cachedAvailability =
        await getCachedMunicipalityAvailability(
          availabilityLocation.city,
          availabilityLocation.state,
          availabilityLocation.district,
        );

      if (!cachedAvailability) {
        throw new Error(
          "Não há dados de atendimento salvos para esta localização.",
        );
      }

      return cachedAvailability.data;
    },
    networkMode: "always",
    staleTime: 5 * 60 * 1000,
  });

  const resolvedMunicipality = availabilityQuery.data?.available
    ? availabilityQuery.data.municipality
    : null;

  const matchedMunicipalityRegion = availabilityQuery.data?.available
    ? availabilityQuery.data.matchedRegion
    : null;

  const isMunicipalDistrictAddress =
    canResolveAvailability &&
    matchedMunicipalityRegion !== null &&
    normalizedOccurrenceDistrict.length > 0 &&
    normalizeText(normalizedOccurrenceDistrict) ===
      normalizeText(matchedMunicipalityRegion.name);

  const districtFieldLabel = isMunicipalDistrictAddress
    ? "Distrito"
    : "Bairro";

  const districtFieldPlaceholder =
    isMunicipalDistrictAddress && matchedMunicipalityRegion
      ? `Ex: ${matchedMunicipalityRegion.name}`
      : "Ex: Centro";

  const categoryLocation = {
    city: resolvedMunicipality?.name ?? "",
    state: resolvedMunicipality?.state.trim().toUpperCase() ?? "",
  };

  const canLoadCategories =
    canResolveAvailability &&
    availabilityQuery.data?.available === true &&
    categoryLocation.city.length >= 2 &&
    categoryLocation.state.length === 2;

  const categoriesQuery = useQuery({
    enabled: canLoadCategories,
    queryKey: [
      "service-request-categories",
      isOnline ? "online" : "offline",
      categoryLocation.city,
      categoryLocation.state,
    ],
    queryFn: async () => {
      if (isOnline) {
        return serviceRequestService.availableCategories(
          categoryLocation.city,
          categoryLocation.state,
        );
      }

      const cachedCategories =
        await getCachedServiceCategories(
          categoryLocation.city,
          categoryLocation.state,
        );

      if (!cachedCategories) {
        throw new Error(
          "Não há serviços salvos para esta localização.",
        );
      }

      return cachedCategories.data;
    },
    networkMode: "always",
    staleTime: 5 * 60 * 1000,
  });

  const availableCategories = useMemo(
    () => categoriesQuery.data?.categories ?? [],
    [categoriesQuery.data?.categories],
  );

  const departments = useMemo(() => {
    const departmentsById = new Map<string, { id: string; name: string }>();

    for (const category of availableCategories) {
      if (category.id && category.department && category.routesAutomatically) {
        departmentsById.set(category.department.id, category.department);
      }
    }

    return Array.from(departmentsById.values()).sort((left, right) =>
      left.name.localeCompare(right.name, "pt-BR"),
    );
  }, [availableCategories]);

  const selectedAreaCategories = useMemo(
    () =>
      availableCategories.filter(
        (category) =>
          category.id !== null &&
          category.department?.id === selectedAreaId &&
          category.routesAutomatically,
      ),
    [availableCategories, selectedAreaId],
  );

  const manualTriageCategory = useMemo(
    () => availableCategories.find((category) => category.id === null) ?? null,
    [availableCategories],
  );

  const selectedCategory = useMemo<AvailableServiceCategory | null>(() => {
    if (selectedCategoryKey === null) {
      return null;
    }

    if (selectedCategoryKey === MANUAL_TRIAGE_CATEGORY_KEY) {
      return manualTriageCategory;
    }

    return (
      availableCategories.find(
        (category) => category.id === selectedCategoryKey,
      ) ?? null
    );
  }, [availableCategories, manualTriageCategory, selectedCategoryKey]);

  const createMutation = useMutation({
    mutationFn: serviceRequestService.create,
    onSuccess: async (request) => {
      if (useAuthStore.getState().user?.id !== userId) {
        return;
      }

      await queryClient.invalidateQueries({
        queryKey: ["service-requests", userId],
      });
      router.replace({
        pathname: "/requests/[id]",
        params: { id: request.id },
      } as unknown as Href);
    },
    onError: (err) => {
      setError(
        err instanceof Error
          ? err.message
          : "Não foi possível criar a solicitação.",
      );
    },
  });

  const fillAddressFromCoordinates = useCallback(
    async (coords: Location.LocationObjectCoords, requestId: number) => {
      try {
        const [address] = await Location.reverseGeocodeAsync({
          latitude: coords.latitude,
          longitude: coords.longitude,
        });

        if (
          !isMountedRef.current ||
          currentLocationRequestRef.current !== requestId
        ) {
          return;
        }

        if (!address) {
          setStreet("");
          setDistrict("");
          setCity("");
          setState("");
          setZipCode("");
          setComplement("");
          return;
        }

        const nextAddress = getAddressFieldsFromGeocode(address);

        setStreet(nextAddress.street);
        setDistrict(nextAddress.district);
        setCity(nextAddress.city);
        setState(nextAddress.state);
        setZipCode(nextAddress.zipCode);
        setComplement(nextAddress.complement);
      } catch (error) {
        logRequestScreenError("reverse-geocode", error);

        if (
          !isMountedRef.current ||
          currentLocationRequestRef.current !== requestId
        ) {
          return;
        }

        setStreet("");
        setDistrict("");
        setCity("");
        setState("");
        setZipCode("");
        setComplement("");
      }
    },
    [],
  );

  const handleUseCurrentLocation = useCallback(async () => {
    const requestId = currentLocationRequestRef.current + 1;
    currentLocationRequestRef.current = requestId;
    savedAddressRequestRef.current += 1;

    setError(null);
    setIsLoadingLocation(true);

    try {
      const permission = await Location.requestForegroundPermissionsAsync();

      if (
        !isMountedRef.current ||
        currentLocationRequestRef.current !== requestId
      ) {
        return;
      }

      if (!permission.granted) {
        setError(
          "Permita o acesso à localização para registrar onde está o problema.",
        );
        return;
      }

      const currentLocation = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });

      if (
        !isMountedRef.current ||
        currentLocationRequestRef.current !== requestId
      ) {
        return;
      }

      setLatitude(String(currentLocation.coords.latitude));
      setLongitude(String(currentLocation.coords.longitude));

      await fillAddressFromCoordinates(currentLocation.coords, requestId);
    } catch (error) {
      logRequestScreenError("current-location", error);

      if (
        isMountedRef.current &&
        currentLocationRequestRef.current === requestId
      ) {
        setError("Não foi possível obter sua localização. Tente novamente.");
      }
    } finally {
      if (
        isMountedRef.current &&
        currentLocationRequestRef.current === requestId
      ) {
        setIsLoadingLocation(false);
      }
    }
  }, [fillAddressFromCoordinates]);

  const loadSavedAddress = useCallback(async () => {
    const requestId = savedAddressRequestRef.current + 1;
    savedAddressRequestRef.current = requestId;

    try {
      const address = isOnline
        ? await citizenAddressService.getMyAddress()
        : userId
          ? (await getCachedCitizenAddress(userId))?.address ?? null
          : null;

      if (
        !isMountedRef.current ||
        savedAddressRequestRef.current !== requestId ||
        hasSelectedAddressFromParamsRef.current
      ) {
        return;
      }

      if (!address) {
        setError(
          isOnline
            ? "Cadastre um endereço antes de criar uma solicitação."
            : "Não há um endereço salvo disponível para uso offline.",
        );
        return;
      }

      setStreet(address.street ?? "");
      setDistrict(address.district ?? "");
      setCity(address.city ?? "");
      setState(address.state ?? "");
      setComplement(address.complement ?? "");
      setZipCode(address.zipCode ?? "");

      if (
        address.latitude !== null &&
        address.latitude !== undefined &&
        address.longitude !== null &&
        address.longitude !== undefined
      ) {
        setLatitude(String(address.latitude));
        setLongitude(String(address.longitude));
        return;
      }

      setError(
        "O endereço salvo não possui coordenadas. Atualize seu endereço no mapa.",
      );
    } catch (error) {
      logRequestScreenError("saved-address", error);
      if (
        isMountedRef.current &&
        savedAddressRequestRef.current === requestId &&
        !hasSelectedAddressFromParamsRef.current
      ) {
        setError("Não foi possível carregar seu endereço salvo.");
      }
    }
  }, [isOnline, userId]);

  async function handlePickPhotos(source: "camera" | "gallery") {
    if (photoPickerActiveRef.current) return;
    setError(null);

    if (images.length >= MAX_IMAGES) {
      setError(`Você pode enviar no máximo ${MAX_IMAGES} fotos.`);
      return;
    }

    photoPickerActiveRef.current = true;
    setIsPickingPhotos(true);
    try {
      if (source === "camera") {
        const permission = await ImagePicker.requestCameraPermissionsAsync();
        if (!permission.granted) {
          setError("Permita o acesso à câmera para tirar a foto do problema.");
          return;
        }
      }

      const result = source === "camera"
        ? await ImagePicker.launchCameraAsync({
            allowsEditing: false,
            mediaTypes: ["images"],
            quality: 0.85,
          })
        : await ImagePicker.launchImageLibraryAsync({
            allowsEditing: false,
            mediaTypes: ["images"],
            quality: 0.85,
            allowsMultipleSelection: true,
            selectionLimit: MAX_IMAGES - images.length,
          });

      if (result.canceled) return;
      const selectedImages = result.assets.map((asset, index) => {
        const name = asset.fileName ?? getImageName(asset.uri, images.length + index);
        return { uri: asset.uri, name, type: asset.mimeType ?? getImageMimeType(name) };
      });
      setImages((currentImages) => {
        const seen = new Set(currentImages.map((image) => image.uri));
        const additions = selectedImages.filter((image) => {
          if (seen.has(image.uri)) return false;
          seen.add(image.uri);
          return true;
        });
        return [...currentImages, ...additions].slice(0, MAX_IMAGES);
      });
    } catch {
      setError(source === "camera"
        ? "Não foi possível abrir a câmera. Tente novamente."
        : "Não foi possível abrir a galeria. Tente novamente.");
    } finally {
      photoPickerActiveRef.current = false;
      setIsPickingPhotos(false);
    }
  }

  function handleRemoveImage(uri: string) {
    setImages((currentImages) =>
      currentImages.filter((image) => image.uri !== uri),
    );
  }

  function handleSelectArea(areaId: string) {
    setSelectedAreaId(areaId);
    setSelectedCategoryKey(null);
    setError(null);
  }

  async function handleSubmit() {
    setError(null);

    const normalizedDescription = description.trim();
    const normalizedStreet = street.trim();
    const normalizedDistrict = district.trim();
    const normalizedCity = city.trim();
    const normalizedState = state.trim().toUpperCase();
    const normalizedComplement = complement.trim();
    const normalizedZipCode = zipCode.trim();

    function reportValidationError(field: string, message: string) {
      console.log("[Urbanize Request Validation]", {
        field,
        message,
      });

      setError(message);
    }

    if (!isAuthenticated) {
      reportValidationError(
        "session",
        "Entre novamente para enviar ou salvar uma solicitação.",
      );
      return;
    }

    if (normalizedDescription.length < 10) {
      reportValidationError(
        "description",
        "Descrição deve ter no mínimo 10 caracteres.",
      );
      return;
    }

    if (normalizedDescription.length > 1000) {
      reportValidationError(
        "description",
        "Descrição deve ter no máximo 1000 caracteres.",
      );
      return;
    }

    if (normalizedStreet.length < 3) {
      reportValidationError("street", "Rua deve ter no mínimo 3 caracteres.");
      return;
    }

    if (normalizedStreet.length > 160) {
      reportValidationError("street", "Rua deve ter no máximo 160 caracteres.");
      return;
    }

    if (normalizedDistrict.length < 2) {
      reportValidationError(
        "district",
        `${districtFieldLabel} deve ter no mínimo 2 caracteres.`,
      );
      return;
    }

    if (normalizedDistrict.length > 120) {
      reportValidationError(
        "district",
        `${districtFieldLabel} deve ter no máximo 120 caracteres.`,
      );
      return;
    }

    if (normalizedCity.length < 2) {
      reportValidationError("city", "Cidade deve ter no mínimo 2 caracteres.");
      return;
    }

    if (normalizedCity.length > 120) {
      reportValidationError(
        "city",
        "Cidade deve ter no máximo 120 caracteres.",
      );
      return;
    }

    if (normalizedState.length !== 2) {
      reportValidationError("state", "Estado deve ter exatamente 2 letras.");
      return;
    }

    if (normalizedComplement.length > 160) {
      reportValidationError(
        "complement",
        "Complemento deve ter no máximo 160 caracteres.",
      );
      return;
    }

    if (normalizedZipCode.length > 12) {
      reportValidationError("zipCode", "CEP deve ter no máximo 12 caracteres.");
      return;
    }

    if (!hasValidCoordinates(latitude, longitude)) {
      reportValidationError(
        "location",
        "Escolha um endereço válido no mapa antes de enviar a solicitação.",
      );
      return;
    }

    if (!canResolveAvailability) {
      reportValidationError(
        "categoryLocation",
        "Informe uma cidade e uma UF válidas para verificar o atendimento.",
      );
      return;
    }

    if (availabilityQuery.isPending) {
      setError(
        "Aguarde a verificação de atendimento desta localização.",
      );
      return;
    }

    if (availabilityQuery.isError) {
      reportValidationError(
        "availability",
        "Não foi possível verificar o atendimento desta localização. Tente novamente.",
      );
      return;
    }

    if (availabilityQuery.data?.available === false) {
      reportValidationError(
        "availability",
        availabilityQuery.data.message,
      );
      return;
    }

    if (!canLoadCategories) {
      reportValidationError(
        "categoryLocation",
        "Não foi possível identificar o município cadastrado para esta localização.",
      );
      return;
    }

    if (categoriesQuery.isPending) {
      setError("Aguarde o carregamento dos serviços disponíveis.");
      return;
    }

    if (categoriesQuery.isError) {
      reportValidationError(
        "categories",
        "Recarregue os serviços disponíveis antes de continuar.",
      );
      return;
    }

    if (!selectedCategory) {
      reportValidationError(
        "category",
        "Selecione a secretaria desejada e o tipo de serviço.",
      );
      return;
    }

    const payload = {
      description: normalizedDescription,
      categoryId: selectedCategory.id ?? MANUAL_TRIAGE_CATEGORY_KEY,
      latitude: latitude.trim(),
      longitude: longitude.trim(),
      street: normalizedStreet,
      district: normalizedDistrict,
      city: normalizedCity,
      state: normalizedState,
      complement: normalizedComplement || undefined,
      zipCode: normalizedZipCode || undefined,
      images,
    };

    if (!isOnline) {
      if (!userId) {
        reportValidationError(
          "session",
          "Não foi possível identificar sua sessão para salvar a solicitação offline.",
        );
        return;
      }

      setIsSavingOffline(true);

      try {
        await savePendingServiceRequest(
          userId,
          payload,
        );

        await queryClient.invalidateQueries({
          queryKey: ["pending-service-requests", userId],
        });

        setIsSavingOffline(false);

        router.replace("/my-requests" as Href);
      } catch (error) {
        logRequestScreenError(
          "save-offline-request",
          error,
        );

        setIsSavingOffline(false);

        setError(
          error instanceof Error
            ? error.message
            : "Não foi possível salvar a solicitação no aparelho.",
        );
      }

      return;
    }

    createMutation.mutate(payload);
  }

  function handleOpenLocationPicker() {
    const locationPickerHref = {
      pathname: "/(citizen)/request-location-picker",
      params: {
        latitude,
        longitude,
        street,
        district,
        city,
        state,
        zipCode,
        complement,
      },
    } as unknown as Href;

    router.push(locationPickerHref);
  }

  useEffect(() => {
    isMountedRef.current = true;

    return () => {
      isMountedRef.current = false;
      currentLocationRequestRef.current += 1;
      savedAddressRequestRef.current += 1;
    };
  }, []);

  useEffect(() => {
    hasSelectedAddressFromParamsRef.current = hasSelectedAddressFromParams;

    if (!hasSelectedAddressFromParams) {
      return;
    }

    const timeoutId = setTimeout(() => {
      if (!isMountedRef.current) {
        return;
      }

      currentLocationRequestRef.current += 1;
      savedAddressRequestRef.current += 1;

      setLatitude(selectedLatitude);
      setLongitude(selectedLongitude);
      setStreet(selectedStreet);
      setDistrict(selectedDistrict);
      setCity(selectedCity);
      setState(selectedState);
      setZipCode(selectedZipCode);
      setComplement(selectedComplement);
      setError(null);
    }, 0);

    return () => {
      clearTimeout(timeoutId);
    };
  }, [
    hasSelectedAddressFromParams,
    selectedCity,
    selectedComplement,
    selectedDistrict,
    selectedLatitude,
    selectedLongitude,
    selectedState,
    selectedStreet,
    selectedZipCode,
  ]);

  useEffect(() => {
    if (hasSelectedAddressFromParams) {
      return;
    }

    const timeoutId = setTimeout(() => {
      void loadSavedAddress();
    }, 0);

    return () => {
      clearTimeout(timeoutId);
    };
  }, [hasSelectedAddressFromParams, loadSavedAddress]);

  useEffect(() => {
    const normalizedCity = city.trim();
    const normalizedState = state.trim().toUpperCase();
    const normalizedDistrict = district.trim();
    const hasValidAvailabilityLocation =
      hasLocation &&
      normalizedCity.length >= 2 &&
      normalizedState.length === 2;

    const timeoutId = setTimeout(() => {
      setSelectedAreaId(null);
      setSelectedCategoryKey(null);
      setAvailabilityLocation({
        city: hasValidAvailabilityLocation ? normalizedCity : "",
        state: hasValidAvailabilityLocation ? normalizedState : "",
        district: hasValidAvailabilityLocation ? normalizedDistrict : "",
      });
    }, hasValidAvailabilityLocation ? 400 : 0);

    return () => {
      clearTimeout(timeoutId);
    };
  }, [city, district, hasLocation, state]);

  return (
    <Screen scroll>
      <PlatformDisclosure />

      <View style={styles.header}>
        <Text style={styles.title}>Nova solicitação</Text>
        <Text style={styles.subtitle}>
          Informe o problema e confirme o endereço. Se desejar, adicione fotos
          para complementar a solicitação.
        </Text>
      </View>

      <View style={styles.locationCard}>
        <View style={styles.locationIcon}>
          <MaterialIcons
            color={colors.primary}
            name={hasLocation ? "my-location" : "location-searching"}
            size={24}
          />
        </View>

        <View style={styles.locationContent}>
          <Text style={styles.locationTitle}>
            {hasLocation ? "Endereço selecionado" : "Endereço necessário"}
          </Text>
          <Text style={styles.locationDescription}>
            {hasLocation
              ? "Usaremos o endereço informado para associar o relato à localização correta na plataforma."
              : "Cadastre ou escolha um endereço no mapa antes de enviar a solicitação."}
          </Text>
        </View>
      </View>

      <Button
        isLoading={isLoadingLocation}
        onPress={handleUseCurrentLocation}
        title="Usar localização atual deste problema"
        variant="secondary"
      />

      <Button
        onPress={handleOpenLocationPicker}
        title="Escolher local no mapa"
        variant="ghost"
      />

      <View style={styles.categorySection}>
        <Text style={styles.sectionTitle}>Classificação do serviço</Text>
        <Text style={styles.categoryHelp}>
          Primeiro selecione a secretaria desejada. Depois escolha o serviço que
          melhor representa o problema.
        </Text>

        {!canResolveAvailability ? (
          <View style={styles.categoryFeedback}>
            <MaterialIcons
              color={colors.textMuted}
              name="location-searching"
              size={22}
            />
            <Text style={styles.categoryFeedbackText}>
              Confirme o endereço, a cidade e a UF para carregar os serviços
              disponíveis na plataforma.
            </Text>
          </View>
        ) : null}

        {canResolveAvailability && availabilityQuery.isPending ? (
          <View style={styles.categoryFeedback}>
            <MaterialIcons
              color={colors.primary}
              name="location-searching"
              size={22}
            />
            <Text style={styles.categoryFeedbackText}>
              Verificando o cadastro desta cidade ou distrito no Urbanize...
            </Text>
          </View>
        ) : null}

        {canResolveAvailability && availabilityQuery.isError ? (
          <View style={styles.categoryFeedback}>
            <MaterialIcons
              color={colors.danger}
              name="error-outline"
              size={22}
            />
            <View style={styles.categoryFeedbackContent}>
              <Text style={styles.categoryFeedbackText}>
                Não foi possível verificar o atendimento desta localização.
              </Text>
              <Pressable onPress={() => availabilityQuery.refetch()}>
                <Text style={styles.retryText}>Tentar novamente</Text>
              </Pressable>
            </View>
          </View>
        ) : null}

        {canResolveAvailability &&
        availabilityQuery.data?.available === false ? (
          <View style={styles.categoryFeedback}>
            <MaterialIcons
              color={colors.danger}
              name="error-outline"
              size={22}
            />
            <Text style={styles.categoryFeedbackText}>
              {availabilityQuery.data.message}
            </Text>
          </View>
        ) : null}

        {canLoadCategories && matchedMunicipalityRegion ? (
          <View style={styles.categoryFeedback}>
            <MaterialIcons
              color={colors.primary}
              name="account-balance"
              size={22}
            />
            <Text style={styles.categoryFeedbackText}>
              Distrito {matchedMunicipalityRegion.name}, vinculado no Urbanize a{" "}
              {resolvedMunicipality?.name} - {resolvedMunicipality?.state}.
            </Text>
          </View>
        ) : null}

        {canLoadCategories && categoriesQuery.isPending ? (
          <View style={styles.categoryFeedback}>
            <MaterialIcons
              color={colors.primary}
              name="hourglass-empty"
              size={22}
            />
            <Text style={styles.categoryFeedbackText}>
              Carregando áreas e serviços disponíveis...
            </Text>
          </View>
        ) : null}

        {canLoadCategories && categoriesQuery.isError ? (
          <View style={styles.categoryFeedback}>
            <MaterialIcons
              color={colors.danger}
              name="error-outline"
              size={22}
            />
            <View style={styles.categoryFeedbackContent}>
              <Text style={styles.categoryFeedbackText}>
                Não foi possível carregar os serviços desta cidade.
              </Text>
              <Pressable onPress={() => categoriesQuery.refetch()}>
                <Text style={styles.retryText}>Tentar novamente</Text>
              </Pressable>
            </View>
          </View>
        ) : null}

        {canLoadCategories &&
        categoriesQuery.data &&
        !categoriesQuery.isError ? (
          <>
            <Text style={styles.municipalityText}>
              Categorias cadastradas para {categoriesQuery.data.municipality.name} -{" "}
              {categoriesQuery.data.municipality.state}
            </Text>

            <Text style={styles.label}>Secretaria desejada</Text>
            <View style={styles.categoryGrid}>
              {departments.map((department) => {
                const selected = selectedAreaId === department.id;

                return (
                  <Pressable
                    accessibilityRole="radio"
                    accessibilityState={{ checked: selected }}
                    key={department.id}
                    onPress={() => handleSelectArea(department.id)}
                    style={[
                      styles.categoryButton,
                      selected && styles.categoryButtonSelected,
                    ]}
                  >
                    <Text
                      style={[
                        styles.categoryText,
                        selected && styles.categoryTextSelected,
                      ]}
                    >
                      {department.name}
                    </Text>
                  </Pressable>
                );
              })}

              {manualTriageCategory ? (
                <Pressable
                  accessibilityRole="radio"
                  accessibilityState={{
                    checked: selectedAreaId === MANUAL_TRIAGE_AREA_ID,
                  }}
                  onPress={() => handleSelectArea(MANUAL_TRIAGE_AREA_ID)}
                  style={[
                    styles.categoryButton,
                    selectedAreaId === MANUAL_TRIAGE_AREA_ID &&
                      styles.categoryButtonSelected,
                  ]}
                >
                  <Text
                    style={[
                      styles.categoryText,
                      selectedAreaId === MANUAL_TRIAGE_AREA_ID &&
                        styles.categoryTextSelected,
                    ]}
                  >
                    Não encontrei minha área
                  </Text>
                </Pressable>
              ) : null}
            </View>

            {selectedAreaId && selectedAreaId !== MANUAL_TRIAGE_AREA_ID ? (
              <View style={styles.serviceSection}>
                <Text style={styles.label}>Tipo de serviço</Text>
                <View style={styles.serviceList}>
                  {selectedAreaCategories.map((category) => {
                    const selected = selectedCategoryKey === category.id;

                    return (
                      <Pressable
                        accessibilityRole="radio"
                        accessibilityState={{ checked: selected }}
                        key={category.id}
                        onPress={() => {
                          setSelectedCategoryKey(category.id);
                          setError(null);
                        }}
                        style={[
                          styles.serviceButton,
                          selected && styles.serviceButtonSelected,
                        ]}
                      >
                        <View style={styles.serviceContent}>
                          <Text
                            style={[
                              styles.serviceText,
                              selected && styles.categoryTextSelected,
                            ]}
                          >
                            {category.name}
                          </Text>
                          {category.description ? (
                            <Text style={styles.serviceDescription}>
                              {category.description}
                            </Text>
                          ) : null}
                        </View>
                        <MaterialIcons
                          color={selected ? colors.primary : colors.textMuted}
                          name={
                            selected
                              ? "radio-button-checked"
                              : "radio-button-unchecked"
                          }
                          size={22}
                        />
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            ) : null}

            {selectedAreaId === MANUAL_TRIAGE_AREA_ID &&
            manualTriageCategory ? (
              <Pressable accessibilityRole="radio"
                accessibilityState={{ checked: selectedCategoryKey === MANUAL_TRIAGE_CATEGORY_KEY }}
                onPress={() => { setSelectedCategoryKey(MANUAL_TRIAGE_CATEGORY_KEY); setError(null); }}
                style={[styles.serviceButton, selectedCategoryKey === MANUAL_TRIAGE_CATEGORY_KEY && styles.serviceButtonSelected]}>
                <View style={styles.serviceContent}>
                  <Text style={[styles.serviceText, selectedCategoryKey === MANUAL_TRIAGE_CATEGORY_KEY && styles.categoryTextSelected]}>
                    {manualTriageCategory.name}
                  </Text>
                  <Text style={styles.serviceDescription}>
                    {manualTriageCategory.description ??
                      "O registro será classificado manualmente pela equipe responsável na plataforma."}
                  </Text>
                </View>
                <MaterialIcons
                  color={selectedCategoryKey === MANUAL_TRIAGE_CATEGORY_KEY ? colors.primary : colors.textMuted}
                  name={selectedCategoryKey === MANUAL_TRIAGE_CATEGORY_KEY ? "radio-button-checked" : "radio-button-unchecked"}
                  size={22}
                />
              </Pressable>
            ) : null}
          </>
        ) : null}
      </View>

      <Input
        label="Descrição"
        multiline
        numberOfLines={5}
        onChangeText={setDescription}
        placeholder="Conte o que está acontecendo"
        style={styles.textarea}
        textAlignVertical="top"
        value={description}
      />

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Endereço</Text>
        <Text style={styles.sectionDescription}>
          Revise os dados preenchidos automaticamente e corrija se precisar.
        </Text>

        <Input
          label="Rua"
          onChangeText={setStreet}
          placeholder="Ex: Rua Jequiá"
          value={street}
        />
        <Input
          label={districtFieldLabel}
          onChangeText={setDistrict}
          placeholder={districtFieldPlaceholder}
          value={district}
        />
        <Input
          label="Cidade"
          onChangeText={setCity}
          placeholder="Ex: Natividade"
          value={city}
        />
        <Input
          autoCapitalize="characters"
          label="Estado"
          maxLength={2}
          onChangeText={setState}
          placeholder="Ex: TO"
          value={state}
        />
        <Input
          label="Complemento"
          onChangeText={setComplement}
          placeholder="Ponto de referência, número ou detalhe"
          value={complement}
        />
      </View>

      <View style={styles.section}>
        <View style={styles.photoHeader}>
          <View style={styles.photoHeading}>
            <Text style={styles.sectionTitle}>Fotos (opcional)</Text>
            <Text style={styles.photoHint}>
              Se desejar, adicione até 5 fotos do problema.
            </Text>
          </View>

          <View style={styles.photoActions}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Tirar foto com a câmera"
              disabled={isPickingPhotos || images.length >= MAX_IMAGES}
              onPress={() => handlePickPhotos("camera")}
              style={styles.addPhotoButton}
            >
              <MaterialIcons color={colors.primary} name="photo-camera" size={20} />
              <Text style={styles.addPhotoText}>Câmera</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Escolher fotos da galeria"
              disabled={isPickingPhotos || images.length >= MAX_IMAGES}
              onPress={() => handlePickPhotos("gallery")}
              style={styles.addPhotoButton}
            >
              <MaterialIcons color={colors.primary} name="photo-library" size={20} />
              <Text style={styles.addPhotoText}>Galeria</Text>
            </Pressable>
          </View>
        </View>

        {images.length > 0 ? (
          <View style={styles.photosGrid}>
            {images.map((image) => (
              <View key={image.uri} style={styles.photoCard}>
                <Image
                  source={{ uri: image.uri }}
                  style={styles.photo}
                  contentFit="cover"
                />
                <Pressable
                  onPress={() => handleRemoveImage(image.uri)}
                  style={styles.removePhotoButton}
                >
                  <MaterialIcons color="#fff" name="close" size={16} />
                </Pressable>
              </View>
            ))}
          </View>
        ) : (
          <View style={styles.emptyPhotoBox}>
            <MaterialIcons
              color={colors.primary}
              name="photo-camera"
              size={28}
            />
            <Text style={styles.emptyPhotoTitle}>Nenhuma foto adicionada</Text>
            <Text style={styles.emptyPhotoDescription}>
              Você pode continuar sem foto ou usar Câmera e Galeria acima.
            </Text>
          </View>
        )}
      </View>

      {error ? <Text style={styles.error}>{error}</Text> : null}

      <Button
        isLoading={
          createMutation.isPending || isSavingOffline
        }
        onPress={handleSubmit}
        title={
          isOnline
            ? "Enviar solicitação"
            : "Salvar para enviar depois"
        }
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: {
    gap: spacing.sm,
  },
  title: {
    color: colors.text,
    fontSize: 24,
    fontWeight: "900",
  },
  subtitle: {
    color: colors.textMuted,
    fontSize: 15,
    lineHeight: 22,
  },
  locationCard: {
    alignItems: "center",
    backgroundColor: colors.primaryLight,
    borderColor: colors.primary,
    borderRadius: radii.lg,
    borderWidth: 1,
    flexDirection: "row",
    gap: spacing.md,
    padding: spacing.md,
  },
  locationIcon: {
    alignItems: "center",
    backgroundColor: colors.surface,
    borderRadius: 999,
    height: 44,
    justifyContent: "center",
    width: 44,
  },
  locationContent: {
    flex: 1,
    gap: 2,
  },
  locationTitle: {
    color: colors.primaryDark,
    fontSize: 15,
    fontWeight: "900",
  },
  locationDescription: {
    color: colors.primaryDark,
    fontSize: 13,
    lineHeight: 18,
  },
  section: {
    gap: spacing.sm,
  },
  sectionTitle: {
    color: colors.text,
    fontSize: 17,
    fontWeight: "900",
  },
  sectionDescription: {
    color: colors.textMuted,
    fontSize: 13,
    lineHeight: 18,
  },
  textarea: {
    minHeight: 120,
    paddingTop: spacing.md,
  },
  categorySection: {
    gap: spacing.sm,
  },
  categoryHelp: {
    color: colors.textMuted,
    fontSize: 13,
    lineHeight: 19,
  },
  categoryFeedback: {
    alignItems: "center",
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: radii.md,
    borderWidth: 1,
    flexDirection: "row",
    gap: spacing.sm,
    padding: spacing.md,
  },
  categoryFeedbackContent: {
    flex: 1,
    gap: spacing.xs,
  },
  categoryFeedbackText: {
    color: colors.textMuted,
    flex: 1,
    fontSize: 13,
    lineHeight: 18,
  },
  retryText: {
    color: colors.primary,
    fontSize: 13,
    fontWeight: "900",
  },
  municipalityText: {
    color: colors.primaryDark,
    fontSize: 13,
    fontWeight: "800",
  },
  label: {
    color: colors.text,
    fontSize: 14,
    fontWeight: "700",
  },
  categoryGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm,
  },
  categoryButton: {
    borderRadius: radii.md,
    borderColor: colors.border,
    borderWidth: 1,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  categoryButtonSelected: {
    borderColor: colors.primary,
    backgroundColor: colors.primaryLight,
  },
  categoryText: {
    color: colors.textMuted,
    fontSize: 14,
    fontWeight: "700",
  },
  categoryTextSelected: {
    color: colors.primaryDark,
  },
  serviceSection: {
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  serviceList: {
    gap: spacing.sm,
  },
  serviceButton: {
    alignItems: "center",
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: radii.md,
    borderWidth: 1,
    flexDirection: "row",
    gap: spacing.sm,
    padding: spacing.md,
  },
  serviceButtonSelected: {
    backgroundColor: colors.primaryLight,
    borderColor: colors.primary,
  },
  serviceContent: {
    flex: 1,
    gap: 3,
  },
  serviceText: {
    color: colors.text,
    fontSize: 14,
    fontWeight: "900",
  },
  serviceDescription: {
    color: colors.textMuted,
    fontSize: 12,
    lineHeight: 17,
  },
  photoHeader: {
    alignItems: "flex-start",
    gap: spacing.md,
    justifyContent: "space-between",
  },
  photoHeading: {
    alignSelf: "stretch",
  },
  photoActions: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm,
  },
  photoHint: {
    color: colors.textMuted,
    fontSize: 13,
    marginTop: 2,
  },
  addPhotoButton: {
    alignItems: "center",
    borderColor: colors.primary,
    borderRadius: radii.md,
    borderWidth: 1,
    flexDirection: "row",
    gap: spacing.xs,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
  },
  addPhotoText: {
    color: colors.primary,
    fontSize: 13,
    fontWeight: "900",
  },
  photosGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm,
  },
  photoCard: {
    borderRadius: radii.md,
    height: 92,
    overflow: "hidden",
    position: "relative",
    width: 92,
  },
  photo: {
    height: "100%",
    width: "100%",
  },
  removePhotoButton: {
    alignItems: "center",
    backgroundColor: "rgba(0,0,0,0.55)",
    borderRadius: 999,
    height: 24,
    justifyContent: "center",
    position: "absolute",
    right: 6,
    top: 6,
    width: 24,
  },
  emptyPhotoBox: {
    alignItems: "center",
    borderColor: colors.border,
    borderRadius: radii.lg,
    borderStyle: "dashed",
    borderWidth: 1,
    gap: spacing.xs,
    padding: spacing.lg,
  },
  emptyPhotoTitle: {
    color: colors.text,
    fontSize: 15,
    fontWeight: "900",
  },
  emptyPhotoDescription: {
    color: colors.textMuted,
    fontSize: 13,
    textAlign: "center",
  },
  error: {
    color: colors.danger,
    fontSize: 14,
    lineHeight: 20,
  },
});
