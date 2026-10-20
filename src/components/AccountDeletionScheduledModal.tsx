import { MaterialIcons } from '@expo/vector-icons';
import {
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { colors, radii, spacing } from '@/src/theme/theme';

type AccountDeletionScheduledModalProps = {
  onClose: () => void;
  recoveryPeriodDays: number;
  scheduledFor: string | null;
  visible: boolean;
};

function formatScheduledDate(value: string | null) {
  if (!value) {
    return null;
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return null;
  }

  return new Intl.DateTimeFormat('pt-BR', {
    dateStyle: 'long',
    timeStyle: 'short',
  }).format(date);
}

export function AccountDeletionScheduledModal({
  onClose,
  recoveryPeriodDays,
  scheduledFor,
  visible,
}: AccountDeletionScheduledModalProps) {
  const scheduledDate = formatScheduledDate(scheduledFor);

  return (
    <Modal
      animationType="fade"
      navigationBarTranslucent
      onRequestClose={() => undefined}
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
            <MaterialIcons
              color={colors.success}
              name="check-circle"
              size={34}
            />
          </View>

          <View style={styles.content}>
            <Text style={styles.eyebrow}>CONTA PROTEGIDA</Text>
            <Text style={styles.title}>Exclusão agendada</Text>
            <Text style={styles.description}>
              Sua conta foi bloqueada e a exclusão definitiva dos dados
              pessoais foi agendada.
            </Text>
          </View>

          <View style={styles.scheduleBox}>
            <View style={styles.scheduleIcon}>
              <MaterialIcons
                color={colors.primary}
                name="event"
                size={22}
              />
            </View>

            <View style={styles.scheduleContent}>
              <Text style={styles.scheduleLabel}>
                Exclusão definitiva prevista para
              </Text>
              <Text style={styles.scheduleDate}>
                {scheduledDate ??
                  `daqui a ${recoveryPeriodDays} dias`}
              </Text>
            </View>
          </View>

          <View style={styles.recoveryBox}>
            <MaterialIcons
              color={colors.info}
              name="mark-email-read"
              size={23}
            />

            <Text style={styles.recoveryText}>
              Durante {recoveryPeriodDays} dias, você poderá recuperar a
              conta usando o botão enviado ao seu e-mail cadastrado.
            </Text>
          </View>

          <Pressable
            accessibilityLabel="Entendi o agendamento da exclusão"
            accessibilityRole="button"
            android_ripple={{ color: colors.primaryDark }}
            onPress={onClose}
            style={({ pressed }) => [
              styles.button,
              pressed && styles.buttonPressed,
            ]}
          >
            <Text style={styles.buttonText}>Entendi</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    alignItems: 'center',
    backgroundColor: 'rgba(16, 32, 22, 0.62)',
    flex: 1,
    justifyContent: 'center',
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
    shadowOpacity: 0.22,
    shadowRadius: 28,
    width: '100%',
  },
  icon: {
    alignItems: 'center',
    alignSelf: 'center',
    backgroundColor: colors.successLight,
    borderRadius: 28,
    height: 72,
    justifyContent: 'center',
    width: 72,
  },
  content: {
    alignItems: 'center',
    gap: spacing.sm,
  },
  eyebrow: {
    color: colors.success,
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 1,
  },
  title: {
    color: colors.text,
    fontSize: 24,
    fontWeight: '900',
    lineHeight: 30,
    textAlign: 'center',
  },
  description: {
    color: colors.textMuted,
    fontSize: 15,
    lineHeight: 22,
    textAlign: 'center',
  },
  scheduleBox: {
    alignItems: 'center',
    backgroundColor: colors.surfaceMuted,
    borderColor: colors.border,
    borderRadius: radii.lg,
    borderWidth: 1,
    flexDirection: 'row',
    gap: spacing.md,
    padding: spacing.md,
  },
  scheduleIcon: {
    alignItems: 'center',
    backgroundColor: colors.primaryLight,
    borderRadius: 15,
    height: 44,
    justifyContent: 'center',
    width: 44,
  },
  scheduleContent: {
    flex: 1,
    gap: spacing.xs,
  },
  scheduleLabel: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
  },
  scheduleDate: {
    color: colors.primaryDark,
    fontSize: 15,
    fontWeight: '900',
    lineHeight: 21,
  },
  recoveryBox: {
    alignItems: 'flex-start',
    backgroundColor: colors.infoLight,
    borderRadius: radii.lg,
    flexDirection: 'row',
    gap: spacing.sm,
    padding: spacing.md,
  },
  recoveryText: {
    color: colors.info,
    flex: 1,
    fontSize: 14,
    lineHeight: 20,
  },
  button: {
    alignItems: 'center',
    backgroundColor: colors.primary,
    borderRadius: radii.md,
    justifyContent: 'center',
    minHeight: 52,
    overflow: 'hidden',
    paddingHorizontal: spacing.md,
  },
  buttonPressed: {
    opacity: 0.88,
    transform: [{ scale: 0.99 }],
  },
  buttonText: {
    color: colors.surface,
    fontSize: 16,
    fontWeight: '900',
  },
});
