import { SESv2Client, SendEmailCommand, type SendEmailCommandInput } from "@aws-sdk/client-sesv2"

// One sender for the site, through Amazon SES. Same message shape as the
// Resend sender in the almash build (lib/brand-email.ts), so a caller does
// not change if the provider does.

export interface EmailMessage {
  from: string
  to: string
  replyTo?: string
  subject: string
  html: string
  text?: string
}

export interface SendResult {
  provider: "ses"
  id?: string
  error?: string
}

export type SesSend = (input: SendEmailCommandInput) => Promise<{ MessageId?: string }>

type Env = Record<string, string | undefined>

let sesClient: SESv2Client | undefined

function defaultSesSend(env: Env): SesSend {
  // Credentials come from AWS_ACCESS_KEY_ID / AWS_SECRET_ACCESS_KEY in the server env.
  const region = env.SES_REGION ?? env.AWS_REGION
  if (!region) throw new Error("Missing env var: SES_REGION")
  sesClient ??= new SESv2Client({ region })
  const client = sesClient
  return (input) => client.send(new SendEmailCommand(input))
}

export function sesInput(msg: EmailMessage): SendEmailCommandInput {
  return {
    FromEmailAddress: msg.from,
    Destination: { ToAddresses: [msg.to] },
    ReplyToAddresses: msg.replyTo ? [msg.replyTo] : undefined,
    Content: {
      Simple: {
        Subject: { Data: msg.subject, Charset: "UTF-8" },
        Body: {
          Html: { Data: msg.html, Charset: "UTF-8" },
          ...(msg.text ? { Text: { Data: msg.text, Charset: "UTF-8" } } : {}),
        },
      },
    },
  }
}

/** Sends one email. Never throws: a failure comes back as `error`. */
export async function sendEmail(
  msg: EmailMessage,
  opts: { env?: Env; sesSend?: SesSend } = {}
): Promise<SendResult> {
  const env = opts.env ?? process.env
  try {
    const send = opts.sesSend ?? defaultSesSend(env)
    const out = await send(sesInput(msg))
    return { provider: "ses", id: out.MessageId }
  } catch (err) {
    return { provider: "ses", error: err instanceof Error ? err.message : String(err) }
  }
}
