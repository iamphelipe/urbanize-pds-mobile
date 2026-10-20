import { MaterialIcons } from '@expo/vector-icons';
import { useState } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  View,
} from 'react-native';

import { colors, radii, spacing } from '@/src/theme/theme';

type InputProps = TextInputProps & {
  label: string;
  error?: string;
  showPasswordToggle?: boolean;
};

export function Input({
  label,
  error,
  accessibilityState,
  editable,
  secureTextEntry,
  showPasswordToggle = false,
  style,
  ...props
}: InputProps) {
  const [isPasswordVisible, setIsPasswordVisible] = useState(false);
  const passwordToggleLabel = isPasswordVisible
    ? 'Ocultar senha'
    : 'Mostrar senha';
  const isReadOnly = editable === false;

  return (
    <View style={styles.wrapper}>
      <Text style={styles.label}>{label}</Text>

      <View style={styles.inputContainer}>
        <TextInput
          accessibilityState={
            isReadOnly
              ? { ...accessibilityState, disabled: true }
              : accessibilityState
          }
          editable={editable}
          placeholderTextColor={colors.textMuted}
          secureTextEntry={
            showPasswordToggle ? !isPasswordVisible : secureTextEntry
          }
          style={[
            styles.input,
            isReadOnly && styles.inputReadOnly,
            error && styles.inputError,
            showPasswordToggle && styles.inputWithPasswordToggle,
            style,
          ]}
          {...props}
        />

        {showPasswordToggle ? (
          <Pressable
            accessibilityHint="Alterna a visibilidade do conteúdo digitado"
            accessibilityLabel={passwordToggleLabel}
            accessibilityRole="button"
            android_ripple={{
              borderless: true,
              color: colors.primaryLight,
            }}
            hitSlop={8}
            onPress={() => setIsPasswordVisible((current) => !current)}
            style={styles.passwordToggle}
          >
            <MaterialIcons
              color={colors.textMuted}
              name={isPasswordVisible ? 'visibility-off' : 'visibility'}
              size={23}
            />
          </Pressable>
        ) : null}
      </View>

      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    gap: spacing.sm,
  },
  inputContainer: {
    justifyContent: 'center',
    position: 'relative',
  },
  label: {
    color: colors.text,
    fontSize: 14,
    fontWeight: '700',
  },
  input: {
    minHeight: 52,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.md,
    backgroundColor: colors.surface,
    color: colors.text,
    fontSize: 16,
    paddingHorizontal: spacing.md,
  },
  inputReadOnly: {
    backgroundColor: colors.surfaceMuted,
    color: colors.text,
    opacity: 1,
  },
  inputWithPasswordToggle: {
    paddingRight: 56,
  },
  inputError: {
    borderColor: colors.danger,
  },
  passwordToggle: {
    alignItems: 'center',
    borderRadius: 20,
    height: 40,
    justifyContent: 'center',
    position: 'absolute',
    right: spacing.xs,
    top: 6,
    width: 40,
  },
  error: {
    color: colors.danger,
    fontSize: 13,
  },
});
