import type { ConfigContext, ExpoConfig } from "expo/config";

const GOOGLE_OAUTH_CLIENT_ID_PATTERN =
  /^[0-9]+-[A-Za-z0-9_-]+\.apps\.googleusercontent\.com$/;

const GOOGLE_IOS_URL_SCHEME_PATTERN =
  /^com\.googleusercontent\.apps\.[0-9]+-[A-Za-z0-9_-]+$/;

function getExpectedGoogleIosUrlScheme(
  iosClientId: string,
) {
  return `com.googleusercontent.apps.${iosClientId.replace(
    /\.apps\.googleusercontent\.com$/,
    "",
  )}`;
}

export default ({
  config,
}: ConfigContext): ExpoConfig => {
  const googleMapsAndroidApiKey =
    process.env.GOOGLE_MAPS_ANDROID_API_KEY?.trim();

  const googleWebClientId =
    process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID?.trim();

  const googleIosClientId =
    process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID?.trim();

  const googleIosUrlScheme =
    process.env.GOOGLE_IOS_URL_SCHEME?.trim();

  const isEasBuild =
    process.env.EAS_BUILD === "true";

  const allowAndroidCleartextTraffic =
    process.env
      .ALLOW_ANDROID_CLEARTEXT_TRAFFIC ===
    "true";

  const hasAnyGoogleAuthConfiguration = Boolean(
    googleWebClientId ||
      googleIosClientId ||
      googleIosUrlScheme,
  );

  if (
    !googleMapsAndroidApiKey &&
    isEasBuild &&
    process.env.EAS_BUILD_PLATFORM === "android"
  ) {
    throw new Error(
      "GOOGLE_MAPS_ANDROID_API_KEY não está configurada no EAS Build.",
    );
  }

  if (
    hasAnyGoogleAuthConfiguration &&
    !googleWebClientId
  ) {
    throw new Error(
      "EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID não está configurado.",
    );
  }

  if (
    hasAnyGoogleAuthConfiguration &&
    !googleIosClientId
  ) {
    throw new Error(
      "EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID não está configurado.",
    );
  }

  if (
    hasAnyGoogleAuthConfiguration &&
    !googleIosUrlScheme
  ) {
    throw new Error(
      "GOOGLE_IOS_URL_SCHEME não está configurado.",
    );
  }

  if (
    googleWebClientId &&
    !GOOGLE_OAUTH_CLIENT_ID_PATTERN.test(
      googleWebClientId,
    )
  ) {
    throw new Error(
      "EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID é inválido.",
    );
  }

  if (
    googleIosClientId &&
    !GOOGLE_OAUTH_CLIENT_ID_PATTERN.test(
      googleIosClientId,
    )
  ) {
    throw new Error(
      "EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID é inválido.",
    );
  }

  if (
    googleIosUrlScheme &&
    !GOOGLE_IOS_URL_SCHEME_PATTERN.test(
      googleIosUrlScheme,
    )
  ) {
    throw new Error(
      "GOOGLE_IOS_URL_SCHEME é inválido.",
    );
  }

  if (
    googleIosClientId &&
    googleIosUrlScheme &&
    googleIosUrlScheme !==
      getExpectedGoogleIosUrlScheme(
        googleIosClientId,
      )
  ) {
    throw new Error(
      "GOOGLE_IOS_URL_SCHEME não corresponde ao Client ID do iOS.",
    );
  }

  if (!config.name || !config.slug) {
    throw new Error(
      "Nome e slug do aplicativo não estão configurados.",
    );
  }

  const googleSignInPlugins: NonNullable<
    ExpoConfig["plugins"]
  > = googleIosUrlScheme
    ? [
        [
          "react-native-nitro-google-signin",
          {
            iosUrlScheme: googleIosUrlScheme,
          },
        ],
      ]
    : [];

  const androidBuildPropertiesPlugins: NonNullable<
    ExpoConfig["plugins"]
  > = allowAndroidCleartextTraffic
    ? [
        [
          "expo-build-properties",
          {
            android: {
              usesCleartextTraffic: true,
            },
          },
        ],
      ]
    : [];

  return {
    ...config,
    android: {
      ...config.android,
      ...(process.env.PDS_GOOGLE_SERVICES_FILE ? { googleServicesFile: process.env.PDS_GOOGLE_SERVICES_FILE } : {}),
    },
    name: config.name,
    slug: config.slug,
    plugins: [
      ...(config.plugins ?? []),
      ...googleSignInPlugins,
      ...androidBuildPropertiesPlugins,
      [
        "react-native-maps",
        {
          androidGoogleMapsApiKey:
            googleMapsAndroidApiKey ?? "",
        },
      ],
    ],
  };
};
