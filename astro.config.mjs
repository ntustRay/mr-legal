import { defineConfig } from 'astro/config'

export default defineConfig({
  site: 'https://ntustray.github.io',
  base: '/mr-legal',
  trailingSlash: 'always',
  output: 'static',
  build: { format: 'directory' }
})
