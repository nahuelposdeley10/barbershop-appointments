import crypto from "node:crypto";
import type mongoose from "mongoose";
import { verifyBookingPassword } from "@/lib/booking-access";
import { bookingHasFinished } from "@/lib/booking-completion";
import { normalizeCustomerName } from "@/lib/booking-logic";
import { Booking } from "@/lib/models/Booking";

export const MAX_ACTIVE_BOOKINGS = 4;

export function activeBookingLockKey(name: string, phone: string) {
  const identity = `${normalizeCustomerName(name)}\u0000${phone}`;
  return `customer-active:${crypto.createHash("sha256").update(identity).digest("hex")}`;
}

export async function countActiveBookingsForPassword(input: {
  tenantId: string;
  name: string;
  phone: string;
  password: string;
  session?: mongoose.ClientSession;
  now?: Date;
}) {
  const query = Booking.find({
    tenantId: input.tenantId,
    phone: input.phone,
    status: "confirmed",
  }).select("name date time duration +managePasswordHash");
  if (input.session) query.session(input.session);

  const expectedName = normalizeCustomerName(input.name);
  const bookings = await query.lean();
  return bookings.filter((booking) => {
    if (normalizeCustomerName(booking.name) !== expectedName) return false;
    if (bookingHasFinished(booking, input.now)) return false;
    return Boolean(
      booking.managePasswordHash &&
        verifyBookingPassword(input.password, booking.managePasswordHash)
    );
  }).length;
}
