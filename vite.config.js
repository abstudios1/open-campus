import {defineConfig} from 'vite'

// base './' lets the built site work from any sub-folder (GitHub Pages, Netlify, etc.)
export default defineConfig({base: './', build: {target: 'es2022'}})
