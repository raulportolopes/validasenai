import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  base: './', // caminhos relativos: o build funciona servido pela API ou como site estático
  server: { port: 5173, proxy: { '/api': 'http://localhost:3001' } },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 1500,
    // worker do pdf.js com extensão .js (alguns servidores não servem .mjs como JavaScript)
    rollupOptions: { output: { assetFileNames: (a) => (a.name?.endsWith('.mjs') ? 'assets/[name]-[hash].js' : 'assets/[name]-[hash][extname]') } },
  },
  optimizeDeps: { exclude: ['@validasenai/core'] },
})
