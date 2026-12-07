import nextEnv from '@next/env'
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const options = process.argv.slice(2)
const render = options.includes('--render')
const refresh = options.includes('--refresh')
const drafts = options.includes('--drafts')

if (options.some((option) => !['--render', '--refresh', '--drafts'].includes(option)) || new Set(options).size !== options.length) {
  console.error('Supported options are --render, --refresh, and --drafts.')
  process.exit(1)
}

const parentEnvDir = path.resolve(root, '..')
const envDir = fs.existsSync(path.join(parentEnvDir, '.env')) ? parentEnvDir : root
nextEnv.loadEnvConfig(envDir)

function run(args) {
  return new Promise((resolve, reject) => {
    const child = spawn('npm', args, { cwd: root, stdio: 'inherit' })
    child.once('error', reject)
    child.once('close', (code) => {
      if (code === 0) resolve()
      else reject(new Error(`npm ${args.join(' ')} exited with code ${code}`))
    })
  })
}

async function scrapeAndImport() {
  const scrapeOptions = [render && '--render', refresh && '--refresh'].filter(Boolean)
  await run(['run', 'scrape', ...(scrapeOptions.length ? ['--', ...scrapeOptions] : [])])
  await run(['run', 'import', ...(drafts ? ['--', '--drafts'] : [])])
}

scrapeAndImport().catch((error) => {
  console.error(`Scrape and production import failed: ${error.message}`)
  process.exitCode = 1
})
