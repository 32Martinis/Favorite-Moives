"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type MouseEvent as UIMouseEvent, type PointerEvent as UIPointerEvent } from "react";
import Link from "next/link";

type Movie = { imdbID: string; Title: string; Year?: string; Poster?: string; Type?: string; Genre?: string };
const RECENTLY_SHOWN_KEY = "favorite-movies-recently-shown";
const MAX_RECENTLY_SHOWN = 500;
const GENRES = ["All", "Action", "Adventure", "Animation", "Biography", "Comedy", "Crime", "Documentary", "Drama", "Family", "Fantasy", "History", "Horror", "Music", "Musical", "Mystery", "Romance", "Sci-Fi", "Sport", "Thriller", "War", "Western"];

export default function Home() {
  const [query, setQuery] = useState("");
  const [movies, setMovies] = useState<Movie[]>([]);
  const [favorites, setFavorites] = useState<Movie[]>([]);
  const [favoritesLoaded, setFavoritesLoaded] = useState(false);
  const [activeTab, setActiveTab] = useState<"discover" | "favorites">("discover");
  const [activeGenre, setActiveGenre] = useState("All");
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [notice, setNotice] = useState("");
  const [hasMore, setHasMore] = useState(true);
  const [failedPosters, setFailedPosters] = useState<Set<string>>(new Set());
  const sentinelRef = useRef<HTMLDivElement>(null);
  const genreDragRef = useRef<{ startX: number; startScrollLeft: number; moved: boolean } | null>(null);
  const suppressGenreClickRef = useRef(false);
  const controllerRef = useRef<AbortController | null>(null);
  const busyRef = useRef(false);
  const hasMoreRef = useRef(true);
  const cursorRef = useRef(0);
  const searchPageRef = useRef(1);
  const searchTermRef = useRef("");
  const seenIdsRef = useRef(new Set<string>());
  const recentlyShownRef = useRef(new Set<string>());

  useEffect(() => {
    try { setFavorites(JSON.parse(localStorage.getItem("favorite-movies") || "[]")); } catch { setFavorites([]); }
    finally { setFavoritesLoaded(true); }
    try {
      const savedIds: string[] = JSON.parse(localStorage.getItem(RECENTLY_SHOWN_KEY) || "[]");
      recentlyShownRef.current = new Set(savedIds.slice(-MAX_RECENTLY_SHOWN));
    } catch { recentlyShownRef.current = new Set(); }
    if (new URLSearchParams(window.location.search).get("view") === "favorites") setActiveTab("favorites");
  }, []);

  useEffect(() => { if (favoritesLoaded) localStorage.setItem("favorite-movies", JSON.stringify(favorites)); }, [favorites, favoritesLoaded]);

  const favoriteIds = useMemo(() => new Set(favorites.map((movie) => movie.imdbID)), [favorites]);
  const shownMovies = activeTab === "favorites" ? favorites : activeGenre === "All" ? movies : movies.filter((movie) => movie.Genre?.split(",").some((genre) => genre.trim().toLowerCase() === activeGenre.toLowerCase()));

  const loadPages = useCallback(async (count = 1, reset = false) => {
    if (busyRef.current && !reset) return;
    if (!hasMoreRef.current && !reset) return;

    if (reset) {
      controllerRef.current?.abort();
      controllerRef.current = new AbortController();
      busyRef.current = false;
      seenIdsRef.current.clear();
      cursorRef.current = searchTermRef.current ? 0 : Math.floor(Math.random() * 15) * 100;
      searchPageRef.current = 1;
      hasMoreRef.current = true;
      setHasMore(true);
      setMovies([]);
      setNotice("");
      setFailedPosters(new Set());
    } else if (!controllerRef.current) {
      controllerRef.current = new AbortController();
    }

    const controller = controllerRef.current!;
    busyRef.current = true;
    setLoading(reset);
    setLoadingMore(!reset);

    try {
      let addedPages = 0;
      let skippedPages = 0;
      while (addedPages < count && hasMoreRef.current && !controller.signal.aborted && skippedPages < 8) {
        const term = searchTermRef.current;
        const page = searchPageRef.current;
        const cursor = cursorRef.current;
        const url = term
          ? `/api/movies?q=${encodeURIComponent(term)}&page=${page}`
          : `/api/movies?discover=1&cursor=${cursor}`;
        const response = await fetch(url, { signal: controller.signal });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "โหลดหนังไม่สำเร็จ");

        if (term) {
          searchPageRef.current = page + 1;
          hasMoreRef.current = Boolean(data.hasMore);
        } else {
          cursorRef.current = typeof data.nextCursor === "number" ? data.nextCursor : cursor + 1;
          hasMoreRef.current = Boolean(data.hasMore);
        }
        setHasMore(hasMoreRef.current);

        const freshMovies = (data.Search || []).filter((movie: Movie) => {
          if (!movie.imdbID || seenIdsRef.current.has(movie.imdbID)) return false;
          seenIdsRef.current.add(movie.imdbID);
          if (!term && recentlyShownRef.current.has(movie.imdbID)) return false;
          return true;
        });
        if (freshMovies.length) {
          setMovies((current) => [...current, ...freshMovies]);
          for (const movie of freshMovies) {
            recentlyShownRef.current.delete(movie.imdbID);
            recentlyShownRef.current.add(movie.imdbID);
          }
          while (recentlyShownRef.current.size > MAX_RECENTLY_SHOWN) {
            const oldestId = recentlyShownRef.current.values().next().value;
            if (!oldestId) break;
            recentlyShownRef.current.delete(oldestId);
          }
          localStorage.setItem(RECENTLY_SHOWN_KEY, JSON.stringify([...recentlyShownRef.current]));
          addedPages += 1;
        } else {
          skippedPages += 1;
        }
      }
      if (!seenIdsRef.current.size && !controller.signal.aborted) setNotice("ไม่พบหนัง ลองค้นหาด้วยชื่อเรื่องอื่นดูนะ");
    } catch (error) {
      if (!controller.signal.aborted) {
        setNotice(error instanceof Error ? error.message : "เชื่อมต่อแหล่งข้อมูลหนังไม่สำเร็จ");
        if (reset) setMovies([]);
      }
    } finally {
      if (controllerRef.current === controller) {
        busyRef.current = false;
        setLoading(false);
        setLoadingMore(false);
      }
    }
  }, []);

  useEffect(() => { void loadPages(2, true); }, [loadPages]);

  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel || activeTab === "favorites") return;
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) void loadPages(1);
    }, { rootMargin: "700px 0px" });
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [activeTab, loadPages]);

  function search(event: FormEvent) {
    event.preventDefault();
    searchTermRef.current = query.trim();
    setActiveGenre("All");
    setActiveTab("discover");
    void loadPages(2, true);
  }

  function toggleFavorite(movie: Movie) {
    setFavorites((current) => current.some((item) => item.imdbID === movie.imdbID)
      ? current.filter((item) => item.imdbID !== movie.imdbID)
      : [...current, movie]);
  }

  function handleGenrePointerDown(event: UIPointerEvent<HTMLDivElement>) {
    if (event.pointerType !== "mouse" || event.button !== 0) return;
    genreDragRef.current = { startX: event.clientX, startScrollLeft: event.currentTarget.scrollLeft, moved: false };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function handleGenrePointerMove(event: UIPointerEvent<HTMLDivElement>) {
    const drag = genreDragRef.current;
    if (!drag) return;
    const distance = event.clientX - drag.startX;
    if (Math.abs(distance) > 4) drag.moved = true;
    if (drag.moved) event.currentTarget.scrollLeft = drag.startScrollLeft - distance;
  }

  function handleGenrePointerUp(event: UIPointerEvent<HTMLDivElement>) {
    if (!genreDragRef.current) return;
    suppressGenreClickRef.current = genreDragRef.current.moved;
    genreDragRef.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
  }

  function handleGenreClickCapture(event: UIMouseEvent<HTMLDivElement>) {
    if (!suppressGenreClickRef.current) return;
    event.preventDefault();
    event.stopPropagation();
    suppressGenreClickRef.current = false;
  }

  async function shareFavorites() {
    if (!favorites.length) { setNotice("เพิ่มหนังในรายการโปรดก่อนแชร์นะ"); return; }
    const canvas = document.createElement("canvas"); canvas.width = 1200; canvas.height = 1500;
    const ctx = canvas.getContext("2d"); if (!ctx) return;
    const gradient = ctx.createLinearGradient(0, 0, 1200, 1500); gradient.addColorStop(0, "#111827"); gradient.addColorStop(1, "#241c18");
    ctx.fillStyle = gradient; ctx.fillRect(0, 0, 1200, 1500);
    ctx.fillStyle = "#f2b66d"; ctx.font = "600 26px Arial"; ctx.fillText("MY CINEMA CLUB", 78, 90);
    ctx.fillStyle = "#fff8ed"; ctx.font = "bold 72px Arial"; ctx.fillText("Movies I love", 78, 180);
    ctx.fillStyle = "#d0c7bb"; ctx.font = "28px Arial"; ctx.fillText(`${favorites.length} films · curated by me`, 78, 232);
    const columns = 3, gap = 28, cardW = 330, cardH = 455, startY = 300;
    for (let i = 0; i < Math.min(favorites.length, 9); i++) {
      const movie = favorites[i], x = 78 + (i % columns) * (cardW + gap), y = startY + Math.floor(i / columns) * (cardH + gap);
      ctx.fillStyle = "#272522"; ctx.fillRect(x, y, cardW, cardH);
      if (movie.Poster && movie.Poster !== "N/A") {
        try { const img = new Image(); img.crossOrigin = "anonymous"; img.src = movie.Poster; await new Promise<void>((resolve, reject) => { img.onload = () => resolve(); img.onerror = () => reject(); }); ctx.drawImage(img, x, y, cardW, 370); } catch { ctx.fillStyle = "#504238"; ctx.fillRect(x, y, cardW, 370); }
      }
      ctx.fillStyle = "#fff8ed"; ctx.font = "bold 23px Arial"; ctx.fillText(movie.Title.slice(0, 22), x + 16, y + 405);
      ctx.fillStyle = "#d0c7bb"; ctx.font = "19px Arial"; ctx.fillText(movie.Genre || "", x + 16, y + 438);
    }
    ctx.fillStyle = "#d0c7bb"; ctx.font = "20px Arial"; ctx.fillText("favorite movies · made with love", 78, 1448);
    canvas.toBlob(async (blob) => {
      if (!blob) return;
      const file = new File([blob], "my-favorite-movies.png", { type: "image/png" });
      if (navigator.share && navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], title: "Movies I love" });
      else { const link = document.createElement("a"); link.download = file.name; link.href = URL.createObjectURL(blob); link.click(); URL.revokeObjectURL(link.href); }
    }, "image/png");
  }

  return (
    <main className="site-shell" id="top">
      <header className="topbar">
        <Link className="brand" href="/" onClick={() => { const shouldReset = activeTab !== "discover" || Boolean(searchTermRef.current); setActiveTab("discover"); setActiveGenre("All"); setQuery(""); searchTermRef.current = ""; if (shouldReset) void loadPages(2, true); }}>Favorite Moives</Link>
        <form className="search-box" onSubmit={search}>
          <span className="search-icon">⌕</span>
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search movies..." aria-label="Search movies" />
          <button type="submit" disabled={loading}>{loading ? "Loading…" : "Search"}</button>
        </form>
        <button className={activeTab === "favorites" ? "my-favorite-button selected" : "my-favorite-button"} onClick={() => setActiveTab("favorites")}>My Favorite <span className="count-pill">{favorites.length}</span></button>
      </header>

      <section className="collection-section">
        <div className="section-head">
          <div><div className="eyebrow"><span className="eyebrow-line" /> {activeTab === "favorites" ? "YOUR COLLECTION" : "MOVIE DISCOVERY"}</div>
            <h1>{activeTab === "favorites" ? "Your favorites" : searchTermRef.current || "Discover movies"}</h1>
          </div>
          <div className="collection-actions"><span className="result-count">{shownMovies.length} FILMS</span>{activeTab === "favorites" && <button className="share-button" onClick={shareFavorites}><span>↗</span> Share collection</button>}</div>
        </div>
        {activeTab === "discover" && <div className="genre-categories" aria-label="Filter movies by genre"><div className="genre-list" onPointerDown={handleGenrePointerDown} onPointerMove={handleGenrePointerMove} onPointerUp={handleGenrePointerUp} onPointerCancel={handleGenrePointerUp} onClickCapture={handleGenreClickCapture}>{GENRES.map((genre) => <button type="button" key={genre} className={activeGenre === genre ? "genre-chip active" : "genre-chip"} onClick={() => setActiveGenre(genre)} aria-pressed={activeGenre === genre}>{genre}</button>)}</div></div>}
        {notice && <p className="notice">{notice}</p>}
        {loading && !shownMovies.length ? <div className="loading-grid">{Array.from({ length: 20 }, (_, index) => <div className="loading-card" key={index} />)}</div>
          : shownMovies.length ? <div className="movie-grid">{shownMovies.map((movie) => <article className="movie-card" key={movie.imdbID}>
            <div className="poster">
              <Link href={`/movie/${movie.imdbID}`} className="poster-link" aria-label={`View ${movie.Title}`}>
                {movie.Poster && movie.Poster !== "N/A" && !failedPosters.has(movie.imdbID)
                  ? <img src={movie.Poster} alt={`${movie.Title} poster`} loading="lazy" onError={() => setFailedPosters((current) => new Set(current).add(movie.imdbID))} />
                  : <div className="poster-placeholder"><span>✳</span></div>}
              </Link>
              <button className={favoriteIds.has(movie.imdbID) ? "favorite-toggle is-favorite" : "favorite-toggle"} onClick={() => toggleFavorite(movie)} aria-label={favoriteIds.has(movie.imdbID) ? "Remove from favorites" : "Add to favorites"}>{favoriteIds.has(movie.imdbID) ? "♥" : "♡"}</button>
            </div>
            <Link href={`/movie/${movie.imdbID}`} className="movie-meta movie-meta-link"><h2>{movie.Title}</h2><p>{movie.Genre && movie.Genre !== "N/A" ? movie.Genre : "Genre unavailable"}</p></Link>
          </article>)}</div>
          : <div className="empty-state"><span>✳</span><h2>{activeTab === "favorites" ? "No favorites yet" : "No films found"}</h2><p>{activeTab === "favorites" ? "Tap the heart on a movie poster to save it here." : "Try searching for another movie title."}</p></div>}

        {activeTab === "discover" && <div className="load-status" ref={sentinelRef}>
          {loadingMore && <><span className="spinner" /> Loading more movies…</>}
          {!hasMore && shownMovies.length > 0 && <span>You’ve reached the end of this collection.</span>}
        </div>}
      </section>
      <footer><Link className="brand" href="#top">Favorite Moives</Link><span>Posters and movie data via OMDb</span></footer>
    </main>
  );
}
