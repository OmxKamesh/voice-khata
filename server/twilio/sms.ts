// SMS confirmation after a confirmed save. Mocked until the Twilio $25 credit arrives.
// India: international-route SMS is one-way and arrives from a short code; no links (shortened URLs are not allowed).

export type SmsResult = { status: "sent" | "failed" | "skipped"; id?: string; error?: string; to?: string };

export interface SmsSender {
  send(to: string, body: string): Promise<SmsResult>;
}

export class MockSmsSender implements SmsSender {
  sent: { to: string; body: string; at: number }[] = [];
  failNext = false;
  constructor(private now: () => number = () => Date.now()) {}
  async send(to: string, body: string): Promise<SmsResult> {
    if (this.failNext) {
      this.failNext = false;
      return { status: "failed", error: "mock_failure", to };
    }
    this.sent.push({ to, body, at: this.now() });
    return { status: "sent", id: "MOCK" + this.sent.length, to };
  }
}

/** Real sender, used only after the account is upgraded. Not exercised locally. */
export class TwilioSmsSender implements SmsSender {
  constructor(private sid: string, private token: string, private from: string) {}
  async send(to: string, body: string): Promise<SmsResult> {
    const auth = Buffer.from(this.sid + ":" + this.token).toString("base64");
    const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${this.sid}/Messages.json`, {
      method: "POST",
      headers: { authorization: "Basic " + auth, "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ To: to, From: this.from, Body: body }).toString(),
    });
    const data = (await res.json().catch(() => ({}))) as { sid?: string; message?: string };
    if (!res.ok) return { status: "failed", error: data.message ?? String(res.status), to };
    return { status: "sent", id: data.sid, to };
  }
}

export function maskNumber(n?: string): string {
  if (!n) return "";
  if (n.startsWith("client:")) return "browser";
  const digits = n.replace(/\D/g, "");
  return digits.length > 4 ? "•••" + digits.slice(-4) : "•••";
}

/** A caller we can text: a real E.164 number, not a browser client. */
export function canText(from?: string): boolean {
  return !!from && /^\+\d{8,15}$/.test(from);
}
