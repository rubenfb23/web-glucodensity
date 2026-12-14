#!/usr/bin/env node
// Encrypts the password-protected part of the Code page, or decrypts it back for editing.
//
//   node scripts/protect.mjs encrypt   private/code.<lang>.html  ->  _data/protected.json
//   node scripts/protect.mjs decrypt   _data/protected.json      ->  private/code.<lang>.html
//
// The password is read from the GD_PASSWORD environment variable, or asked for interactively.
// private/ is git-ignored: the readable HTML never goes to GitHub, only the encrypted JSON.
// The browser side (assets/js/site.js) uses the same parameters: PBKDF2-SHA256 + AES-256-GCM.

import { webcrypto as crypto } from "node:crypto";
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { createInterface } from "node:readline/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const privateDirectory = path.join(projectRoot, "private");
const payloadFile = path.join(projectRoot, "_data", "protected.json");
const languagesFile = path.join(projectRoot, "_data", "languages.yml");
const pbkdf2Iterations = 310000;

const toBase64 = (bytes) => Buffer.from(bytes).toString("base64");
const fromBase64 = (text) => new Uint8Array(Buffer.from(text, "base64"));

function readLanguageCodes() {
  return readFileSync(languagesFile, "utf8")
    .split("\n")
    .filter((line) => line.startsWith("- code:"))
    .map((line) => line.split(":")[1].trim());
}

async function askPassword() {
  if (process.env.GD_PASSWORD) return process.env.GD_PASSWORD;
  const prompt = createInterface({ input: process.stdin, output: process.stdout });
  const password = await prompt.question("Password: ");
  prompt.close();
  return password;
}

async function deriveKey(password, salt) {
  const passwordKey = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations: pbkdf2Iterations },
    passwordKey,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  );
}

async function encryptAll(password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await deriveKey(password, salt);
  const encryptedByLanguage = {};
  for (const languageCode of readLanguageCodes()) {
    const sourceFile = path.join(privateDirectory, `code.${languageCode}.html`);
    if (!existsSync(sourceFile)) {
      console.warn(`skip ${languageCode}: ${path.relative(projectRoot, sourceFile)} not found`);
      continue;
    }
    const initializationVector = crypto.getRandomValues(new Uint8Array(12));
    const plaintext = new TextEncoder().encode(readFileSync(sourceFile, "utf8"));
    const ciphertext = await crypto.subtle.encrypt({ name: "AES-GCM", iv: initializationVector }, key, plaintext);
    encryptedByLanguage[languageCode] = { iv: toBase64(initializationVector), data: toBase64(new Uint8Array(ciphertext)) };
  }
  const payload = { version: 1, kdf: "PBKDF2-SHA256", iterations: pbkdf2Iterations, salt: toBase64(salt), content: encryptedByLanguage };
  writeFileSync(payloadFile, JSON.stringify(payload, null, 1) + "\n");
  console.log(`Encrypted ${Object.keys(encryptedByLanguage).join(", ")} -> ${path.relative(projectRoot, payloadFile)}`);
}

async function decryptAll(password) {
  const payload = JSON.parse(readFileSync(payloadFile, "utf8"));
  const key = await deriveKey(password, fromBase64(payload.salt));
  mkdirSync(privateDirectory, { recursive: true });
  for (const [languageCode, encrypted] of Object.entries(payload.content)) {
    const plaintext = await crypto.subtle.decrypt({ name: "AES-GCM", iv: fromBase64(encrypted.iv) }, key, fromBase64(encrypted.data));
    writeFileSync(path.join(privateDirectory, `code.${languageCode}.html`), new TextDecoder().decode(plaintext));
  }
  console.log(`Decrypted ${Object.keys(payload.content).join(", ")} -> private/`);
}

const command = process.argv[2];
if (command !== "encrypt" && command !== "decrypt") {
  console.error("Usage: node scripts/protect.mjs encrypt|decrypt");
  process.exit(1);
}
const password = await askPassword();
try {
  await (command === "encrypt" ? encryptAll(password) : decryptAll(password));
} catch (error) {
  console.error(command === "decrypt" ? "Could not decrypt: wrong password?" : error.message);
  process.exit(1);
}
