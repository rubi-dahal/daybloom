import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    setupFiles: './src/test/setup.ts',
    // Dates in tests are local; pin a zone so midnight logic is checked consistently.
    env: { TZ: 'Asia/Kathmandu' },
  },
})
