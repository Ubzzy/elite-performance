/** Turn auth-service errors into plain language without leaking internals. */
export function friendlyAuthError(message: string | undefined): string {
  const m = (message ?? "").toLowerCase();
  if (m.includes("invalid login credentials")) return "That email and password don't match an account.";
  if (m.includes("email not confirmed"))
    return "Confirm your email address first. Check your inbox for the link.";
  if (m.includes("already registered") || m.includes("already been registered"))
    return "An account with this email already exists. Sign in instead.";
  if (m.includes("rate limit") || m.includes("too many") || m.includes("security purposes"))
    return "Too many attempts. Wait a minute and try again.";
  if (m.includes("expired") || m.includes("otp") || m.includes("token"))
    return "This link has expired or was already used. Ask for a new one.";
  if (m.includes("password")) return message ?? "That password isn't accepted.";
  if (m.includes("fetch") || m.includes("network"))
    return "Can't reach the account service. Check your connection.";
  return "Something went wrong. Please try again.";
}

/**
 * A reset request must not reveal whether an address has an account, so only
 * problems that say nothing about the account are shown. Null means "say it's sent".
 */
export function resetRequestError(message: string | undefined): string | null {
  const m = (message ?? "").toLowerCase();
  if (!m) return null;
  if (m.includes("rate limit") || m.includes("too many") || m.includes("security purposes"))
    return "Too many attempts. Wait a minute and try again.";
  if (m.includes("fetch") || m.includes("network"))
    return "Can't reach the account service. Check your connection.";
  if (m.includes("not authorized") || m.includes("sending") || m.includes("smtp"))
    return "We couldn't send the email just now. Try again later, or write to support.";
  if (m.includes("not found")) return null;
  return "Something went wrong. Please try again.";
}
