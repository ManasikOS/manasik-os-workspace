import { notFound } from "next/navigation";
import { z } from "zod";

import { DepartureCapabilitiesProvider } from "@/app/(main)/departure-groups/capabilities-context";

import BookingDetailView from "./components/booking-detail-view";
import { loadBookingDetailData, resolveGroupIdForBooking } from "./load-booking-detail";

export default async function BookingPage({
  params,
  searchParams,
}: {
  params: Promise<{ bookingId: string }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  const [{ bookingId }, { tab }] = await Promise.all([params, searchParams]);
  if (!z.uuid().safeParse(bookingId).success) notFound();

  const groupId = await resolveGroupIdForBooking(bookingId);
  if (!groupId) notFound();

  // Calls notFound() itself when this person may not open the booking's group.
  const { capabilities, ...data } = await loadBookingDetailData(groupId, bookingId);

  return (
    <DepartureCapabilitiesProvider value={capabilities}>
      <BookingDetailView {...data} initialTab={tab} />
    </DepartureCapabilitiesProvider>
  );
}
