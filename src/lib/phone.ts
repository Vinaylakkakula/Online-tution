/** A mobile number with 10 digits, or up to 15 with a country code. Spaces, +, - and brackets are fine. */
export function isMobileNumber(value: string): boolean {
  const digits = value.replace(/\D/g, "");
  return /^\+?[0-9 ()-]+$/.test(value.trim()) && digits.length >= 10 && digits.length <= 15;
}
