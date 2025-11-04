// sdle.shoppinglist-main/client/vite.config.ts
import path from "path"
import tailwindcss from "@tailwindcss/vite"
import react from "@vitejs/plugin-react"
import { defineConfig } from "vite"

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  // Adiciona esta secção 'server'
  server: {
    proxy: {
      // Qualquer pedido que comece por /api...
      '/api': {
        // ...será reencaminhado para o serviço 'backend' na porta 8080
        // 'backend' é o nome do serviço no teu docker-compose.yml
        target: 'http://backend:8080',
        changeOrigin: true,
        secure: false,
      },
    },
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
})