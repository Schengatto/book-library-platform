import { Link, Outlet } from "react-router";
import libraryImageUrl from "#src/assets/images/library.webp";
import { focusRing } from "#src/components/ui-classes";
import { Wordmark } from "#src/components/Wordmark";

export function AuthScene() {
  return (
    <main className="relative isolate grid min-h-dvh grid-rows-[auto_1fr] overflow-hidden bg-card text-ink md:grid-cols-[minmax(360px,440px)_1fr] md:grid-rows-none md:items-center md:bg-gray-950 md:py-8 md:pl-[clamp(24px,6vw,96px)]">
      <img
        src={libraryImageUrl}
        alt=""
        fetchPriority="high"
        width={2661}
        height={1512}
        className="h-55 w-full object-cover object-[75%_40%] md:absolute md:inset-0 md:-z-20 md:h-full md:object-[65%_50%]"
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 -z-10 hidden bg-linear-to-r from-gray-950/70 via-gray-950/45 via-35% to-transparent to-60% md:block"
      />
      <div className="relative -mt-4 rounded-t-2xl bg-card px-5 pt-7 pb-8 md:mt-0 md:rounded-2xl md:px-9 md:pt-10 md:shadow-[0_1px_2px_rgb(0_0_0/0.08),0_24px_64px_rgb(20_14_8/0.35)]">
        <Link to="/" className={`mb-8 inline-block rounded-sm ${focusRing}`}>
          <Wordmark subtitle="Royal Library of Belgium" />
        </Link>
        <Outlet />
      </div>
    </main>
  );
}
