import { useEffect, useState } from "react";
import { BookOpen, Library, ShoppingBag } from "lucide-react";
import type { EBook } from "@/lib/ebook/api";
import {
  libraryUrl,
  missingBook,
  searchStoreBooks,
  type StoreBook,
} from "@/lib/ebook/borrow-or-buy";
import { useT } from "@/lib/i18n";
import { useSettings } from "@/lib/settings";
import { openUrl } from "@/lib/window";

/**
 * Newer books are not free, so no source has them. Rather than a dead end, this says which
 * book it was and opens a library or store page for it in the browser.
 */
export function EBookBorrowOrBuy({
  query,
  items,
}: {
  query: string;
  /** Everything the sources found, once they are all done. */
  items: EBook[];
}) {
  const t = useT();
  const { region } = useSettings().settings;
  const [store, setStore] = useState<{ query: string; books: StoreBook[] } | null>(null);

  useEffect(() => {
    let current = true;
    void searchStoreBooks(query, region).then((books) => {
      if (current) setStore({ query, books });
    });
    return () => {
      current = false;
    };
  }, [query, region]);

  if (store?.query !== query) return null;
  const book = missingBook(query, store.books, items);
  if (!book && items.length) return null;

  return (
    <section className="mx-auto mt-6 flex w-full max-w-xl items-center gap-4 rounded-2xl border border-edge-soft bg-elevated/30 px-5 py-4 text-[13.5px] text-ink-muted">
      {book && (
        <span className="flex h-[92px] w-[62px] shrink-0 items-center justify-center overflow-hidden rounded-md bg-canvas/60">
          {book.cover ? (
            <img src={book.cover} alt="" className="h-full w-full object-cover" />
          ) : (
            <BookOpen size={20} />
          )}
        </span>
      )}
      <div className="min-w-0 flex-1">
        <p className="font-semibold text-ink">
          {book ? book.title : t("Your library may have this book.")}
        </p>
        {book?.author && <p className="truncate">{book.author}</p>}
        {book && <p className="mt-1">{t("No free copy found.")}</p>}
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => openUrl(libraryUrl(book ? `${book.title} ${book.author}` : query))}
            className="flex h-9 items-center gap-1.5 rounded-full bg-ink px-4 text-[13px] font-semibold text-canvas transition-transform hover:scale-[1.02] active:scale-[0.97]"
          >
            <Library size={14} />
            {t("Borrow from your library")}
          </button>
          {book && (
            <button
              type="button"
              onClick={() => openUrl(book.url)}
              className="flex h-9 items-center gap-1.5 rounded-full border border-edge-soft bg-canvas/50 px-4 text-[13px] font-semibold text-ink transition-colors hover:border-edge hover:bg-canvas/70 active:scale-[0.97]"
            >
              <ShoppingBag size={14} />
              {t("Buy on Apple Books")}
              {book.price && <span className="font-medium text-ink-muted">{book.price}</span>}
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
