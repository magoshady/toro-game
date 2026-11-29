export function sessionPassword() {
  const pw = process.env.SESSION_SECRET;
  if (!pw || pw.length < 32) throw new Error("SESSION_SECRET must be at least 32 characters");
  return pw;
}
