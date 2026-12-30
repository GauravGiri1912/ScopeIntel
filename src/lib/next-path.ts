/** Where to go after signing in. Only a path on this website, so a link cannot lead someone away. */
export const safeNext = (x: unknown) => (typeof x === "string" && /^\/(?![/\\])[\w\-./#?=&]*$/.test(x) ? x : "/projects");
