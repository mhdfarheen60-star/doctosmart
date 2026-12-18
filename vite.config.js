import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// The frontend talks only to the local Patient Management API backend
// (configure VITE_API_BASE_URL in .env.local). External API credentials live
// exclusively in patient-management-backend/.env and are never sent to the browser.
export default defineConfig({
  plugins: [react()],
})
