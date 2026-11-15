"use client";

import { CalendarDays, ChevronDown, Languages } from "lucide-react";
import { useState } from "react";
import { Field, inputBox, inputText } from "@/components/ui/field";
import { GENDER_LABELS, GENDERS, type Gender, LANGUAGES } from "@/lib/domain/profile";

export type ProfileValues = {
  firstName: string;
  lastName: string;
  dateOfBirth: string;
  gender: Gender | "";
  preferredLanguage: string;
};

/** The personal-details fields, shared by sign-up and the portal profile page. */
export function ProfileFields({ values, errors = {} }: { values: ProfileValues; errors?: Record<string, string> }) {
  const [gender, setGender] = useState<Gender | "">(values.gender);
  const today = new Date().toISOString().slice(0, 10);

  return (
    <div className="flex w-full flex-col gap-[18px]">
      <div className="flex flex-col gap-[16px] sm:flex-row">
        <Field label="First name" htmlFor="firstName" error={errors.firstName} className="flex-1">
          <div className={inputBox(errors.firstName)}>
            <input id="firstName" name="firstName" defaultValue={values.firstName} autoComplete="given-name" maxLength={80} className={inputText} />
          </div>
        </Field>
        <Field label="Last name" htmlFor="lastName" error={errors.lastName} className="flex-1">
          <div className={inputBox(errors.lastName)}>
            <input id="lastName" name="lastName" defaultValue={values.lastName} autoComplete="family-name" maxLength={80} className={inputText} />
          </div>
        </Field>
      </div>

      <Field label="Date of birth" htmlFor="dateOfBirth" error={errors.dateOfBirth}>
        <div className={inputBox(errors.dateOfBirth)}>
          <CalendarDays size={18} strokeWidth={1.75} className="shrink-0 text-body" />
          <input id="dateOfBirth" name="dateOfBirth" type="date" defaultValue={values.dateOfBirth} min="1900-01-01" max={today} autoComplete="bday" className={inputText} />
        </div>
      </Field>

      <fieldset className="flex flex-col gap-[8px]">
        <legend className="mb-[8px] text-[14px] leading-[20px] font-medium text-ink">Gender</legend>
        <div className="flex flex-col gap-[10px] sm:flex-row">
          {GENDERS.map((option) => {
            const selected = gender === option;
            return (
              <label
                key={option}
                className={`flex h-[44px] cursor-pointer items-center justify-center gap-[8px] rounded-[10px] border px-[14px] has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-action ${
                  option === "undisclosed" ? "sm:w-[196px] sm:shrink-0" : "sm:flex-1"
                } ${selected ? "border-link bg-link-surface" : "border-line bg-white"}`}
              >
                <input type="radio" name="gender" value={option} checked={selected} onChange={() => setGender(option)} className="sr-only" />
                <span className={`flex size-[16px] shrink-0 items-center justify-center rounded-full border ${selected ? "border-link" : "border-[#9ba7b7]"}`}>
                  {selected && <span className="size-[8px] rounded-full bg-link" />}
                </span>
                <span className="text-[13px] leading-[20px] text-ink">{GENDER_LABELS[option]}</span>
              </label>
            );
          })}
        </div>
        {errors.gender && (
          <p role="alert" className="text-[12px] leading-[18px] text-danger">
            {errors.gender}
          </p>
        )}
      </fieldset>

      <Field label="Preferred language" htmlFor="preferredLanguage" error={errors.preferredLanguage}>
        <div className={inputBox(errors.preferredLanguage)}>
          <Languages size={18} strokeWidth={1.75} className="shrink-0 text-body" />
          <select id="preferredLanguage" name="preferredLanguage" defaultValue={values.preferredLanguage} className={inputText}>
            <option value="" disabled>
              Select a language
            </option>
            {LANGUAGES.map((language) => (
              <option key={language} value={language}>
                {language}
              </option>
            ))}
          </select>
          <ChevronDown size={20} strokeWidth={1.75} className="pointer-events-none shrink-0 text-ink" />
        </div>
      </Field>
    </div>
  );
}
