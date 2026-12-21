export const focusRing =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600";

export const primaryButton = `inline-block rounded-xl border border-transparent bg-brand-600 px-5 py-2.5 font-medium text-white hover:bg-brand-700 disabled:cursor-not-allowed disabled:border-line disabled:bg-raised disabled:text-muted disabled:hover:bg-raised ${focusRing}`;

export const secondaryButton = `inline-block rounded-xl border border-gray-400 bg-card px-4 py-2 font-medium text-ink hover:bg-raised disabled:cursor-not-allowed disabled:border-line disabled:bg-raised disabled:text-muted disabled:hover:bg-raised ${focusRing}`;

export const dangerButton = `inline-block rounded-xl border border-transparent bg-red-700 px-5 py-2.5 font-medium text-white hover:bg-red-800 disabled:cursor-not-allowed disabled:border-line disabled:bg-raised disabled:text-muted disabled:hover:bg-raised ${focusRing}`;

export const textButton = `font-medium text-brand-700 hover:underline ${focusRing}`;

export const dangerTextButton = `font-medium text-red-700 hover:underline ${focusRing}`;

const fieldBase =
  "block w-full rounded-xl border border-gray-400 bg-card px-3 py-2 text-ink focus:border-brand-600 focus:outline-none focus:ring-1 focus:ring-brand-600";

export const input = `${fieldBase} read-only:bg-raised`;

export const select = fieldBase;

export const fieldLabel = "text-sm font-medium text-ink";

export const card = "rounded-2xl border border-line bg-card p-4";

export const roomyCard = "rounded-2xl border border-line bg-card p-6";

export const pill =
  "inline-flex rounded-full border border-brand-200 bg-brand-50 px-3 py-1 text-sm font-medium text-brand-700";

export const pageHeading = "text-3xl font-medium tracking-tight text-ink";

export const sectionHeading = "text-lg font-medium text-ink";

export const dangerOutlineButton = `inline-block rounded-xl border border-red-700 bg-card px-4 py-2 font-medium text-red-700 hover:bg-red-50 disabled:cursor-not-allowed disabled:border-line disabled:bg-raised disabled:text-muted disabled:hover:bg-raised ${focusRing}`;

export const shelfList = "divide-y divide-line overflow-hidden rounded-2xl border border-line bg-card";
