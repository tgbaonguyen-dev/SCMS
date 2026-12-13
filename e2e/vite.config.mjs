/**
 * Vite configuration used by the E2E runner (and by the Playwright `webServer` of a developer run).
 *
 * The application's own configuration (frontend/vite.config.ts: plugins, the "@" alias, the /uploads proxy) is loaded unchanged and
 * served from the frontend project, with the frontend's dependencies: this file never installs or resolves anything on its own.
 * It adds exactly two things, both needed by the component harness (e2e/helpers/harness/) of e2e/specs/helpers.spec.ts, which
 * renders the REAL Select and DatePicker of the application from a file that lives outside frontend/:
 *
 *   1. server.fs.allow = the frontend project and that one harness directory. Vite refuses to serve files outside its allow list;
 *      the list is NOT widened to the repository root, to e2e/ as a whole or to the file system.
 *   2. resolve.dedupe = react, react-dom. The harness imports them from outside frontend/, where there is no copy; deduping makes
 *      Vite resolve them from the frontend project, so the harness and the application components share ONE React instance
 *      (two copies would break hooks).
 *
 * Start it from frontend/ (the runner and the Playwright webServer do): `npx vite --config ../e2e/vite.config.mjs`.
 */
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const E2E_DIR = dirname(fileURLToPath(import.meta.url))
const FRONTEND_DIR = join(E2E_DIR, '..', 'frontend')
const HARNESS_DIR = join(E2E_DIR, 'helpers', 'harness')

const { default: application } = await import(pathToFileURL(join(FRONTEND_DIR, 'vite.config.ts')).href)

export default {
  ...application,
  root: FRONTEND_DIR,
  resolve: { ...application.resolve, dedupe: [...(application.resolve?.dedupe ?? []), 'react', 'react-dom'] },
  server: { ...application.server, fs: { ...application.server?.fs, allow: [FRONTEND_DIR, HARNESS_DIR] } },
}
