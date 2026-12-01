import { connectDB } from "@/lib/db";
import { Booking } from "@/lib/models/Booking";
import { localDateStr, localMinutes, toMinutes } from "@/lib/booking-logic";

export function bookingHasFinished(
  booking: { date: string; time: string; duration?: number },
  now = new Date()
) {
  const today = localDateStr(now);
  if (booking.date < today) return true;
  if (booking.date > today) return false;
  if (!/^\d{2}:\d{2}$/.test(booking.time)) return false;
  return toMinutes(booking.time) + Math.max(0, booking.duration || 0) <= localMinutes(now);
}

export async function completeElapsedBookingsForTenant(tenantId: string, now = new Date()) {
  await connectDB();
  const today = localDateStr(now);
  const bookings = await Booking.find({
    tenantId,
    status: "confirmed",
    date: { $lte: today },
  })
    .select("date time duration")
    .lean();

  const elapsedIds = bookings
    .filter((booking) => bookingHasFinished(booking, now))
    .map((booking) => booking._id);
  if (elapsedIds.length === 0) return 0;

  const result = await Booking.updateMany(
    { _id: { $in: elapsedIds }, tenantId, status: "confirmed" },
    { $set: { status: "done", paymentStatus: "paid" } }
  );
  return result.modifiedCount || 0;
}
