import type { TicketingAddress, TicketingTicket } from "../../lib/ticketingApiClient";
import { addressLine, humanize } from "../ticketing/ticketingUi";

/** What the Renderways Ticket tab reads out of a ticket's fields, for its list and details. */

/** "laptop-repair" is "Laptop repair", "amc" is "AMC". */
export function categoryName(category: string): string {
  return humanize(category).replace(/^(Amc|Cctv)\b/, (letters) => letters.toUpperCase());
}

/** Renderways writes "Chennai, Tamil Nadu" by itself when the customer gave no address. */
const isGiven = (address: TicketingAddress): boolean => Boolean(address.line1 || address.pincode);

/** City and pincode. */
export function placeOf(address: TicketingAddress): string {
  return isGiven(address) ? [address.city, address.pincode].filter(Boolean).join(" ") : "";
}

export function fullAddressOf(address: TicketingAddress | null): string {
  return address && isGiven(address) ? addressLine(address) : "";
}

/** Brand and model, without the brand twice when the model starts with it. */
export function deviceName({
  brand,
  model,
}: Pick<NonNullable<TicketingTicket["device"]>, "brand" | "model">): string {
  return model.toLowerCase().startsWith(brand.toLowerCase())
    ? model
    : [brand, model].filter(Boolean).join(" ");
}

/** Renderways puts "deleted-…" in place of the number when a customer deletes the account. */
export function phoneOf(phone: string | null | undefined): string {
  return !phone || phone.startsWith("deleted-") ? "" : phone;
}
