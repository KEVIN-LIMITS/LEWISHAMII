type CapacitorGlobal = { isNativePlatform?: () => boolean };

function capacitor(): CapacitorGlobal | undefined {
  return (window as unknown as { Capacitor?: CapacitorGlobal }).Capacitor;
}

/** True inside the packaged Android/iOS app (no web server behind it). */
export function isNativeApp() {
  try {
    return !!capacitor()?.isNativePlatform?.();
  } catch {
    return false;
  }
}

export const offlineBuild = isNativeApp();
