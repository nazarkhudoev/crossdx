export const GENDERS = ["female", "male", "undisclosed"] as const;
export type Gender = (typeof GENDERS)[number];

export const GENDER_LABELS: Record<Gender, string> = {
  female: "Female",
  male: "Male",
  undisclosed: "Prefer not to say",
};

export const LANGUAGES = ["Tajik", "Uzbek", "Russian", "English", "Kazakh", "Kyrgyz", "Turkish", "Persian"] as const;
