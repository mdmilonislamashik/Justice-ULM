import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  appId: 'com.justiceulm.social',
  appName: 'Justice ULM',
  webDir: 'dist',
  server: {
    url: 'https://justice-ulm.vercel.app',
    cleartext: false,
    androidScheme: 'https',
  },
  android: {
    allowMixedContent: false,
  },
}

export default config
