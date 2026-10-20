import { useQuery } from "@tanstack/react-query";
import { Href, router, useLocalSearchParams } from "expo-router";
import { useMemo, useRef, useState } from "react";
import { ScrollView, StyleSheet, Switch, Text, View } from "react-native";

import { Button } from "@/src/components/Button";
import { Input } from "@/src/components/Input";
import { Screen } from "@/src/components/Screen";
import { citizenAddressService } from "@/src/services/citizenAddressService";
import { cepService } from "@/src/services/cepService";
import { municipalityRegionService } from "@/src/services/municipalityRegionService";
import { municipalityService } from "@/src/services/municipalityService";
import { colors, radii, spacing } from "@/src/theme/theme";

const UNAVAILABLE_MESSAGE =
  "Infelizmente sua cidade ainda não conta com os serviços Urbanize.";

function getParamValue(value: string | string[] | undefined) {
  if (Array.isArray(value)) {
    return value[0] ?? "";
  }

  return value ?? "";
}

function getNumberParam(value: string | string[] | undefined) {
  const normalizedValue = getParamValue(value).trim();

  if (!normalizedValue) {
    return undefined;
  }

  const parsed = Number(normalizedValue);

  return Number.isFinite(parsed) ? parsed : undefined;
}

function getBooleanParam(value: string | string[] | undefined) {
  return getParamValue(value).trim().toLowerCase() === "true";
}

