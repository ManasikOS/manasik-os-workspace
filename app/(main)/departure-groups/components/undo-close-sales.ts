import { toast } from "@/components/ui/toast";

import { setGroupLifecycleAction } from "../actions";

/** The "Sales closed" message, with the way back on it. */
export function toastSalesClosed(groupId: string, groupName: string, say: (text: string) => string = (text) => text) {
  const id = toast.add({
    title: say("Sales closed"),
    description: groupName,
    timeout: 10_000,
    actionProps: {
      children: say("Undo"),
      onClick: async () => {
        toast.close(id);
        const result = await setGroupLifecycleAction({
          groupId,
          action: "REOPEN_SALES",
        });
        toast.add(
          result.ok
            ? { title: say("Sales reopened"), description: groupName }
            : { title: say("Could not reopen sales"), description: result.error },
        );
      },
    },
  });
}
