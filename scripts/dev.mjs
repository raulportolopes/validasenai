// Sobe API e interface juntas (funciona em Windows, macOS e Linux)
import { spawn } from 'node:child_process'
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm'
const run = (ws) => spawn(npm, ['run', 'dev', '--workspace', ws], { stdio: 'inherit', shell: process.platform === 'win32' })
const procs = [run('server'), run('web')]
const stop = () => { procs.forEach((p) => p.kill()); process.exit() }
process.on('SIGINT', stop); process.on('SIGTERM', stop)
