/**
 * Reads the address a password-reset email opened.
 *
 * The email links to /reset?token_hash=…&type=recovery. A token hash works in
 * any browser, unlike Supabase's default ?code= link, which only works in the
 * browser that asked for it: someone who asks from the installed app and opens
 * the email in Safari would be stuck. ?code= is still understood in case the
 * email template hasn't been changed; Supabase exchanges it by itself.
 *
 * The token is used only when the person submits a new password, so a mail
 * scanner that opens the link doesn't use it up.
 */
export type ResetLink =
  { kind: "token"; tokenHash: string } | { kind: "code" } | { kind: "error" } | { kind: "none" };

export function readResetLink(href: string): ResetLink {
  let url: URL;
  try {
    url = new URL(href);
  } catch {
    return { kind: "none" };
  }
  const q = url.searchParams;
  const hash = new URLSearchParams(url.hash.replace(/^#/, ""));
  if (q.get("error") || q.get("error_code") || hash.get("error") || hash.get("error_code"))
    return { kind: "error" };
  const tokenHash = q.get("token_hash");
  if (tokenHash && q.get("type") === "recovery") return { kind: "token", tokenHash };
  if (q.get("code")) return { kind: "code" };
  return { kind: "none" };
}
