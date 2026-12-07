import { spawn } from 'node:child_process'

const target = process.argv[2]
const options = process.argv.slice(3)

function fail(message) {
  console.error(message)
  process.exit(1)
}

if (!target || target.startsWith('-') || /\s/.test(target)) {
  fail('Usage: npm run deploy:content -- <user@host-or-ssh-alias> [--render] [--refresh] [--drafts]')
}
if (options.some((option) => !['--render', '--refresh', '--drafts'].includes(option)) || new Set(options).size !== options.length) {
  fail('Supported options are --render, --refresh, and --drafts.')
}

const appDir = process.env.DEPLOY_APP_DIR || '/opt/evonne/app'
if (!/^\/(?:[A-Za-z0-9._-]+\/?)*$/.test(appDir) || appDir.split('/').includes('..')) {
  fail('DEPLOY_APP_DIR must be an absolute Linux path without spaces or shell characters.')
}

function run(command, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: 'inherit' })
    child.once('error', reject)
    child.once('close', (code) => {
      if (code === 0) resolve()
      else reject(new Error(`${command} exited with code ${code}`))
    })
  })
}

async function deployFromServer() {
  const forwardedOptions = options.length ? ` -- ${options.join(' ')}` : ''
  const remoteCommand = `cd '${appDir}' && npm run scrape:deploy${forwardedOptions}`
  await run('ssh', [target, remoteCommand])
}

deployFromServer().catch((error) => {
  console.error(`Content deployment failed: ${error.message}`)
  process.exitCode = 1
})
