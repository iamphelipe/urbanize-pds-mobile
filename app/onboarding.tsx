import { MaterialIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { markOnboardingCompleted } from '@/src/storage/onboardingStorage';
import { PlatformDisclosure } from '@/src/components/PlatformDisclosure';
import { colors, radii, spacing } from '@/src/theme/theme';

const SLIDES = [
  {
    id: 'welcome',
    image: require('../assets/images/onboarding/welcome.png'),
    title: 'Bem-vindo ao Urbanize!',
    description:
      'Sua cidade mais conectada. Participe da transformação do lugar onde você vive.',
  },
  {
    id: 'create-request',
    image: require('../assets/images/onboarding/create-request.png'),
    title: 'Registre uma solicitação',
    description:
      'Encontrou um problema na cidade? Registre um relato com localização e, se desejar, adicione fotos.',
  },
  {
    id: 'track-request',
    image: require('../assets/images/onboarding/track-request.png'),
    title: 'Acompanhe cada etapa',
    description:
      'Consulte seus registros e as atualizações disponíveis na plataforma.',
  },
  {
    id: 'better-city',
    image: require('../assets/images/onboarding/better-city.png'),
    title: 'Vamos transformar sua cidade?',
    description:
      'Sua participação contribui para uma cidade melhor para todos.',
  },
] as const;

export default function OnboardingScreen() {
  const { height } = useWindowDimensions();

  const [currentPage, setCurrentPage] = useState(0);
  const [isFinishing, setIsFinishing] = useState(false);

  const finishingRef = useRef(false);

  const slide = SLIDES[currentPage];
  const isLastPage = currentPage === SLIDES.length - 1;

  const imageHeight = Math.min(
    350,
    Math.max(190, height * 0.39),
  );

  async function finishOnboarding() {
    if (finishingRef.current) {
      return;
    }

    finishingRef.current = true;
    setIsFinishing(true);

    try {
      await markOnboardingCompleted();

      // Retorna ao fluxo normal de abertura do aplicativo.
      router.replace('/');
    } catch {
      finishingRef.current = false;
      setIsFinishing(false);

      Alert.alert(
        'Não foi possível continuar',
        'Não conseguimos salvar sua preferência. Tente novamente.',
      );
    }
  }

  function handleNext() {
    if (finishingRef.current) {
      return;
    }

    if (isLastPage) {
      void finishOnboarding();
      return;
    }

    setCurrentPage((page) =>
      Math.min(page + 1, SLIDES.length - 1),
    );
  }

  function handleBack() {
    if (finishingRef.current) {
      return;
    }

    setCurrentPage((page) => Math.max(page - 1, 0));
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView
        contentContainerStyle={styles.container}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.header}>
          <Pressable
            accessibilityLabel="Voltar para a tela anterior"
            accessibilityRole="button"
            disabled={currentPage === 0 || isFinishing}
            onPress={handleBack}
            style={[
              styles.backButton,
              currentPage === 0 && styles.hidden,
            ]}
          >
            <MaterialIcons
              color={colors.text}
              name="arrow-back"
              size={22}
            />
            <Text style={styles.backText}>Voltar</Text>
          </Pressable>

          {!isLastPage && (
            <Pressable
              accessibilityRole="button"
              disabled={isFinishing}
              onPress={() => void finishOnboarding()}
              style={styles.skipButton}
            >
              <Text style={styles.skipText}>Pular</Text>
            </Pressable>
          )}
        </View>

        <View style={styles.main}>
          <View style={styles.imageContainer}>
            <Image
              accessibilityLabel={slide.title}
              resizeMode="contain"
              source={slide.image}
              style={[
                styles.image,
                { height: imageHeight },
              ]}
            />
          </View>

          <View style={styles.textContainer}>
            <Text style={styles.title}>
              {slide.title}
            </Text>

            <Text style={styles.description}>
              {slide.description}
            </Text>
          </View>
        </View>

        <PlatformDisclosure />

        <View style={styles.footer}>
          <View
            accessibilityLabel={`Etapa ${currentPage + 1} de ${SLIDES.length}`}
            style={styles.pagination}
          >
            {SLIDES.map((item, index) => (
              <View
                key={item.id}
                style={[
                  styles.dot,
                  index === currentPage && styles.activeDot,
                ]}
              />
            ))}
          </View>

          <Pressable
            accessibilityRole="button"
            disabled={isFinishing}
            onPress={handleNext}
            style={({ pressed }) => [
              styles.primaryButton,
              (pressed || isFinishing) && styles.buttonPressed,
            ]}
          >
            {isFinishing ? (
              <ActivityIndicator color={colors.surface} />
            ) : (
              <>
                <Text style={styles.primaryButtonText}>
                  {isLastPage ? 'Começar' : 'Próximo'}
                </Text>

                <MaterialIcons
                  color={colors.surface}
                  name={
                    isLastPage
                      ? 'check'
                      : 'arrow-forward'
                  }
                  size={22}
                />
              </>
            )}
          </Pressable>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.background,
  },

  container: {
    flexGrow: 1,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.lg,
  },

  header: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    minHeight: 44,
  },

  backButton: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: spacing.xs,
    minHeight: 44,
  },

  backText: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '600',
  },

  hidden: {
    opacity: 0,
  },

  skipButton: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 44,
    paddingHorizontal: spacing.sm,
  },

  skipText: {
    color: colors.primary,
    fontSize: 15,
    fontWeight: '700',
  },

  main: {
    flex: 1,
    justifyContent: 'center',
    gap: spacing.lg,
  },

  imageContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
  },

  image: {
    width: '100%',
  },

  textContainer: {
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.xs,
  },

  title: {
    color: colors.text,
    fontSize: 28,
    fontWeight: '900',
    lineHeight: 35,
    textAlign: 'center',
  },

  description: {
    color: colors.textMuted,
    fontSize: 16,
    lineHeight: 24,
    textAlign: 'center',
  },

  footer: {
    gap: spacing.lg,
    paddingTop: spacing.lg,
  },

  pagination: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'center',
    gap: spacing.sm,
    minHeight: 12,
  },

  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.border,
  },

  activeDot: {
    width: 26,
    backgroundColor: colors.primary,
  },

  primaryButton: {
    alignItems: 'center',
    backgroundColor: colors.primary,
    borderRadius: radii.lg,
    flexDirection: 'row',
    justifyContent: 'center',
    gap: spacing.sm,
    minHeight: 56,
    paddingHorizontal: spacing.lg,
  },

  primaryButtonText: {
    color: colors.surface,
    fontSize: 17,
    fontWeight: '800',
  },

  buttonPressed: {
    opacity: 0.75,
  },
});
