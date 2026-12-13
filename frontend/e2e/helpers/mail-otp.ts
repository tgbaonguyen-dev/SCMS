import { expect } from '@playwright/test'
import { describeMailbox, lookupOtp, resolvePickupDir, snapshotMailbox, type MailboxSnapshot } from './mail-pickup.ts'
import { ensureOwnedStack } from './stack-guard.ts'

/**
 * OTP of the run's own mailbox, tied to ONE operation.
 *
 *     const mailbox = await snapshotRunMailbox()        // immediately before the call that makes the backend send the mail
 *     await request.post(`${base}/send-otp`, …)
 *     const code = await waitForOtp(email, mailbox)     // the mail that arrived after the snapshot, for exactly this address
 *
 * Both functions first prove that the stack is the one the runner started (the same ownership proof as the write guard) and
 * that E2E_MAIL_PICKUP_DIR is the mailbox of this run (resolvePickupDir). A second OTP for the same address needs its own
 * snapshot, taken after the first mail was consumed. The code itself is never part of an assertion message or a log.
 */

export async function snapshotRunMailbox(): Promise<MailboxSnapshot> {
  await ensureOwnedStack()
  return snapshotMailbox(resolvePickupDir())
}

export async function waitForOtp(email: string, mailbox: MailboxSnapshot, options: { timeout?: number } = {}): Promise<string> {
  await ensureOwnedStack()
  const dir = resolvePickupDir()
  if (dir !== mailbox.dir) throw new Error('The snapshot was taken on a different mailbox than the one of this run.')
  await expect
    .poll(() => lookupOtp(mailbox, email).kind !== 'none', {
      message: `no OTP mail for ${email} arrived in the run mailbox after the operation started (${describeMailbox(dir, email)})`,
      timeout: options.timeout ?? 15_000,
    })
    .toBe(true)
  const found = lookupOtp(mailbox, email)
  if (found.kind === 'many') {
    throw new Error(
      `${found.count} new OTP mails for ${email} arrived since the snapshot; the mail of this operation cannot be told apart ` +
        '(take a new snapshot after consuming each mail).',
    )
  }
  if (found.kind !== 'one') throw new Error(`The OTP mail for ${email} disappeared from the run mailbox.`)
  return found.code
}
