// Filtre des secrets : un chemin sensible n'est jamais lu, une ligne qui ressemble
// à un secret invalide l'extrait qui la contient.
const SECRET_PATH = [
  /(^|\/)\.env(\.|$)/i,
  /(^|\/)\.npmrc$/i,
  /(^|\/)\.netrc$/i,
  /(^|\/)id_(rsa|dsa|ecdsa|ed25519)(\.pub)?$/i,
  /\.(pem|key|p12|pfx|keystore|jks)$/i,
  /(^|\/)(credentials|secrets?)(\.(json|ya?ml|toml|ini|txt|env|cfg|conf|properties))?$/i,
  /(^|\/)\.aws\//i,
];
const SECRET_TEXT = [
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
  /\bAKIA[0-9A-Z]{16}\b/,
  /\bgh[pousr]_[A-Za-z0-9]{30,}\b/,
  /\bgithub_pat_[A-Za-z0-9_]{30,}\b/,
  /\bsk-[A-Za-z0-9_-]{20,}\b/,
  /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/,
  /\b(password|passwd|secret|api[_-]?key|token)\b\s*[:=]\s*["']?[^\s"'$<{]{8,}/i,
];

export function isSecretPath(path: string): boolean {
  return SECRET_PATH.some((r) => r.test(path));
}
export function containsSecret(text: string): boolean {
  return SECRET_TEXT.some((r) => r.test(text));
}
