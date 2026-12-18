import { harborServer } from "./info";

/** In Settings: the way to the server's own page, for the password and signing out. */
export function ServerLink() {
  if (!harborServer()) return null;
  return (
    <a
      data-tv-nav-cell
      href="/server"
      className="mx-2 mb-3 rounded-xl bg-raised px-4 py-2.5 text-[14px] font-medium text-ink"
    >
      Harbor Server: password and sign out
    </a>
  );
}
