import { build } from 'esbuild'
import { copyFile, readFile, rm } from 'node:fs/promises'
const base = { entryPoints: ['src/index.ts'], bundle: true, target: 'es2022', minify: true }
await build({ ...base, format: 'esm', outfile: 'dist/index.js' })
await build({ ...base, format: 'iife', globalName: 'MRConsent', banner: {js: '/*! @ntustray/consent · bundled Zod license\n' + await readFile('node_modules/zod/LICENSE', 'utf8') + '*/'}, outfile: 'dist/consent.global.js' })
await build({ entryPoints: ['src/react.ts'], format: 'esm', target: 'es2022', outfile: 'dist/react.js' })
await copyFile('node_modules/zod/LICENSE', 'dist/ZOD-LICENSE.txt')
for (const name of ['panel', 'styles']) await rm('dist/' + name + '.d.ts', {force:true})
