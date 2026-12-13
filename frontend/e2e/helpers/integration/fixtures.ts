import { readFileSync } from 'node:fs'

/**
 * Identities of the integration fixture entities in THIS run's disposable database.
 *
 * Numeric ids are an accident of the seed's insert order, so nothing in the specs may hard-code them. The runner
 * (e2e/runner.mjs) resolves the entities by business identity (e-mail, member code, class name + course +
 * sport; see fixtures/_identity.sql), writes them to a manifest file and passes its path in SCMS_E2E_FIXTURE_MANIFEST.
 * The preflight re-resolves them from the database and fails if the manifest differs.
 */
export interface Person {
  id: number
  name: string
  email: string
}

export interface FixtureIdentities {
  classId: number
  className: string
  /** Option label of the class in the coach pages, e.g. "Bơi Ếch Cơ Bản K01 (Bơi lội)". */
  classLabel: string
  /** A class taught by another coach (coach.hoa): the coach must be refused access to it. */
  foreignClassId: number
  /** A FINISHED class of the same coach without training plans. */
  finishedClassId: number
  /** The room of the class (swim pool) and the swim equipment that room owns. */
  roomId: number
  equipmentId: number
  /** The coach who teaches the class (coach.minh). */
  coach: Person
  /** A second coach (coach.hoa). */
  otherCoach: Person
  /** Student An: enrolled in the class and consented to AI. */
  an: Person
  /** Student Linh: enrolled by the fixture, without AI consent. */
  linh: Person
  /** Session ids by sequence number: sessionIds[0] is session #1 of the class. */
  sessionIds: [number, number, number, number]
}

function load(): FixtureIdentities {
  const file = process.env.SCMS_E2E_FIXTURE_MANIFEST?.trim()
  if (!file) {
    throw new Error(
      'SCMS_E2E_FIXTURE_MANIFEST is not set. The integration specs resolve their fixture entities through the runner: use npm run test:e2e:integration.',
    )
  }
  const parsed = JSON.parse(readFileSync(file, 'utf8')) as FixtureIdentities
  const ids = [parsed.classId, parsed.foreignClassId, parsed.finishedClassId, parsed.roomId, parsed.equipmentId, parsed.coach?.id, parsed.otherCoach?.id, parsed.an?.id, parsed.linh?.id, ...(parsed.sessionIds ?? [])]
  if (parsed.sessionIds?.length !== 4 || ids.some((id) => !Number.isInteger(id) || id <= 0)) {
    throw new Error(`Fixture manifest ${file} is incomplete; the runner must resolve every identity.`)
  }
  return parsed
}

export const FX: FixtureIdentities = load()

/** Session #n (1-based) of the fixture class. */
export function sessionId(seqNo: 1 | 2 | 3 | 4): number {
  return FX.sessionIds[seqNo - 1]
}
