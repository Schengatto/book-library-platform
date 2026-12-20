const focusRing = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-300";

export const primaryButton = `inline-block rounded-xl bg-brand-600 px-5 py-2.5 font-semibold text-white hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-brand-600 ${focusRing}`;

export const secondaryButton = `inline-block rounded-xl border border-ink px-4 py-2 font-semibold text-ink hover:bg-brand-50 disabled:cursor-not-allowed disabled:opacity-50 ${focusRing}`;

export const dangerButton = `inline-block rounded-xl bg-red-700 px-5 py-2.5 font-semibold text-white hover:bg-red-800 disabled:cursor-not-allowed disabled:opacity-50 ${focusRing}`;

export const textButton = `font-semibold text-brand-700 hover:underline ${focusRing}`;

export const dangerTextButton = `font-semibold text-red-700 hover:underline ${focusRing}`;

const fieldBase =
  "block w-full rounded-xl border border-gray-300 bg-white px-3 py-2 focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-300";

export const input = `${fieldBase} read-only:bg-brand-50`;

export const select = fieldBase;

export const card = "rounded-2xl bg-brand-50 p-4";

export const roomyCard = "rounded-2xl bg-brand-50 p-6";

export const pill =
  "inline-flex rounded-full border border-brand-200 bg-brand-50 px-3 py-1 text-sm font-semibold text-brand-700";

export const pageHeading = "text-3xl font-extrabold tracking-tight text-ink";
