import { z } from "zod";
import { AppError, ok, parseBody, withHandler } from "@/lib/api";
import { clientIp, limit } from "@/lib/accounts";
import { createAdminClient } from "@/lib/supabase/admin";

// One-click demo sign-in for the login page's demo buttons. The browser names a role, never an email: only these
// accounts can be opened this way, and their addresses stay on the server.
const DEMO_ACCOUNTS = {
  student: "akarshaksingh@gmail.com",
  officer: "officer@sie.demo",
  hod: "coord.cse@sie.demo",
  recruiter: "recruiter@nimbus.demo",
  university: "univ@mtu.demo",
} as const;

const Body = z.object({ account: z.enum(Object.keys(DEMO_ACCOUNTS) as [keyof typeof DEMO_ACCOUNTS]) }).strict();

/**
 * Returns a one-time sign-in token (a magic-link token hash, no email sent) for the chosen demo account. The browser
 * exchanges it with supabase.auth.verifyOtp, which writes the usual session cookies. Rate-limited per IP (30 per 10 min).
 */
export const POST = withHandler(async (req: Request) => {
  await limit(`demo-login:${clientIp(req)}`, 30, 600);
  const { account } = await parseBody(req, Body);
  const { data, error } = await createAdminClient().auth.admin.generateLink({ type: "magiclink", email: DEMO_ACCOUNTS[account] });
  const tokenHash = data?.properties?.hashed_token;
  if (error || !tokenHash) throw new AppError(503, "Demo sign-in is unavailable right now", error?.message);
  return ok({ token_hash: tokenHash });
});
