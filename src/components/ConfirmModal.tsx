import { MaterialIcons } from "@expo/vector-icons";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { colors, radii, spacing } from "@/src/theme/theme";

type ConfirmModalProps = {
  cancelLabel?: string;
  confirmLabel?: string;
  description: string;
  isLoading?: boolean;
  onCancel: () => void;
  onConfirm: () => void | Promise<void>;
  title: string;
  visible: boolean;
};

export function ConfirmModal({
  cancelLabel = "Cancelar",
  confirmLabel = "Confirmar",
  description,
  isLoading = false,
  onCancel,
  onConfirm,
  title,
  visible,
}: ConfirmModalProps) {
  return (
    <Modal
      animationType="fade"
      navigationBarTranslucent
      onRequestClose={onCancel}
      statusBarTranslucent
      transparent
      visible={visible}
    >
      <View style={styles.backdrop}>
        <View
          accessibilityRole="alert"
          accessibilityViewIsModal
          style={styles.card}
        >
          <View style={styles.icon}>
            <MaterialIcons color={colors.danger} name="logout" size={26} />
          </View>

          <View style={styles.content}>
            <Text style={styles.eyebrow}>CONFIRMAÇÃO</Text>
            <Text style={styles.title}>{title}</Text>
            <Text style={styles.description}>{description}</Text>
          </View>

          <View style={styles.actions}>
            <Pressable
              accessibilityRole="button"
              disabled={isLoading}
              onPress={onCancel}
              style={({ pressed }) => [
                styles.button,
                styles.cancelButton,
                isLoading && styles.buttonDisabled,
                pressed && styles.buttonPressed,
              ]}
            >
              <Text style={styles.cancelText}>{cancelLabel}</Text>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              disabled={isLoading}
              onPress={onConfirm}
              style={({ pressed }) => [
                styles.button,
                styles.confirmButton,
                isLoading && styles.buttonDisabled,
                pressed && styles.buttonPressed,
              ]}
            >
              {isLoading ? (
                <ActivityIndicator color={colors.surface} size="small" />
              ) : (
                <Text style={styles.confirmText}>{confirmLabel}</Text>
              )}
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    alignItems: "center",
    backgroundColor: "rgba(16, 32, 22, 0.58)",
    flex: 1,
    justifyContent: "center",
    padding: spacing.lg,
  },
  card: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: 24,
    borderWidth: 1,
    elevation: 18,
    gap: spacing.lg,
    maxWidth: 420,
    padding: spacing.lg,
    shadowColor: colors.text,
    shadowOffset: { width: 0, height: 16 },
    shadowOpacity: 0.2,
    shadowRadius: 28,
    width: "100%",
  },
  icon: {
    alignItems: "center",
    alignSelf: "flex-start",
    backgroundColor: colors.dangerLight,
    borderRadius: 18,
    height: 52,
    justifyContent: "center",
    width: 52,
  },
  content: {
    gap: spacing.sm,
  },
  eyebrow: {
    color: colors.danger,
    fontSize: 12,
    fontWeight: "900",
    letterSpacing: 0.8,
  },
  title: {
    color: colors.text,
    fontSize: 22,
    fontWeight: "900",
  },
  description: {
    color: colors.textMuted,
    fontSize: 15,
    lineHeight: 22,
  },
  actions: {
    flexDirection: "row",
    gap: spacing.sm,
  },
  button: {
    alignItems: "center",
    borderRadius: radii.md,
    flex: 1,
    justifyContent: "center",
    minHeight: 48,
    paddingHorizontal: spacing.md,
  },
  cancelButton: {
    backgroundColor: colors.surfaceMuted,
    borderColor: colors.border,
    borderWidth: 1,
  },
  confirmButton: {
    backgroundColor: colors.danger,
  },
  buttonPressed: {
    opacity: 0.82,
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  cancelText: {
    color: colors.text,
    fontSize: 14,
    fontWeight: "800",
  },
  confirmText: {
    color: colors.surface,
    fontSize: 14,
    fontWeight: "800",
  },
});
