export const features = {
  blog: false,
  forms: false,
  tools: false,
  admin: false,
} as const;

export type Feature = keyof typeof features;
