import { Dialog, DialogContent } from "@/components/ui/dialog";
import { useTranslations } from "next-intl";
import React from "react";

interface SecureEmailDialogProps {
  open: boolean;
  setOpen: (open: boolean) => void;
  email: string;
}
const SecureEmailDialog = ({ open, setOpen, email }: SecureEmailDialogProps) => {
  const t = useTranslations("secureEmail");

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent showCloseButton={false} className={"text-center gap-0"}>
        <h2 className="text-3xl tracking-tighter font-medium">
          {t("title")}
        </h2>

        <p className="mt-2">
          {t.rich("sent", {
            email: () => (
              <span dir="ltr" className="block text-primary">
                {email}
              </span>
            ),
          })}
        </p>
      </DialogContent>
    </Dialog>
  );
};

export default SecureEmailDialog;
