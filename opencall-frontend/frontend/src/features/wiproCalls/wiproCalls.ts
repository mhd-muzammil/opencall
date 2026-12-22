/** What the Wipro tab makes of the reader's fields, for its list and details. */

/** "919876543210" is "+91 98765 43210"; other countries just get their "+". */
export function phoneText(digits: string): string {
  if (!digits) {
    return "";
  }
  const indian = /^91(\d{5})(\d{5})$/.exec(digits);
  return indian ? `+91 ${indian[1]} ${indian[2]}` : `+${digits}`;
}

/** WhatsApp's names for what is not plain text. */
const KIND_NAMES: Readonly<Record<string, string>> = {
  image: "Photo",
  video: "Video",
  ptv: "Video note",
  document: "Document",
  audio: "Audio",
  ptt: "Voice message",
  location: "Location",
  vcard: "Contact",
  multi_vcard: "Contacts",
  // WhatsApp has not decrypted it yet; the reader keeps looking at it.
  ciphertext: "Waiting for this message",
};

/** "" for text. */
export const kindName = (kind: string): string => KIND_NAMES[kind] ?? "";

/** On one line, and cut at `max` letters. */
export function shortText(text: string, max = 120): string {
  const line = text.replace(/\s+/g, " ").trim();
  return line.length > max ? `${line.slice(0, max - 1).trimEnd()}…` : line;
}
