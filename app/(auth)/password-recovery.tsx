import { useRouter } from "expo-router";
import { useRef, useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { Button } from "@/src/components/Button";
import { Input } from "@/src/components/Input";
import { Screen } from "@/src/components/Screen";
import { authService } from "@/src/services/authService";
import { colors, radii, spacing } from "@/src/theme/theme";

type RecoveryStep = "request" | "verify" | "reset" | "success";

function getUtf8ByteLength(value: string) {
  let length = 0;

  for (const character of value) {
    const codePoint = character.codePointAt(0) ?? 0;

    if (codePoint <= 0x7f) {
      length += 1;
    } else if (codePoint <= 0x7ff) {
      length += 2;
    } else if (codePoint <= 0xffff) {
      length += 3;
    } else {
      length += 4;
    }
  }

  return length;
}

export default function PasswordRecoveryScreen() {
  const router = useRouter();

  const resetTokenRef = useRef("");
  const [step, setStep] = useState<RecoveryStep>("request");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function handleRequestCode() {
    const normalizedEmail = email.trim().toLowerCase();

    setError(null);
    setNotice(null);

    if (!normalizedEmail) {
      setError("Informe seu e-mail.");
      return;
    }

    setIsLoading(true);

    try {
      const result = await authService.requestPasswordRecovery({
        email: normalizedEmail,
      });

      setEmail(normalizedEmail);
      setNotice(result.message);
      setStep("verify");
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Não foi possível solicitar a recuperação de senha.",
      );
    } finally {
      setIsLoading(false);
    }
  }

  function handleCodeChange(value: string) {
    setCode(value.replace(/\D/g, "").slice(0, 6));
    setError(null);
  }

  async function handleVerifyCode() {
    setError(null);

    if (!email) {
      setError("E-mail de recuperação ausente. Solicite um novo código.");
      setStep("request");
      return;
    }

    if (!/^\d{6}$/.test(code)) {
      setError("Informe o código de recuperação com seis dígitos.");
      return;
    }

    setIsLoading(true);

    try {
      const result = await authService.verifyPasswordRecoveryCode({
        email,
        code,
      });

      resetTokenRef.current = result.resetToken;
      setNotice(null);
      setStep("reset");
    } catch (verificationError) {
      setError(
        verificationError instanceof Error
          ? verificationError.message
          : "Não foi possível validar o código.",
      );
    } finally {
      setIsLoading(false);
    }
  }

  async function handleResetPassword() {
    setError(null);
    setNotice(null);

    if (!resetTokenRef.current) {
      setError("A sessão de recuperação expirou. Solicite um novo código.");
      setStep("request");
      return;
    }

    if (Array.from(newPassword).length < 15) {
      setError("A nova senha deve ter pelo menos 15 caracteres.");
      return;
    }

    if (getUtf8ByteLength(newPassword) > 72) {
      setError("A nova senha deve ter no máximo 72 bytes.");
      return;
    }

    if (!/[A-Za-z]/.test(newPassword)) {
      setError("Inclua pelo menos uma letra na nova senha.");
      return;
    }

    if (!/[0-9]/.test(newPassword)) {
      setError("Inclua pelo menos um número na nova senha.");
      return;
    }

    if (!/[^A-Za-z0-9]/.test(newPassword)) {
      setError("Inclua pelo menos um caractere especial na nova senha.");
      return;
    }

    if (!confirmPassword) {
      setError("Confirme a nova senha.");
      return;
    }

    if (newPassword !== confirmPassword) {
      setError("As senhas não coincidem.");
      return;
    }

    setIsLoading(true);

    try {
      const result = await authService.resetPasswordWithRecovery({
        resetToken: resetTokenRef.current,
        newPassword,
        confirmPassword,
      });

      resetTokenRef.current = "";
      setNewPassword("");
      setConfirmPassword("");
      setNotice(result.message);
      setStep("success");
    } catch (resetError) {
      setError(
        resetError instanceof Error
          ? resetError.message
          : "Não foi possível redefinir a senha.",
      );
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <Screen>
      <View style={styles.header}>
        <Text style={styles.brand}>Urbanize</Text>

        <Text style={styles.title}>
          Recuperar senha
        </Text>

        <Text style={styles.subtitle}>
          {step === "request"
            ? "Informe seu e-mail para receber um código de recuperação."
            : step === "verify"
              ? "Digite o código de seis dígitos enviado para o e-mail informado."
              : step === "reset"
                ? "Código validado. Agora defina uma nova senha para sua conta."
                : "Sua senha foi redefinida. Faça login novamente com a nova senha."}
        </Text>
      </View>

      {step === "request" ? (
        <View style={styles.form}>
          <Input
            autoCapitalize="none"
            autoComplete="email"
            editable={!isLoading}
            keyboardType="email-address"
            label="E-mail"
            onChangeText={(value) => {
              setEmail(value);
              setError(null);
              setNotice(null);
            }}
            onSubmitEditing={() => void handleRequestCode()}
            placeholder="voce@email.com"
            returnKeyType="send"
            value={email}
          />

          {error ? (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>
                {error}
              </Text>
            </View>
          ) : null}

          <Button
            isLoading={isLoading}
            onPress={() => void handleRequestCode()}
            title="Enviar código"
          />
        </View>
      ) : null}

      {step === "verify" ? (
        <View style={styles.form}>
          {notice ? (
            <View style={styles.noticeBox}>
              <Text style={styles.noticeText}>
                {notice}
              </Text>
            </View>
          ) : null}

          <Input
            autoComplete="one-time-code"
            editable={!isLoading}
            importantForAutofill="yes"
            keyboardType="number-pad"
            label="Código de recuperação"
            maxLength={6}
            onChangeText={handleCodeChange}
            onSubmitEditing={() => void handleVerifyCode()}
            placeholder="000000"
            returnKeyType="done"
            style={styles.codeInput}
            textContentType="oneTimeCode"
            value={code}
          />

          <Text style={styles.helper}>
            Código solicitado para {email}.
          </Text>

          {error ? (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>
                {error}
              </Text>
            </View>
          ) : null}

          <Button
            disabled={code.length !== 6}
            isLoading={isLoading}
            onPress={() => void handleVerifyCode()}
            title="Validar código"
          />
        </View>
      ) : null}

      {step === "reset" ? (
        <View style={styles.form}>
          <Input
            autoCapitalize="none"
            autoComplete="new-password"
            autoCorrect={false}
            editable={!isLoading}
            label="Nova senha"
            onChangeText={(value) => {
              setNewPassword(value);
              setError(null);
            }}
            placeholder="Mínimo de 15 caracteres"
            secureTextEntry
            showPasswordToggle
            value={newPassword}
          />

          <Input
            autoCapitalize="none"
            autoComplete="new-password"
            autoCorrect={false}
            editable={!isLoading}
            label="Confirmar nova senha"
            onChangeText={(value) => {
              setConfirmPassword(value);
              setError(null);
            }}
            onSubmitEditing={() => void handleResetPassword()}
            placeholder="Digite a senha novamente"
            returnKeyType="done"
            secureTextEntry
            showPasswordToggle
            value={confirmPassword}
          />

          <Text style={styles.helper}>
            Use pelo menos 15 caracteres, com letra, número e caractere especial.
          </Text>

          {error ? (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>
                {error}
              </Text>
            </View>
          ) : null}

          <Button
            isLoading={isLoading}
            onPress={() => void handleResetPassword()}
            title="Redefinir senha"
          />
        </View>
      ) : null}

      {step === "success" ? (
        <View style={styles.noticeBox}>
          <Text style={styles.noticeText}>
            {notice ?? "Senha redefinida com sucesso. Faça login novamente."}
          </Text>
        </View>
      ) : null}

      <View style={styles.footer}>
        <Button
          disabled={isLoading}
          onPress={() => router.replace("/login")}
          title={step === "success" ? "Ir para o login" : "Voltar para o login"}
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
  form: {
    gap: spacing.md,
    marginTop: spacing.lg,
  },
  codeInput: {
    fontSize: 28,
    fontWeight: "800",
    letterSpacing: 10,
    textAlign: "center",
  },
  helper: {
    color: colors.textMuted,
    fontSize: 14,
    lineHeight: 20,
  },
  noticeBox: {
    backgroundColor: colors.successLight,
    borderRadius: radii.md,
    padding: spacing.md,
  },
  noticeText: {
    color: colors.success,
    fontSize: 14,
    lineHeight: 20,
  },
  errorBox: {
    backgroundColor: colors.dangerLight,
    borderRadius: radii.md,
    padding: spacing.md,
  },
  errorText: {
    color: colors.danger,
    fontSize: 14,
    lineHeight: 20,
  },
  footer: {
    marginTop: "auto",
  },
});
