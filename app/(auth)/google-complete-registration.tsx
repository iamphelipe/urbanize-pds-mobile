import { Href, Link, useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { Button } from "@/src/components/Button";
import { Input } from "@/src/components/Input";
import { Loading } from "@/src/components/Loading";
import { Screen } from "@/src/components/Screen";
import { useSocialAuthStore } from "@/src/store/socialAuthStore";
import { colors, spacing } from "@/src/theme/theme";
import {
  birthDateToApi,
  formatBirthDate,
  formatCpf,
  formatPhone,
  isAtLeast18YearsOld,
  onlyDigits,
  optionalCpfToApi,
} from "@/src/utils/citizenRegistration";

export default function GoogleCompleteRegistrationScreen() {
  const router = useRouter();

  const flow = useSocialAuthStore((state) => state.flow);

  const isLoading = useSocialAuthStore((state) => state.isLoading);

  const completeSocialRegistration = useSocialAuthStore(
    (state) => state.completeSocialRegistration,
  );

  const cancelSocialAuthentication = useSocialAuthStore(
    (state) => state.cancelSocialAuthentication,
  );

  const registrationFlow =
    flow?.nextStep === "COMPLETE_REGISTRATION" ? flow : null;

  const isCompletingRef = useRef(false);

  const [name, setName] = useState(registrationFlow?.profile.name ?? "");

  const [cpf, setCpf] = useState("");
  const [birthDate, setBirthDate] = useState("");
  const [phone, setPhone] = useState("");

  const [error, setError] = useState<string | null>(null);

  const [currentTime, setCurrentTime] = useState<number | null>(null);

  useEffect(() => {
    const initialTimer = setTimeout(() => {
      setCurrentTime(Date.now());
    }, 0);

    const interval = setInterval(() => {
      setCurrentTime(Date.now());
    }, 30_000);

    return () => {
      clearTimeout(initialTimer);
      clearInterval(interval);
    };
  }, []);

  useEffect(() => {
    const flowIsValid =
      registrationFlow &&
      (currentTime === null || registrationFlow.expiresAt > currentTime);

    if (flowIsValid || isCompletingRef.current) {
      return;
    }

    void cancelSocialAuthentication().finally(() => {
      router.replace("/login");
    });
  }, [cancelSocialAuthentication, currentTime, registrationFlow, router]);

  async function handleSubmit() {
    setError(null);

    if (!registrationFlow) {
      setError("A sessão de cadastro social expirou. Inicie novamente.");

      return;
    }

    try {
      const cleanName = name.trim();
      const cpfDigits = optionalCpfToApi(cpf);
      const phoneDigits = onlyDigits(phone);

      if (cleanName.length < 3 || cleanName.length > 120) {
        throw new Error("Informe seu nome completo.");
      }

      const formattedBirthDate = birthDateToApi(birthDate);

      if (!isAtLeast18YearsOld(formattedBirthDate)) {
        throw new Error(
          "É necessário ter pelo menos 18 anos para criar uma conta.",
        );
      }

      isCompletingRef.current = true;

      await completeSocialRegistration({
        name: cleanName,
        cpf: cpfDigits,
        phone: phoneDigits || undefined,
        birthDate: formattedBirthDate,
      });

      router.replace("/address-setup/map");
    } catch (submissionError) {
      isCompletingRef.current = false;

      const activeFlow = useSocialAuthStore.getState().flow;

      if (!activeFlow || activeFlow.nextStep !== "COMPLETE_REGISTRATION") {
        await cancelSocialAuthentication();

        router.replace("/login");

        return;
      }

      setError(
        submissionError instanceof Error
          ? submissionError.message
          : "Não foi possível concluir o cadastro com Google.",
      );
    }
  }

  async function handleCancel() {
    if (isLoading) {
      return;
    }

    await cancelSocialAuthentication();

    router.replace("/login");
  }

  if (!registrationFlow) {
    return <Loading message="Preparando cadastro..." />;
  }

  const expiresInMinutes =
    currentTime === null
      ? null
      : Math.max(
          0,
          Math.ceil((registrationFlow.expiresAt - currentTime) / 60000),
        );

  return (
    <Screen>
      <View style={styles.header}>
        <Text style={styles.brand}>Urbanize</Text>

        <Text style={styles.title}>Complete seu cadastro</Text>

        <Text style={styles.subtitle}>
          Sua conta {registrationFlow.provider === "APPLE" ? "Apple" : "Google"} foi confirmada. Precisamos apenas dos dados
          necessários para criar sua conta cidadão.
        </Text>

        <Text selectable style={styles.email}>
          {registrationFlow.profile.email}
        </Text>
      </View>

      <View style={styles.form}>
        <Input
          autoComplete="name"
          editable={!isLoading}
          label="Nome"
          onChangeText={setName}
          placeholder="Seu nome completo"
          value={name}
        />

        <Input
          editable={!isLoading}
          keyboardType="number-pad"
          label="CPF (opcional)"
          onChangeText={(value) => setCpf(formatCpf(value))}
          placeholder="000.000.000-00"
          value={cpf}
        />

        <Input
          editable={!isLoading}
          keyboardType="number-pad"
          label="Data de nascimento"
          onChangeText={(value) => setBirthDate(formatBirthDate(value))}
          placeholder="DD/MM/AAAA"
          value={birthDate}
        />

        <Input
          editable={!isLoading}
          keyboardType="phone-pad"
          label="Telefone"
          onChangeText={(value) => setPhone(formatPhone(value))}
          placeholder="Opcional"
          value={phone}
        />

        {expiresInMinutes !== null ? (
          <Text style={styles.expiration}>
            Esta sessão expira em aproximadamente {expiresInMinutes} minuto(s).
          </Text>
        ) : null}

        {error ? <Text style={styles.error}>{error}</Text> : null}

        <Button
          isLoading={isLoading}
          onPress={() => void handleSubmit()}
          title="Concluir cadastro"
        />

        <Text style={styles.legalNotice}>
          Ao concluir, você declara ter pelo menos 18 anos, aceita os{" "}
          <Link href={"/terms-of-use" as Href} style={styles.link}>
            Termos de Uso
          </Link>{" "}
          e confirma que leu a{" "}
          <Link href={"/privacy-policy" as Href} style={styles.link}>
            Política de Privacidade
          </Link>
          .
        </Text>
      </View>

      <View style={styles.footer}>
        <Button
          disabled={isLoading}
          onPress={() => void handleCancel()}
          title="Cancelar e voltar"
          variant="ghost"
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: {
    gap: spacing.sm,
    marginTop: spacing.xl,
  },
  brand: {
    color: colors.primary,
    fontSize: 18,
    fontWeight: "900",
  },
  title: {
    color: colors.text,
    fontSize: 29,
    fontWeight: "900",
    lineHeight: 36,
  },
  subtitle: {
    color: colors.textMuted,
    fontSize: 16,
    lineHeight: 23,
  },
  email: {
    color: colors.primaryDark,
    fontSize: 16,
    fontWeight: "800",
  },
  form: {
    gap: spacing.md,
    marginTop: spacing.lg,
  },
  expiration: {
    color: colors.textMuted,
    fontSize: 14,
    lineHeight: 20,
  },
  error: {
    color: colors.danger,
    fontSize: 14,
    lineHeight: 20,
  },
  legalNotice: {
    color: colors.textMuted,
    fontSize: 13,
    lineHeight: 20,
    textAlign: "center",
  },
  link: {
    color: colors.primary,
    fontWeight: "800",
  },
  footer: {
    marginTop: "auto",
  },
});
