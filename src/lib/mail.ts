/** Spots a slip in a well-known address, such as gmial.com. It only suggests, because an unusual address can be right. */
const KNOWN = ["gmail.com", "yahoo.com", "yahoo.co.in", "outlook.com", "hotmail.com", "icloud.com", "rediffmail.com"];
/** Real services that look like a slip of one above. */
const REAL = ["ymail.com", "mail.com", "email.com", "yahoo.co", "gmx.com", "me.com"];

/** True if one letter was added, lost or changed, or if two neighbours changed places. */
function oneSlip(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  const [x, y] = [a.slice(i), b.slice(i)];
  return x.slice(1) === y.slice(1) || x.slice(1) === y || x === y.slice(1) || (x[0] === y[1] && x[1] === y[0] && x.slice(2) === y.slice(2));
}
export function likelyAddress(email: string): string | null {
  const [name, host, more] = email.trim().toLowerCase().split("@");
  if (!name || !host || more !== undefined || KNOWN.includes(host) || REAL.includes(host)) return null;
  const right = KNOWN.find((k) => oneSlip(host, k));
  return right ? `${name}@${right}` : null;
}
