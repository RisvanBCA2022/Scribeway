import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react-swc'
import path from 'path'

// https://vitejs.dev/config/
export default defineConfig({
  envDir: path.resolve(import.meta.dirname, ".."),
  server:{
    proxy:{
      '/api':{
        target:'http://localhost:3000',
        secure:false
      }
    }
  },
  build: {
    rolldownOptions: { input: { app: path.resolve(import.meta.dirname, "index.html"), design: path.resolve(import.meta.dirname, "design/index.html") } },
  },
  plugins: [react()],
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "./src"),
    },
  },
})
