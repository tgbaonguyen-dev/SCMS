import { readdirSync } from 'node:fs'
import { join } from 'node:path'

/**
 * Playwright's default `testMatch` is `**\/*.@(spec|test).?(c|m)[jt]s?(x)`: a shared spec is any file of that shape anywhere
 * under e2e/specs/, in sub-directories too. The integration suite (e2e/specs/integration/) is a separate project with its own preflight and is
 * the only directory left out here; it is excluded by its exact top-level name, never by a name pattern.
 */
export const PLAYWRIGHT_SPEC_PATTERN = /\.(?:spec|test)\.[cm]?[jt]sx?$/
export const INTEGRATION_DIRECTORY = 'integration'

/**
 * Every shared spec under `specsDir`, as a path relative to it with forward slashes ("smoke.spec.ts", "admin/roles.spec.ts").
 * Relative paths, not base names: two files with the same name in different directories are two different specs.
 */
export function discoverSharedSpecs(specsDir: string): string[] {
  const found: string[] = []
  const walk = (dir: string, prefix: string) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const relative = prefix === '' ? entry.name : `${prefix}/${entry.name}`
      if (entry.isDirectory()) {
        if (prefix === '' && entry.name === INTEGRATION_DIRECTORY) continue
        if (entry.name === 'node_modules') continue
        walk(join(dir, entry.name), relative)
      } else if (PLAYWRIGHT_SPEC_PATTERN.test(entry.name)) {
        found.push(relative)
      }
    }
  }
  walk(specsDir, '')
  return found.sort()
}
