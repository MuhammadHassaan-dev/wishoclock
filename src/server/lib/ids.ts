import { customAlphabet, nanoid } from "nanoid";

/** Primary keys: URL-safe, 21 chars, ~126 bits of entropy. */
export const newId = () => nanoid();

/** Public greeting slugs: lowercase alphanumerics, unambiguous, 10 chars. */
const slugAlphabet = customAlphabet("23456789abcdefghjkmnpqrstuvwxyz", 10);
export const newSlug = () => slugAlphabet();

/** Request correlation ids. */
export const newRequestId = () => `req_${nanoid(12)}`;
