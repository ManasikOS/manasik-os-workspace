import type { OperationsCapabilities } from "@/lib/access/operations-access";
import type { OperationsSnapshot } from "@/lib/types/operations";

/**
 * Removes what a role may not see before the snapshot leaves the server, so tabs, tables,
 * exports and counts all start from the same permitted records.
 */
export function redactOperationsSnapshot(
  snapshot: OperationsSnapshot,
  can: OperationsCapabilities,
): OperationsSnapshot {
  // Guides run their assigned groups' logistics without seeing the supplier board.
  const seesLogistics = can.viewSupplierBoard || can.assignedGroupOnly;
  const seesMoney = can.viewFinanceBlockers;

  return {
    ...snapshot,
    groups: snapshot.groups.map((group) => ({
      ...group,
      paymentsOverdueCount: seesMoney ? group.paymentsOverdueCount : null,
      blockers: seesMoney ? group.blockers : group.blockers.filter((b) => b.tab !== "payments"),
      readinessCategories: seesMoney
        ? group.readinessCategories
        : group.readinessCategories.filter((c) => c.category !== "PAYMENT"),
      emergencyPhone: can.viewPilgrimContactDetails ? group.emergencyPhone : null,
      localCoordinatorPhone: can.viewPilgrimContactDetails ? group.localCoordinatorPhone : null,
    })),
    tasks: !seesLogistics
      ? []
      : seesMoney
        ? snapshot.tasks
        : snapshot.tasks.filter((t) => t.category !== "FINANCE"),
    supplierRows: can.viewSupplierBoard ? snapshot.supplierRows : [],
    flights: seesLogistics ? snapshot.flights : [],
    accommodations: seesLogistics ? snapshot.accommodations : [],
    transports: seesLogistics ? snapshot.transports : [],
    guideBoard: seesLogistics ? snapshot.guideBoard : [],
    // The trail replays money changes, so it follows the group page's Activity tab rule.
    activity: !can.viewSupplierBoard
      ? []
      : seesMoney
        ? snapshot.activity
        : snapshot.activity.filter((a) => a.entityType !== "PAYMENT" && a.entityType !== "BOOKING"),
  };
}
