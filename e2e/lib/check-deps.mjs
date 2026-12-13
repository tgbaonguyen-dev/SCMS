/**
 * Dependency preflight for the Playwright / Vite test stack.
 *
 * `npm ci` installs exactly what package-lock.json says. A node_modules directory that is older than the lockfile
 * (for example after pulling a branch that added `motion` and `sonner`) makes Vite fail at compile time, after the
 * whole disposable stack has already been built. This check compares the installed tree with the lockfile BEFORE
 * anything is provisioned and fails fast with an actionable message.
 *
 * Evidence used (never file timestamps):
 *   1. package.json and package-lock.json agree on the declared direct dependencies and ranges;
 *   2. every non-optional package in the lockfile exists under node_modules with the locked version;
 *   3. optional packages are checked only when they are installed (a platform-specific binary that npm skipped for
 *      this OS/CPU is not a problem), and a wrong version of an installed one is reported;
 *   4. the running Node.js satisfies the `engines.node` ranges of the packages the test stack executes
 *      (checked only for range forms this file understands; unknown forms are skipped, never guessed).
 *
 * The check is read-only: it never installs, upgrades or modifies anything.
 */
import { existsSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

/** Packages whose engine range is enforced because the test stack executes them directly. */
const ENGINE_CHECKED = ['node_modules/vite', 'node_modules/@playwright/test', 'node_modules/typescript']

function readJson(file) {
  return JSON.parse(readFileSync(file, 'utf8'))
}

const parseVersion = (text) => {
  const m = /^(\d+)\.(\d+)\.(\d+)/.exec(text)
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null
}

function compare(a, b) {
  for (let i = 0; i < 3; i += 1) if (a[i] !== b[i]) return a[i] < b[i] ? -1 : 1
  return 0
}

/**
 * Minimal `engines.node` matcher: `||` alternatives of `^x.y.z`, `>=x.y.z`, `>x.y.z`, `<x.y.z`, `<=x.y.z`, `x.y.z`
 * and space-separated conjunctions of those. Returns true / false, or null when the range uses a form not understood.
 */
export function nodeSatisfies(range, nodeVersion) {
  const current = parseVersion(nodeVersion)
  if (!current) return null
  let understood = true
  const alternatives = range.split('||').map((alt) => alt.trim())
  const matches = alternatives.map((alt) => {
    const parts = alt.split(/\s+/).filter(Boolean)
    if (parts.length === 0) return false
    return parts.every((part) => {
      const m = /^(\^|>=|<=|>|<|=)?v?(\d+\.\d+\.\d+)$/.exec(part)
      if (!m) {
        understood = false
        return true
      }
      const target = parseVersion(m[2])
      const op = m[1] ?? '='
      const cmp = compare(current, target)
      if (op === '^') return cmp >= 0 && current[0] === target[0]
      if (op === '>=') return cmp >= 0
      if (op === '>') return cmp > 0
      if (op === '<') return cmp < 0
      if (op === '<=') return cmp <= 0
      return cmp === 0
    })
  })
  return understood ? matches.some(Boolean) : null
}

/** Does a lockfile `os` / `cpu` array (npm syntax, `!name` negates) accept the given value? */
function platformAccepts(list, value) {
  if (!Array.isArray(list) || list.length === 0) return true
  const negated = list.filter((x) => x.startsWith('!')).map((x) => x.slice(1))
  const allowed = list.filter((x) => !x.startsWith('!'))
  if (negated.includes(value)) return false
  return allowed.length === 0 || allowed.includes(value)
}

/**
 * @param {{ projectDir: string, nodeVersion?: string, platform?: string, arch?: string }} options
 * @returns {{ ok: boolean, problems: string[], checked: number }}
 */
export function checkDependencies({ projectDir, nodeVersion = process.versions.node, platform = process.platform, arch = process.arch }) {
  const problems = []
  const pkgFile = join(projectDir, 'package.json')
  const lockFile = join(projectDir, 'package-lock.json')
  if (!existsSync(pkgFile) || !existsSync(lockFile)) {
    return { ok: false, problems: ['package.json or package-lock.json is missing in the project directory.'], checked: 0 }
  }
  const pkg = readJson(pkgFile)
  const lock = readJson(lockFile)
  const packages = lock.packages
  if (!packages || !packages['']) {
    return { ok: false, problems: ['package-lock.json has no "packages" map (lockfileVersion 2 or 3 is required).'], checked: 0 }
  }

  if (!existsSync(join(projectDir, 'node_modules'))) {
    return { ok: false, problems: ['node_modules is missing.'], checked: 0 }
  }

  // 1. package.json <-> lockfile root agree (otherwise `npm ci` itself refuses to run).
  for (const field of ['dependencies', 'devDependencies']) {
    const declared = pkg[field] ?? {}
    const locked = packages[''][field] ?? {}
    for (const name of new Set([...Object.keys(declared), ...Object.keys(locked)])) {
      if (declared[name] !== locked[name]) {
        problems.push(
          `package.json ${field}.${name} is "${declared[name] ?? 'absent'}" but package-lock.json records "${locked[name] ?? 'absent'}" (lockfile out of sync with package.json).`,
        )
      }
    }
  }

  // 2 + 3. Installed tree versus lockfile.
  let checked = 0
  for (const [key, info] of Object.entries(packages)) {
    if (!key.startsWith('node_modules/') || info.link) continue
    const installedPkg = join(projectDir, key, 'package.json')
    const optional = Boolean(info.optional)
    const platformSkipped = !platformAccepts(info.os, platform) || !platformAccepts(info.cpu, arch)
    if (!existsSync(installedPkg)) {
      if (optional || platformSkipped) continue
      problems.push(`missing: ${key.replace(/^node_modules\//, '')}@${info.version} is in package-lock.json but not installed.`)
      continue
    }
    checked += 1
    let installed
    try {
      installed = readJson(installedPkg).version
    } catch {
      problems.push(`unreadable: ${key}/package.json is not valid JSON.`)
      continue
    }
    if (installed !== info.version) {
      problems.push(`version mismatch: ${key.replace(/^node_modules\//, '')} is ${installed} but package-lock.json expects ${info.version}.`)
    }
  }

  // 4. Engines of the executed tools.
  for (const key of ENGINE_CHECKED) {
    const range = packages[key]?.engines?.node
    if (!range) continue
    const verdict = nodeSatisfies(range, nodeVersion)
    if (verdict === false) {
      problems.push(`Node.js ${nodeVersion} does not satisfy "${range}" required by ${key.replace(/^node_modules\//, '')}.`)
    }
  }

  return { ok: problems.length === 0, problems, checked }
}

/** Human readable failure text, with the fix and what the runner will NOT do. `project` names the npm project that failed. */
export function formatDependencyFailure(problems, project = { label: 'e2e', dir: '.', root: '.' }) {
  const shown = problems.slice(0, 12)
  const more = problems.length > shown.length ? [`... and ${problems.length - shown.length} more`] : []
  return [
    `The installed ${project.label} dependencies do not match package-lock.json, so the test stack cannot run reliably.`,
    ...shown.map((p) => `  - ${p}`),
    ...more.map((p) => `  - ${p}`),
    `Fix: run "npm ci" in ${relative(project.root, project.dir) || '.'}/ yourself, then start the runner again.`,
    'The runner never installs or upgrades dependencies automatically. Nothing was provisioned or started.',
  ].join('\n')
}

// CLI: `node lib/check-deps.mjs` (also `npm run test:deps` in e2e/). Checks BOTH npm projects. Exit 0 = ok, 2 = problems.
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const e2eDir = join(fileURLToPath(import.meta.url), '..', '..')
  const root = join(e2eDir, '..')
  let failed = false
  for (const project of [{ label: 'e2e', dir: e2eDir }, { label: 'frontend', dir: join(root, 'frontend') }]) {
    const result = checkDependencies({ projectDir: project.dir })
    if (result.ok) {
      console.log(`${project.label}: dependencies match package-lock.json (${result.checked} installed packages verified).`)
    } else {
      console.error(formatDependencyFailure(result.problems, { ...project, root }))
      failed = true
    }
  }
  if (failed) process.exit(2)
}
