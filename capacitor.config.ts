import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  appId: 'app.shredline.guitar',
  appName: 'Shredline',
  webDir: 'dist',
  backgroundColor: '#0b0b0c',
  android: { allowMixedContent: false },
  plugins: {
    // Lets a shared tab-page link be fetched from the page that hosts it.
    CapacitorHttp: { enabled: true },
  },
}

export default config
