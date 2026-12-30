"use client";

import { useCallback, useDeferredValue, useMemo, useState } from "react";

import { computePackageChanges } from "@/lib/packages/change-diff";

import type { PackageCodeState } from "../../create-package/components/step-1-commercial-identity";
import type { PackageFormData } from "../../create-package/types";

/**
 * The form the person is editing, and how it differs from what the database
 * holds. Nothing here saves anything — see `usePackageEditorSave`.
 */
export function usePackageEditorForm(initialFormData: PackageFormData, isNew: boolean) {
  const [formData, setFormData] = useState<PackageFormData>(initialFormData);
  // What the database holds right now, as far as this browser knows: the form as loaded, then as last saved.
  const [savedForm, setSavedForm] = useState<PackageFormData>(initialFormData);

  // The comparison runs behind typing, on the two forms taken together so they are never out of step.
  const forms = useMemo(() => ({ savedForm, formData }), [savedForm, formData]);
  const compared = useDeferredValue(forms);
  const changes = useMemo(() => computePackageChanges(compared.savedForm, compared.formData), [compared]);
  // Payment, contract and booking changes (tier above 0) need a review before a package on sale is saved.
  const sensitiveChanges = useMemo(() => changes.filter((change) => change.tier > 0), [changes]);

  // Kept here, not in step 1, so returning to that step does not ask the server again.
  const [codeCheck, setCodeCheck] = useState<PackageCodeState["check"]>(null);
  const [codeRejected, setCodeRejected] = useState(false);

  /** Records that `form` is now what the database holds. */
  const markSaved = useCallback((form: PackageFormData) => {
    setSavedForm(form);
    setCodeRejected(false);
  }, []);

  // On a new package a generated code is part of the untouched form, so it goes into both copies.
  const setGeneratedCode = useCallback((code: string) => {
    const fill = (form: PackageFormData) => (form.internalCode.trim() ? form : { ...form, internalCode: code });
    setFormData(fill);
    if (isNew) setSavedForm(fill);
  }, [isNew]);

  /** A save was refused on step 1: the code may have been taken since, so ask about it again. */
  const recheckCode = useCallback(() => {
    setCodeRejected(true);
    setCodeCheck(null);
  }, []);

  const packageCode: PackageCodeState = {
    trusted: codeRejected ? null : savedForm.internalCode.trim(),
    check: codeCheck,
    setCheck: setCodeCheck,
    setGenerated: setGeneratedCode,
  };

  return {
    formData,
    setFormData,
    changes,
    sensitiveChanges,
    isDirty: changes.length > 0,
    markSaved,
    packageCode,
    recheckCode,
  };
}
