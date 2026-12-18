import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// The frontend talks only to the local Patient Management API backend
// (see VITE_API_BASE_URL in .env.example). External API credentials live
// exclusively in patient-management-backend/.env and are never sent to the browser.
export default defineConfig({
  plugins: [react()],
})
