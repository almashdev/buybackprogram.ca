import assert from "node:assert/strict"
import { test } from "node:test"
import type { SendEmailCommandInput } from "@aws-sdk/client-sesv2"
import { sendEmail } from "@/lib/email/send"

const msg = { from: "Brand <noreply@example.test>", to: "lead@example.test", replyTo: "team@example.test", subject: "Hi", html: "<p>Hi</p>" }

test("sends through Amazon SES by default with the right request", async () => {
  let input: SendEmailCommandInput | undefined
  const res = await sendEmail(msg, {
    env: { SES_REGION: "test-region" },
    sesSend: async (i) => {
      input = i
      return { MessageId: "ses-123" }
    },
  })
  assert.deepEqual(res, { provider: "ses", id: "ses-123" })
  assert.equal(input?.FromEmailAddress, msg.from)
  assert.deepEqual(input?.Destination?.ToAddresses, [msg.to])
  assert.deepEqual(input?.ReplyToAddresses, [msg.replyTo])
  assert.equal(input?.Content?.Simple?.Subject?.Data, "Hi")
  assert.equal(input?.Content?.Simple?.Body?.Html?.Data, "<p>Hi</p>")
})

test("an SES error comes back as a result, not a throw", async () => {
  const res = await sendEmail(msg, {
    env: {},
    sesSend: async () => {
      throw new Error("Email address is not verified")
    },
  })
  assert.deepEqual(res, { provider: "ses", error: "Email address is not verified" })
})

test("a missing SES region is reported, not guessed", async () => {
  const res = await sendEmail(msg, { env: {} })
  assert.deepEqual(res, { provider: "ses", error: "Missing env var: SES_REGION" })
})
