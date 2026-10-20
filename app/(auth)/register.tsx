import { Href, Link, useRouter } from "expo-router";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { Button } from "@/src/components/Button";
import { Input } from "@/src/components/Input";
import { Screen } from "@/src/components/Screen";
import { useAuthStore } from "@/src/store/authStore";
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

export default function RegisterScreen() {
  const router = useRouter();
  const signUp = useAuthStore((state) => state.signUp);
  const isLoading = useAuthStore((state) => state.isLoading);

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [cpf, setCpf] = useState("");
  const [birthDate, setBirthDate] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit() {
    setError(null);

    try {
      const cleanName = name.trim();
      const cleanEmail = email.trim().toLowerCase();
      const cpfDigits = optionalCpfToApi(cpf);
      const phoneDigits = onlyDigits(phone);

      if (cleanName.length < 3) {
        throw new Error("Informe seu nome completo.");
      }

      if (!cleanEmail) {
        throw new Error("Informe seu e-mail.");
      }

      const formattedBirthDate = birthDateToApi(birthDate);

      if (!isAtLeast18YearsOld(formattedBirthDate)) {
        throw new Error(
          "É necessário ter pelo menos 18 anos para criar uma conta.",
        );
      }

      if (Array.from(password).length < 15) {
        throw new Error("A senha deve ter no mínimo 15 caracteres.");
      }

      if (!confirmPassword) {
        throw new Error("Confirme sua nova senha.");
      }

      if (password !== confirmPassword) {
        throw new Error("As senhas informadas não coincidem.");
      }

      const registration = await signUp({
        name: cleanName,
        email: cleanEmail,
        cpf: cpfDigits,
        phone: phoneDigits || undefined,
        birthDate: formattedBirthDate,
        password,
      });

      router.push({
        pathname: "/verify-email",
        params: {
          email: registration.email,
          expiresInSeconds: String(registration.expiresInSeconds),
          resendAvailableInSeconds: String(
            registration.resendAvailableInSeconds,
          ),
        },
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Não foi possível criar sua conta.",
      );
    }
  }

  return (
    <Screen>
      <View style={styles.header}>
        <Text style={styles.brand}>Urbanize</Text>
        <Text style={styles.title}>Crie sua conta cidadão</Text>
        <Text style={styles.subtitle}>
          Use seus dados para acompanhar suas solicitações com segurança.
        </Text>
      </View>

      <View style={styles.form}>
        <Input
          label="Nome"
          onChangeText={setName}
          placeholder="Seu nome completo"
          value={name}
        />

        <Input
          autoCapitalize="none"
          autoComplete="email"
          keyboardType="email-address"
          label="E-mail"
          onChangeText={setEmail}
          placeholder="voce@email.com"
          value={email}
        />

        <Input
          keyboardType="number-pad"
          label="CPF (opcional)"
          onChangeText={(value) => setCpf(formatCpf(value))}
          placeholder="000.000.000-00"
          value={cpf}
        />

        <Input
          keyboardType="number-pad"
          label="Data de nascimento"
          onChangeText={(value) => setBirthDate(formatBirthDate(value))}
          placeholder="DD/MM/AAAA"
          value={birthDate}
        />

        <Input
          keyboardType="phone-pad"
          label="Telefone"
          onChangeText={(value) => setPhone(formatPhone(value))}
          placeholder="Opcional"
          value={phone}
        />

        <Input
          autoCapitalize="none"
          autoComplete="new-password"
          autoCorrect={false}
          label="Senha"
          onChangeText={setPassword}
          placeholder="Mínimo de 15 caracteres"
          secureTextEntry
          showPasswordToggle
          value={password}
        />

        <Input
          autoCapitalize="none"
          autoComplete="new-password"
          autoCorrect={false}
          label="Confirmar nova senha"
          onChangeText={setConfirmPassword}
          placeholder="Digite a senha novamente"
          secureTextEntry
          showPasswordToggle
          value={confirmPassword}
        />

        {error ? <Text style={styles.error}>{error}</Text> : null}

        <Button
          isLoading={isLoading}
          onPress={handleSubmit}
          title="Criar conta"
        />

        <Text style={styles.legalNotice}>
          Ao criar sua conta, você declara ter pelo menos 18 anos, aceita os{" "}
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

      <Text style={styles.footer}>
        Já tem conta?{" "}
        <Link href={"/login" as Href} style={styles.link}>
          Entrar
        </Link>
      </Text>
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
  form: {
    gap: spacing.md,
    marginTop: spacing.lg,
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
  footer: {
    color: colors.textMuted,
    fontSize: 15,
    marginTop: "auto",
    textAlign: "center",
  },
  link: {
    color: colors.primary,
    fontWeight: "800",
  },
});
