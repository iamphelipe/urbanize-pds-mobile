const PROTECTED_MEDIA_PATH_PATTERN =
  /^\/uploads\/(?:service-request-completions\/)?[A-Za-z0-9_-]+\.(?:jpe?g|png|webp)$/i;

export function resolveProtectedMediaUrl(
  imageUrl: string,
) {
  const configuredApiUrl =
    process.env.EXPO_PUBLIC_API_URL;

  if (!configuredApiUrl) {
    return null;
  }

  try {
    const apiUrl = new URL(configuredApiUrl);

    if (
      (apiUrl.protocol !== 'http:' &&
        apiUrl.protocol !== 'https:') ||
      apiUrl.username ||
      apiUrl.password
    ) {
      return null;
    }

    if (!__DEV__ && apiUrl.protocol !== 'https:') {
      return null;
    }

    const candidateUrl = imageUrl.startsWith('/')
      ? new URL(imageUrl, apiUrl.origin)
      : new URL(imageUrl);

    if (
      candidateUrl.origin !== apiUrl.origin ||
      candidateUrl.username ||
      candidateUrl.password ||
      candidateUrl.search ||
      candidateUrl.hash ||
      !PROTECTED_MEDIA_PATH_PATTERN.test(
        candidateUrl.pathname,
      )
    ) {
      return null;
    }

    return `${candidateUrl.origin}${candidateUrl.pathname}`;
  } catch {
    return null;
  }
}
