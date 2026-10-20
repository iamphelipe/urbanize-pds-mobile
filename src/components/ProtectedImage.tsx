import { MaterialIcons } from "@expo/vector-icons";
import { Image } from "expo-image";
import type { ImageProps } from "expo-image";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import type { StyleProp, ViewStyle } from "react-native";

import { resolveProtectedMediaUrl } from "@/src/lib/protectedMedia";
import { useAuthStore } from "@/src/store/authStore";
import { colors } from "@/src/theme/theme";

type ProtectedImageProps = Omit<ImageProps, "source"> & {
  imageUrl: string;
};

type FailedImageSource = {
  imageUrl: string;
  token: string;
} | null;

export function ProtectedImage({
  imageUrl,
  onError,
  style,
  ...imageProps
}: ProtectedImageProps) {
  const token = useAuthStore((state) => state.token);
  const [failedSource, setFailedSource] = useState<FailedImageSource>(null);

  const uri = resolveProtectedMediaUrl(imageUrl);

  const hasError =
    failedSource?.imageUrl === imageUrl && failedSource.token === token;

  if (!uri || !token || hasError) {
    return (
      <View
        accessibilityLabel="Imagem indisponível"
        style={[styles.fallback, style as StyleProp<ViewStyle>]}
      >
        <MaterialIcons color={colors.textMuted} name="broken-image" size={28} />
      </View>
    );
  }

  return (
    <Image
      {...imageProps}
      cachePolicy="none"
      onError={(event) => {
        setFailedSource({ imageUrl, token });
        onError?.(event);
      }}
      source={{
        uri,
        headers: {
          Authorization: `Bearer ${token}`,
        },
      }}
      style={style}
    />
  );
}

const styles = StyleSheet.create({
  fallback: {
    alignItems: "center",
    backgroundColor: colors.surfaceMuted,
    justifyContent: "center",
  },
});
