import { Href, router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { Screen } from '@/src/components/Screen';
import { SettingsList } from '@/src/components/SettingsList';
import { colors, spacing } from '@/src/theme/theme';

export default function SettingsScreen() {
  function handleChangeAddress() {
    router.push('/address-setup/map?mode=edit' as Href);
  }

  function handleOpenTerms() {
    router.push('/terms-of-use' as Href);
  }

  function handleOpenPrivacyPolicy() {
    router.push('/privacy-policy' as Href);
  }

  function handleOpenAccountDeletion() {
    router.push('/account-deletion' as Href);
  }

  return (
    <Screen>
      <View style={styles.container}>
        <View style={styles.header}>
          <Text style={styles.description}>
            Gerencie seu endereço, documentos legais e opções da conta.
          </Text>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Endereço</Text>

          <SettingsList
            items={[
              {
                description: 'Atualize sua localização principal',
                icon: 'edit-location-alt',
                onPress: handleChangeAddress,
                title: 'Editar endereço',
              },
            ]}
          />
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Privacidade e termos</Text>

          <SettingsList
            items={[
              {
                description: 'Condições de uso do Urbanize',
                icon: 'gavel',
                onPress: handleOpenTerms,
                title: 'Termos de Uso',
              },
              {
                description: 'Como seus dados são utilizados',
                icon: 'privacy-tip',
                onPress: handleOpenPrivacyPolicy,
                title: 'Política de Privacidade',
              },
            ]}
          />
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Conta</Text>

          <SettingsList
            items={[
              {
                description:
                  'Você terá sete dias para reativar a conta pelo e-mail cadastrado.',
                icon: 'delete-forever',
                onPress: handleOpenAccountDeletion,
                title: 'Excluir conta',
                tone: 'danger',
              },
            ]}
          />
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.lg,
    paddingBottom: spacing.xl,
  },
  header: {
    gap: spacing.xs,
    marginTop: spacing.sm,
  },
  description: {
    color: colors.textMuted,
    fontSize: 14,
    lineHeight: 20,
  },
  section: {
    gap: spacing.sm,
  },
  sectionTitle: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '900',
  },
});
