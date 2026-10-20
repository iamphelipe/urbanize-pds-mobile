import { StyleSheet, Text, View } from 'react-native';

import { getSupportStatusLabel } from '@/src/lib/support';
import { colors, radii, spacing } from '@/src/theme/theme';
import type { SupportTicketStatus } from '@/src/types/support';

export function SupportStatusBadge({ status }: { status: SupportTicketStatus }) {
  const tone = getStatusTone(status);

  return (
    <View style={[styles.badge, styles[`${tone}Badge`]]}>
      <Text style={[styles.text, styles[`${tone}Text`]]}>
        {getSupportStatusLabel(status)}
      </Text>
    </View>
  );
}

function getStatusTone(status: SupportTicketStatus) {
  if (status === 'WAITING_CITIZEN') {
    return 'warning' as const;
  }

  if (status === 'RESOLVED' || status === 'CLOSED') {
    return 'success' as const;
  }

  if (status === 'CANCELED') {
    return 'danger' as const;
  }

  return 'info' as const;
}

const styles = StyleSheet.create({
  badge: {
    alignSelf: 'flex-start',
    borderRadius: radii.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: 6,
  },
  text: {
    fontSize: 11,
    fontWeight: '900',
  },
  infoBadge: {
    backgroundColor: colors.infoLight,
  },
  infoText: {
    color: colors.info,
  },
  warningBadge: {
    backgroundColor: colors.warningLight,
  },
  warningText: {
    color: colors.warning,
  },
  successBadge: {
    backgroundColor: colors.successLight,
  },
  successText: {
    color: colors.success,
  },
  dangerBadge: {
    backgroundColor: colors.dangerLight,
  },
  dangerText: {
    color: colors.danger,
  },
});
