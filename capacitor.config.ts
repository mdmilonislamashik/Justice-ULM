import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  appId: 'com.justiceulm.social',
  appName: 'Justice ULM',
  webDir: 'dist',
  // Load the built app bundled inside the APK. Do not depend on a remote
  // Vercel page during startup, which can leave Android WebView on a white screen.
  android: {
    allowMixedContent: false,
  },
}

export default config
