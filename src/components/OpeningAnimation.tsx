import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';

import { colors } from '@/src/theme/theme';

type OpeningAnimationProps = {
  onFinish: () => void;
};

export function OpeningAnimation({ onFinish }: OpeningAnimationProps) {
  const logoOpacity = useSharedValue(0);
  const logoScale = useSharedValue(0.86);
  const logoTranslateY = useSharedValue(18);

  const titleOpacity = useSharedValue(0);
  const titleTranslateY = useSharedValue(12);

  const subtitleOpacity = useSharedValue(0);

  useEffect(() => {
    logoOpacity.value = withTiming(1, {
      duration: 650,
      easing: Easing.out(Easing.cubic),
    });

    logoScale.value = withTiming(1, {
      duration: 700,
      easing: Easing.out(Easing.back(1.4)),
    });

    logoTranslateY.value = withTiming(0, {
      duration: 650,
      easing: Easing.out(Easing.cubic),
    });

    titleOpacity.value = withDelay(
      350,
      withTiming(1, {
        duration: 500,
        easing: Easing.out(Easing.cubic),
      }),
    );

    titleTranslateY.value = withDelay(
      350,
      withTiming(0, {
        duration: 500,
        easing: Easing.out(Easing.cubic),
      }),
    );

    subtitleOpacity.value = withDelay(
      700,
      withTiming(1, {
        duration: 450,
        easing: Easing.out(Easing.cubic),
      }),
    );

    const timeout = setTimeout(() => {
      onFinish();
    }, 2000);

    return () => clearTimeout(timeout);
  }, [
    logoOpacity,
    logoScale,
    logoTranslateY,
    onFinish,
    subtitleOpacity,
    titleOpacity,
    titleTranslateY,
  ]);

  const logoAnimatedStyle = useAnimatedStyle(() => ({
    opacity: logoOpacity.value,
    transform: [
      { scale: logoScale.value },
      { translateY: logoTranslateY.value },
    ],
  }));

  const titleAnimatedStyle = useAnimatedStyle(() => ({
    opacity: titleOpacity.value,
    transform: [{ translateY: titleTranslateY.value }],
  }));

  const subtitleAnimatedStyle = useAnimatedStyle(() => ({
    opacity: subtitleOpacity.value,
  }));

  return (
    <View style={styles.container}>
      <Animated.View style={[styles.logoContainer, logoAnimatedStyle]}>
        <Animated.Image
          source={require('../../assets/images/opening-logo.png')}
          style={styles.logoImage}
          resizeMode="contain"
        />
      </Animated.View>

      <Animated.Text style={[styles.title, titleAnimatedStyle]}>
        Urbanize
      </Animated.Text>

      <Animated.Text style={[styles.subtitle, subtitleAnimatedStyle]}>
        Conectando cidadãos e cidades
      </Animated.Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    backgroundColor: colors.primary,
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  logoContainer: {
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: 42,
    elevation: 8,
    height: 156,
    justifyContent: 'center',
    marginBottom: 24,
    padding: 18,
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 12,
    },
    shadowOpacity: 0.18,
    shadowRadius: 24,
    width: 156,
  },
  logoImage: {
    height: 124,
    width: 124,
  },
  title: {
    color: colors.surface,
    fontSize: 36,
    fontWeight: '900',
    letterSpacing: -1,
  },
  subtitle: {
    color: colors.primaryLight,
    fontSize: 15,
    fontWeight: '700',
    marginTop: 10,
    textAlign: 'center',
  },
});
