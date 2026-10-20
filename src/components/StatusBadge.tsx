import { StyleSheet, Text } from 'react-native';

import {
  colors,
  radii,
  spacing,
} from '@/src/theme/theme';
import type { ServiceRequestStatus } from '@/src/types';

type StatusConfig = {
  label: string;
  color: string;
  background: string;
};

const statusMap: Record<
  ServiceRequestStatus,
  StatusConfig
> = {
  RECEIVED: {
    label: 'Recebida',
    color: colors.info,
    background: colors.infoLight,
  },
  IN_ANALYSIS: {
    label: 'Em análise',
    color: colors.warning,
    background: colors.warningLight,
  },
  FORWARDED_TO_DEPARTMENT: {
    label: 'Encaminhada à Secretaria',
    color: colors.info,
    background: colors.infoLight,
  },
  TEAM_ASSIGNED: {
    label: 'Equipe atribuída',
    color: colors.primaryDark,
    background: colors.primaryLight,
  },
  ASSIGNED_TO_EXECUTOR: {
    label: 'Executor responsável definido',
    color: colors.primaryDark,
    background: colors.primaryLight,
  },
  IN_PROGRESS: {
    label: 'Em andamento',
    color: colors.primaryDark,
    background: colors.primaryLight,
  },
  WAITING_DEPARTMENT_VALIDATION: {
    label: 'Serviço aguardando validação',
    color: colors.warning,
    background: colors.warningLight,
  },
  COMPLETED: {
    label: 'Concluída',
    color: colors.success,
    background: colors.successLight,
  },
  RETURNED: {
    label: 'Em reavaliação',
    color: colors.warning,
    background: colors.warningLight,
  },
  CANCELED: {
    label: 'Cancelada',
    color: colors.danger,
    background: colors.dangerLight,
  },
};

const unknownStatus: StatusConfig = {
  label: 'Status atualizado',
  color: colors.textMuted,
  background: colors.surfaceMuted,
};

type StatusBadgeProps = {
  status: ServiceRequestStatus;
};

export function StatusBadge({
  status,
}: StatusBadgeProps) {
  const config =
    (
      statusMap as Record<string, StatusConfig>
    )[status] ?? unknownStatus;

  return (
    <Text
      style={[
        styles.badge,
        {
          backgroundColor: config.background,
          color: config.color,
        },
      ]}>
      {config.label}
    </Text>
  );
}

const styles = StyleSheet.create({
  badge: {
    alignSelf: 'flex-start',
    borderRadius: radii.sm,
    flexShrink: 1,
    fontSize: 12,
    fontWeight: '800',
    overflow: 'hidden',
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    textAlign: 'center',
  },
});
