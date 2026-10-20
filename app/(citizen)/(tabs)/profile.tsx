import { MaterialIcons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { Href, router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { ConfirmModal } from '@/src/components/ConfirmModal';
import { Screen } from '@/src/components/Screen';
import { SettingsList } from '@/src/components/SettingsList';
import { citizenAddressService } from '@/src/services/citizenAddressService';
import { supportService } from '@/src/services/supportService';
import { useAuthStore } from '@/src/store/authStore';
import { colors, radii, spacing } from '@/src/theme/theme';
import { CitizenAddress } from '@/src/types/citizen-address';

function getAddressSummary(
  address: CitizenAddress | null,
  isLoading: boolean,
) {
  if (isLoading) {
    return 'Atualizando endereço...';
  }

  if (!address) {
    return 'Complete ou atualize seu endereço principal';
  }

  const streetLine = [
    address.street,
    address.noNumber ? 's/n' : address.number,
  ]
    .filter(Boolean)
    .join(', ');

  const cityLine = [address.city, address.state]
    .filter(Boolean)
    .join('/');

  if (streetLine && cityLine) {
    return `${streetLine} - ${cityLine}`;
  }

  return streetLine || cityLine || 'Endereço principal cadastrado';
}

export default function ProfileScreen() {
  const user = useAuthStore((state) => state.user);
  const userId = user?.id ?? null;
  const authStatus = useAuthStore((state) => state.status);
  const signOut = useAuthStore((state) => state.signOut);
  const [address, setAddress] = useState<CitizenAddress | null>(null);
  const [isAddressLoading, setIsAddressLoading] = useState(false);
  const [isSignOutModalVisible, setIsSignOutModalVisible] = useState(false);
  const unreadQuery = useQuery({
    enabled: authStatus === 'authenticated' && Boolean(userId),
    queryKey: ['support-ticket-unread', userId],
    queryFn: () => supportService.list(1, 50),
  });
  const unreadCount =
    unreadQuery.data?.data.reduce(
      (total, ticket) => total + (ticket.unreadCount ?? 0),
      0,
    ) ?? 0;
  const unreadDescription =
    unreadCount === 1
      ? '1 mensagem não lida'
      : unreadCount > 1
        ? `${unreadCount} mensagens não lidas`
        : 'Fale com a equipe e acompanhe seus atendimentos';

  useFocusEffect(
    useCallback(() => {
      if (authStatus !== 'authenticated') {
        setAddress(null);
        setIsAddressLoading(false);
        return undefined;
      }

      let isActive = true;

      async function loadAddress() {
        try {
          setIsAddressLoading(true);

          const savedAddress =
            await citizenAddressService.getMyAddress();

          if (isActive) {
            setAddress(savedAddress);
          }
        } catch {
          if (isActive) {
            setAddress((currentAddress) => currentAddress);
          }
        } finally {
          if (isActive) {
            setIsAddressLoading(false);
          }
        }
      }

      void loadAddress();

      return () => {
        isActive = false;
      };
    }, [authStatus]),
  );

  function handleOpenSignOutModal() {
    setIsSignOutModalVisible(true);
  }

  async function handleConfirmSignOut() {
    setIsSignOutModalVisible(false);
    const signOutPromise = signOut();

    router.replace('/' as Href);
    await signOutPromise;
  }

  return (
    <Screen>
      <View style={styles.container}>
        <View style={styles.profileHeader}>
          <View style={styles.avatar}>
            <MaterialIcons
              color={colors.surface}
              name="person"
              size={27}
            />
          </View>

          <View style={styles.identity}>
            <Text numberOfLines={1} style={styles.name}>
              {user?.name ?? 'Cidadão Urbanize'}
            </Text>
            <Text numberOfLines={1} style={styles.email}>
              {user?.email ?? 'E-mail não informado'}
            </Text>

            <View style={styles.badge}>
              <Text style={styles.badgeText}>Cidadão Urbanize</Text>
            </View>
          </View>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Conta</Text>

          <SettingsList
            items={[
              {
                description: 'Nome, CPF e e-mail',
                icon: 'badge',
                onPress: () => router.push('/account-data' as Href),
                title: 'Dados da conta',
              },
              {
                description: getAddressSummary(
                  address,
                  isAddressLoading,
                ),
                icon: 'home',
                onPress: () =>
                  router.push('/address-setup/map?mode=edit' as Href),
                title: 'Endereço principal',
              },
              {
                description: 'Privacidade, termos e exclusão',
                icon: 'settings',
                onPress: () => router.push('/settings' as Href),
                title: 'Configurações',
              },
            ]}
          />
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Ajuda</Text>

          <SettingsList
            items={[
              {
                description: 'Plataforma independente e origem dos relatos',
                icon: 'info-outline',
                onPress: () => router.push('/about-urbanize' as Href),
                title: 'Sobre o Urbanize',
              },
              {
                description: unreadDescription,
                icon: 'support-agent',
                onPress: () => router.push('/support' as Href),
                rightElement:
                  unreadCount > 0 ? (
                    <View style={styles.unreadBadge}>
                      <Text style={styles.unreadBadgeText}>
                        {unreadCount > 99 ? '99+' : unreadCount}
                      </Text>
                    </View>
                  ) : undefined,
                title: 'Atendimento e Suporte',
              },
            ]}
          />
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Sessão</Text>

          <SettingsList
            items={[
              {
                description: 'Sessão ativa',
                icon: 'smartphone',
                rightElement: <View style={styles.activeDot} />,
                showChevron: false,
                title: 'Este dispositivo',
              },
              {
                description: 'Encerrar sessão neste aparelho',
                icon: 'logout',
                onPress: handleOpenSignOutModal,
                showChevron: false,
                title: 'Sair da conta',
                tone: 'danger',
              },
            ]}
          />
        </View>
      </View>

      <ConfirmModal
        cancelLabel="Cancelar"
        confirmLabel="Sair da conta"
        description="Você precisará fazer login novamente para acessar sua conta."
        onCancel={() => setIsSignOutModalVisible(false)}
        onConfirm={handleConfirmSignOut}
        title="Sair da conta?"
        visible={isSignOutModalVisible}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.lg,
    paddingBottom: spacing.xl,
  },
  profileHeader: {
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: radii.lg,
    borderWidth: 1,
    flexDirection: 'row',
    gap: spacing.md,
    padding: spacing.md,
  },
  avatar: {
    alignItems: 'center',
    backgroundColor: colors.primary,
    borderRadius: 22,
    height: 48,
    justifyContent: 'center',
    width: 48,
  },
  identity: {
    flex: 1,
    gap: spacing.xs,
    minWidth: 0,
  },
  name: {
    color: colors.text,
    fontSize: 18,
    fontWeight: '900',
    lineHeight: 23,
  },
  email: {
    color: colors.textMuted,
    fontSize: 14,
    lineHeight: 19,
  },
  badge: {
    alignSelf: 'flex-start',
    backgroundColor: colors.primaryLight,
    borderRadius: radii.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
  },
  badgeText: {
    color: colors.primaryDark,
    fontSize: 12,
    fontWeight: '800',
  },
  section: {
    gap: spacing.sm,
  },
  sectionTitle: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '900',
  },
  activeDot: {
    backgroundColor: colors.success,
    borderRadius: 5,
    height: 10,
    width: 10,
  },
  unreadBadge: {
    alignItems: 'center',
    backgroundColor: colors.danger,
    borderRadius: 12,
    justifyContent: 'center',
    minHeight: 24,
    minWidth: 24,
    paddingHorizontal: 7,
  },
  unreadBadgeText: {
    color: colors.surface,
    fontSize: 11,
    fontWeight: '900',
  },
});
