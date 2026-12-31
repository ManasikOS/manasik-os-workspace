import { toast } from "@/components/ui/toast";

import { setGroupLifecycleAction } from "../actions";

/** The "Sales closed" message, with the way back on it. */
export function toastSalesClosed(groupId: string, groupName: string) {
  const id = toast.add({
    title: "Sales closed",
    description: groupName,
    timeout: 10_000,
    actionProps: {
      children: "Undo",
      onClick: async () => {
        toast.close(id);
        const result = await setGroupLifecycleAction({
          groupId,
          action: "REOPEN_SALES",
        });
        toast.add(
          result.ok
            ? { title: "Sales reopened", description: groupName }
            : { title: "Could not reopen sales", description: result.error },
        );
      },
    },
  });
}
