import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig, loadEnv } from 'vite'
import { resolveCloudConfig } from './src/domain/cloudConfig.ts'

export default defineConfig(({mode})=>{
  // Expose only these two validated public values, never server credentials.
  const config=resolveCloudConfig({...loadEnv(mode,process.cwd(),''),...process.env})
  return {
    plugins:[react(),tailwindcss()],
    define:{
      'import.meta.env.VITE_SUPABASE_URL':JSON.stringify(config.url),
      'import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY':JSON.stringify(config.key),
    },
    server:{proxy:{'/api':{target:'http://127.0.0.1:3001',changeOrigin:true}}},
  }
})