function normalizeText(value?: string | null) {
  return value
    ?.normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function onlyNumbers(value: string) {
  return value.replace(/\D/g, "");
}

function formatZipCode(value: string) {
  const numbers = onlyNumbers(value).slice(0, 8);

  if (numbers.length <= 5) {
    return numbers;
  }

  return `${numbers.slice(0, 5)}-${numbers.slice(5)}`;
}

export default function AddressFormScreen() {
  const params = useLocalSearchParams();

  const mode = getParamValue(params.mode);
  const isEditingAddress = mode === "edit";

  const latitude = useMemo(
    () => getNumberParam(params.latitude),
    [params.latitude],
  );
  const longitude = useMemo(
    () => getNumberParam(params.longitude),
    [params.longitude],
  );

  const [label, setLabel] = useState(getParamValue(params.label));
  const [street, setStreet] = useState(getParamValue(params.street));
  const [district, setDistrict] = useState(getParamValue(params.district));
  const [city, setCity] = useState(getParamValue(params.city));
  const [state, setState] = useState(getParamValue(params.state));
  const [zipCode, setZipCode] = useState(getParamValue(params.zipCode));
  const [number, setNumber] = useState(getParamValue(params.number));
  const [noNumber, setNoNumber] = useState(getBooleanParam(params.noNumber));
  const [complement, setComplement] = useState(
    getParamValue(params.complement),
  );
  const [noComplement, setNoComplement] = useState(
    getBooleanParam(params.noComplement),
  );
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSearchingCep, setIsSearchingCep] = useState(false);
  const cepRequestRef = useRef(0);
  const [error, setError] = useState("");
  const [unavailableMessage, setUnavailableMessage] = useState("");

  const normalizedDistrictForRegion = district.trim();
  const normalizedCityForRegion = city.trim();
  const normalizedStateForRegion = state.trim().toUpperCase();

  const canResolveDistrictLabel =
    normalizedDistrictForRegion.length >= 2 &&
    normalizedCityForRegion.length >= 2 &&
    normalizedStateForRegion.length === 2;

  const municipalityRegionQuery = useQuery({
    enabled: canResolveDistrictLabel,
    queryKey: [
      "address-municipality-region-availability",
      normalizedCityForRegion,
      normalizedStateForRegion,
      normalizedDistrictForRegion,
    ],
    queryFn: () =>
      municipalityRegionService.checkAvailability(
        normalizedCityForRegion,
        normalizedStateForRegion,
        normalizedDistrictForRegion,
      ),
    staleTime: 5 * 60 * 1000,
  });

  const matchedMunicipalityRegion =
    municipalityRegionQuery.data?.available === true
      ? municipalityRegionQuery.data.matchedRegion
      : null;

  const isMunicipalDistrictAddress =
    canResolveDistrictLabel &&
    matchedMunicipalityRegion !== null &&
    normalizeText(normalizedDistrictForRegion) ===
      normalizeText(matchedMunicipalityRegion.name);

  const districtFieldLabel = isMunicipalDistrictAddress
    ? "Distrito"
    : "Bairro";

  const districtFieldPlaceholder =
    isMunicipalDistrictAddress && matchedMunicipalityRegion
      ? `Ex: ${matchedMunicipalityRegion.name}`
      : "Ex: Centro";

  function handleStateChange(value: string) {
    setState(value.toUpperCase().slice(0, 2));
  }

  async function handleZipCodeChange(value: string) {
    setZipCode(formatZipCode(value));

    const normalizedCep = onlyNumbers(value);

    if (normalizedCep.length !== 8) {
      cepRequestRef.current += 1;
      setIsSearchingCep(false);
      return;
    }

    const requestId = cepRequestRef.current + 1;
    cepRequestRef.current = requestId;

    try {
      setError("");
      setIsSearchingCep(true);

      const address = await cepService.findAddressByCep(normalizedCep);

      if (cepRequestRef.current !== requestId) {
        return;
      }

      if (address.street) {
        setStreet(address.street);
      }

      if (address.district) {
        setDistrict(address.district);
      }

      if (address.city) {
        setCity(address.city);
      }

      if (address.state) {
        setState(address.state);
      }

      if (address.complement) {
        setComplement(address.complement);
        setNoComplement(false);
      }
    } catch (err) {
      if (cepRequestRef.current !== requestId) {
        return;
      }

      setError(
        err instanceof Error
          ? err.message
          : "Não foi possível buscar o endereço pelo CEP.",
      );
    } finally {
      if (cepRequestRef.current === requestId) {
        setIsSearchingCep(false);
      }
    }
  }

  function validateForm() {
    if (!street.trim()) {
      return "Informe a rua do endereço.";
    }

    if (!district.trim()) {
      return `Informe o ${districtFieldLabel.toLowerCase()} do endereço.`;
    }

    if (!city.trim()) {
      return "Informe a cidade do endereço.";
    }

    if (state.trim().length !== 2) {
      return "Informe a UF com 2 letras.";
    }

    if (!noNumber && !number.trim()) {
      return "Informe o número ou marque a opção sem número.";
    }

    return "";
  }

  async function handleSubmit() {
    const validationError = validateForm();

    if (validationError) {
      setError(validationError);
      return;
    }

    try {
      setError("");
      setUnavailableMessage("");
      setIsSubmitting(true);

      const normalizedCity = city.trim();
      const normalizedState = state.trim().toUpperCase();

      const availability = await municipalityService.checkAvailability({
        city: normalizedCity,
        state: normalizedState,
      });

      if (!availability.available) {
        setUnavailableMessage(availability.message ?? UNAVAILABLE_MESSAGE);
        return;
      }

      const payload = {
        label: label.trim() || undefined,
        street: street.trim(),
        number: noNumber ? undefined : number.trim(),
        noNumber,
        complement: noComplement ? undefined : complement.trim() || undefined,
        noComplement,
        district: district.trim(),
        city: normalizedCity,
        state: normalizedState,
        zipCode: zipCode.trim() || undefined,
        latitude,
        longitude,
      };

      if (isEditingAddress) {
        await citizenAddressService.updateMyAddress(payload);
      } else {
        await citizenAddressService.createMyAddress(payload);
      }

      router.replace("/home" as Href);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Não foi possível salvar seu endereço.",
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Screen>
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.header}>
          <Text style={styles.eyebrow}>Endereço do cidadão</Text>
          <Text style={styles.title}>Preencher endereço</Text>
          <Text style={styles.description}>
            {isEditingAddress
              ? "Complete os dados do novo endereço para atualizar seu endereço principal."
              : "Complete os dados do seu endereço. Ele ficará salvo para os próximos acessos."}
          </Text>
        </View>

        <View style={styles.form}>
          <Input
            label="Como quer chamar este endereço?"
            onChangeText={setLabel}
            placeholder="Ex: Casa, Trabalho"
            value={label}
          />

          <Input
            label="Rua"
            onChangeText={setStreet}
            placeholder="Ex: Rua Jequiá"
            value={street}
          />

          <View style={styles.row}>
            <View style={styles.rowItem}>
              <Input
                label={districtFieldLabel}
                onChangeText={setDistrict}
                placeholder={districtFieldPlaceholder}
                value={district}
              />
            </View>

            <View style={styles.rowItem}>
              <Input
                label="Cidade"
                onChangeText={setCity}
                placeholder="Ex: Goiânia"
                value={city}
              />
            </View>
          </View>

          <View style={styles.row}>
            <View style={styles.rowItem}>
              <Input
                autoCapitalize="characters"
                label="UF"
                maxLength={2}
                onChangeText={handleStateChange}
                placeholder="Ex: GO"
                value={state}
              />
            </View>

            <View style={styles.rowItem}>
              <Input
                keyboardType="number-pad"
                label={isSearchingCep ? "CEP (buscando...)" : "CEP"}
                maxLength={9}
                onChangeText={handleZipCodeChange}
                placeholder="Ex: 74900-000"
                value={zipCode}
              />
            </View>
          </View>

          <View style={styles.fieldWithSwitch}>
            <View style={styles.flexInput}>
              <Input
                editable={!noNumber}
                keyboardType="number-pad"
                label="Número*"
                onChangeText={setNumber}
                placeholder="Ex: 123"
                value={number}
              />
            </View>

            <View style={styles.switchBox}>
              <Text style={styles.switchLabel}>Sem número</Text>
              <Switch
                onValueChange={(value) => {
                  setNoNumber(value);

                  if (value) {
                    setNumber("");
                  }
                }}
                thumbColor={colors.surface}
                trackColor={{
                  false: colors.border,
                  true: colors.primary,
                }}
                value={noNumber}
              />
            </View>
          </View>

          <View style={styles.fieldWithSwitch}>
            <View style={styles.flexInput}>
              <Input
                editable={!noComplement}
                label="Complemento"
                onChangeText={setComplement}
                placeholder="Ex: Casa, lote, quadra"
                value={complement}
              />
            </View>

            <View style={styles.switchBox}>
              <Text style={styles.switchLabel}>Não tem complemento</Text>
              <Switch
                onValueChange={(value) => {
                  setNoComplement(value);

                  if (value) {
                    setComplement("");
                  }
                }}
                thumbColor={colors.surface}
                trackColor={{
                  false: colors.border,
                  true: colors.primary,
                }}
                value={noComplement}
              />
            </View>
          </View>

          {error ? <Text style={styles.error}>{error}</Text> : null}

          {unavailableMessage ? (
            <View style={styles.unavailableCard}>
              <Text style={styles.unavailableText}>{unavailableMessage}</Text>
            </View>
          ) : null}

          <Button
            isLoading={isSubmitting}
            onPress={handleSubmit}
            title={isEditingAddress ? "Atualizar endereço" : "Salvar endereço"}
          />
        </View>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: {
    flexGrow: 1,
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
  form: {
    gap: spacing.md,
    marginTop: spacing.lg,
  },
  row: {
    flexDirection: "row",
    gap: spacing.sm,
  },
  rowItem: {
    flex: 1,
  },
  fieldWithSwitch: {
    alignItems: "flex-end",
    flexDirection: "row",
    gap: spacing.sm,
  },
  flexInput: {
    flex: 1,
  },
  switchBox: {
    alignItems: "center",
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: radii.md,
    borderWidth: 1,
    gap: spacing.xs,
    justifyContent: "center",
    minHeight: 74,
    paddingHorizontal: spacing.sm,
    width: 104,
  },
  switchLabel: {
    color: colors.text,
    fontSize: 12,
    fontWeight: "900",
    textAlign: "center",
  },
  error: {
    color: colors.danger,
    fontSize: 14,
    fontWeight: "700",
    lineHeight: 20,
  },
  unavailableCard: {
    backgroundColor: colors.surface,
    borderColor: colors.danger,
    borderRadius: radii.md,
    borderWidth: 1,
    padding: spacing.md,
  },
  unavailableText: {
    color: colors.danger,
    fontSize: 14,
    fontWeight: "700",
    lineHeight: 20,
  },
});
