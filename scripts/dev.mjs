// `npm run dev`: start the mail/login server and the React dev server together.
import { spawn } from 'node:child_process'

const run = (args) => spawn(process.execPath, args, { stdio: 'inherit' })
const procs = [run(['--watch', 'server/index.js']), run(['node_modules/vite/bin/vite.js'])]
const stop = () => procs.forEach((p) => p.kill())
process.on('SIGINT', stop)
process.on('SIGTERM', stop)
procs.forEach((p) => p.on('exit', (code) => { if (code) { stop(); process.exit(code) } }))
