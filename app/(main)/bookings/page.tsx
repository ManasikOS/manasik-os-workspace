import { notFound, redirect } from "next/navigation";
import { cookies } from "next/headers";

import { capabilitiesFor } from "@/lib/access/departure-groups-access";
import { getCurrentStaffRole } from "@/lib/data/departure-groups/departure-groups";
import {
  listAllBookings,
  listOpenGroupsForBookingPicker,
} from "@/lib/data/operations/bookings-repository";
import { createClient } from "@/lib/supabase/server";

import BookingsListView from "./components/bookings-list-view";

/**
 * Cross-group bookings ledger. A booking is still a child of its departure
 * group — this page only reads across every group so a booking can be found
 * without knowing its group first. Every mutation happens on the booking's
 * own screen, `/bookings/[bookingId]`.
 */
export default async function BookingsPage({
  searchParams,
}: {
  searchParams: Promise<{ booking?: string }>;
}) {
  // Links saved before bookings had their own screen (stored agent proposals,
  // bookmarks) still use `?booking=<id>`.
  const { booking } = await searchParams;
  if (booking) redirect(`/bookings/${encodeURIComponent(booking)}`);

  const { role } = await getCurrentStaffRole();
  const can = capabilitiesFor(role);
  if (!can.viewModule) notFound();

  const supabase = createClient(await cookies());
  const [bookings, groupOptions] = await Promise.all([
    listAllBookings(supabase, can),
    can.addBookings ? listOpenGroupsForBookingPicker(supabase) : Promise.resolve([]),
  ]);

  return <BookingsListView bookings={bookings} groupOptions={groupOptions} can={can} />;
}
