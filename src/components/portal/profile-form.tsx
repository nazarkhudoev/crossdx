"use client";

import { useActionState } from "react";
import { updateProfileAction } from "@/app/actions";
import { ProfileFields, type ProfileValues } from "@/components/registration/profile-fields";
import { Button } from "@/components/ui/button";
import { FormError } from "@/components/ui/field";

export function ProfileForm({ values }: { values: ProfileValues }) {
  const [state, action, pending] = useActionState(updateProfileAction, undefined);

  return (
    <form action={action} className="flex w-full max-w-[500px] flex-col gap-[24px]" noValidate>
      <ProfileFields
        values={{
          ...values,
          firstName: state?.values?.firstName ?? values.firstName,
          lastName: state?.values?.lastName ?? values.lastName,
          dateOfBirth: state?.values?.dateOfBirth ?? values.dateOfBirth,
          preferredLanguage: state?.values?.preferredLanguage ?? values.preferredLanguage,
        }}
        errors={state?.fieldErrors}
      />
      <FormError message={state?.error} />
      <div className="flex items-center gap-[14px]">
        <Button type="submit" size="lg" disabled={pending}>
          {pending ? "Saving…" : "Save changes"}
        </Button>
        {state?.ok && !pending && (
          <p role="status" className="text-[13px] leading-[20px] text-action">
            Changes saved.
          </p>
        )}
      </div>
    </form>
  );
}
