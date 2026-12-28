/** Opens a WhatsApp chat. A plain 10-digit number is taken as Indian (+91). */
export function whatsappUrl(number: string, siteName: string): string {
  const d = number.replace(/\D/g, "").replace(/^0+/, "");
  return `https://wa.me/${d.length === 10 ? "91" + d : d}?text=${encodeURIComponent(`Hello ${siteName}, I would like to know more about your classes.`)}`;
}

/** A mobile number with 10 digits, or up to 15 with a country code. Spaces, +, - and brackets are fine. */
export function isMobileNumber(value: string): boolean {
  const digits = value.replace(/\D/g, "");
  return /^\+?[0-9 ()-]+$/.test(value.trim()) && digits.length >= 10 && digits.length <= 15;
}
