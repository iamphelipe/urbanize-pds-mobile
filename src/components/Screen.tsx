import { BottomTabBarHeightContext } from 'expo-router/js-tabs';
import { PropsWithChildren, useContext } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { colors, spacing } from '@/src/theme/theme';

type ScreenProps = PropsWithChildren<{
  keyboardVerticalOffset?: number;
  onRefresh?: () => void;
  refreshing?: boolean;
  scroll?: boolean;
  style?: ViewStyle;
}>;

export function Screen({
  children,
  keyboardVerticalOffset = 0,
  onRefresh,
  refreshing = false,
  scroll = true,
  style,
}: ScreenProps) {
  const bottomTabBarHeight = useContext(BottomTabBarHeightContext) ?? 0;

  const content = scroll ? (
    <ScrollView
      contentContainerStyle={[
        styles.content,
        bottomTabBarHeight > 0 && {
          paddingBottom: spacing.lg + bottomTabBarHeight,
        },
        style,
      ]}
      keyboardDismissMode={
        Platform.OS === 'ios' ? 'interactive' : 'on-drag'
      }
      keyboardShouldPersistTaps="handled"
      refreshControl={
        onRefresh ? (
          <RefreshControl
            colors={[colors.primary]}
            onRefresh={onRefresh}
            refreshing={refreshing}
            tintColor={colors.primary}
          />
        ) : undefined
      }>
      {children}
    </ScrollView>
  ) : (
    <SafeAreaView style={[styles.content, style]}>{children}</SafeAreaView>
  );

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={keyboardVerticalOffset}
      style={styles.container}>
      {scroll ? (
        <SafeAreaView style={styles.container}>{content}</SafeAreaView>
      ) : content}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    flexGrow: 1,
    gap: spacing.md,
    padding: spacing.lg,
  },
});
