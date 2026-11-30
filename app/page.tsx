"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type MouseEvent as UIMouseEvent, type PointerEvent as UIPointerEvent } from "react";
import Link from "next/link";

type Movie = { imdbID: string; Title: string; Year?: string; Poster?: string; Type?: string; Genre?: string };
type ShareTheme = { id: string; name: string; subtitle: string; start: string; end: string; accent: string; text: string; muted: string; card: string };
const RECENTLY_SHOWN_KEY = "favorite-movies-recently-shown";
const MAX_RECENTLY_SHOWN = 500;
const GENRES = ["All", "Action", "Adventure", "Animation", "Biography", "Comedy", "Crime", "Documentary", "Drama", "Family", "Fantasy", "History", "Horror", "Music", "Musical", "Mystery", "Romance", "Sci-Fi", "Sport", "Thriller", "War", "Western"];
const SHARE_THEMES: ShareTheme[] = [
  { id: "premiere", name: "Midnight Premiere", subtitle: "รอบฉายยามค่ำ · ดำ น้ำเงิน และทอง", start: "#101820", end: "#202c35", accent: "#e5b66f", text: "#fff8ed", muted: "#c4c0b8", card: "#28343d" },
  { id: "archive", name: "Golden Archive", subtitle: "ฟิล์มคลาสสิก · ครีมและสีชา", start: "#eee2c9", end: "#c9ad7d", accent: "#755735", text: "#30271e", muted: "#665744", card: "#f7efdf" },
  { id: "rose", name: "Velvet Rose", subtitle: "โรงหนังวินเทจ · เบอร์กันดีและโรสโกลด์", start: "#351d29", end: "#713d4b", accent: "#efb89e", text: "#fff4ed", muted: "#e1c7bd", card: "#58303d" },
];

export default function Home() {
  const [query, setQuery] = useState("");
  const [movies, setMovies] = useState<Movie[]>([]);
  const [favorites, setFavorites] = useState<Movie[]>([]);
  const [favoritesLoaded, setFavoritesLoaded] = useState(false);
  const [activeTab, setActiveTab] = useState<"discover" | "favorites">("discover");
  const [activeGenre, setActiveGenre] = useState("All");
  const [showThemePicker, setShowThemePicker] = useState(false);
  const [selectedShareIds, setSelectedShareIds] = useState<string[]>([]);
  const [selectedShareThemeId, setSelectedShareThemeId] = useState(SHARE_THEMES[0].id);
  const [shareStep, setShareStep] = useState<"movies" | "theme">("movies");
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
  useEffect(() => { setSelectedShareIds((current) => current.filter((id) => favorites.some((movie) => movie.imdbID === id)).slice(0, 10)); }, [favorites]);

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
  // Re-check the sentinel when the selected genre or loaded list changes.
  // A filtered list can be too short to move the sentinel out of view, so the
  // original observer may otherwise never receive another intersection event.
  }, [activeTab, activeGenre, movies.length, loadingMore, loadPages]);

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

  function toggleShareSelection(movie: Movie) {
    if (selectedShareIds.includes(movie.imdbID)) {
      setSelectedShareIds((current) => current.filter((id) => id !== movie.imdbID));
      return;
    }
    if (selectedShareIds.length >= 10) {
      setNotice("เลือกหนังเพื่อแชร์ได้สูงสุด 10 เรื่อง");
      return;
    }
    setNotice("");
    setSelectedShareIds((current) => current.length < 10 ? [...current, movie.imdbID] : current);
  }

  function handleGenrePointerDown(event: UIPointerEvent<HTMLDivElement>) {
    if (event.pointerType !== "mouse" || event.button !== 0) return;
    genreDragRef.current = { startX: event.clientX, startScrollLeft: event.currentTarget.scrollLeft, moved: false };
  }

  function handleGenrePointerMove(event: UIPointerEvent<HTMLDivElement>) {
    const drag = genreDragRef.current;
    if (!drag) return;
    const distance = event.clientX - drag.startX;
    if (!drag.moved && Math.abs(distance) > 5) {
      drag.moved = true;
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    if (drag.moved) {
      event.preventDefault();
      event.currentTarget.scrollLeft = drag.startScrollLeft - distance;
    }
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

  const selectedShareMovies = favorites.filter((movie) => selectedShareIds.includes(movie.imdbID)).slice(0, 10);

  async function shareFavorites(theme: ShareTheme, shareMovies: Movie[]) {
    if (!shareMovies.length) return;
    setShowThemePicker(false);
    const columns = shareMovies.length === 1 ? 1 : shareMovies.length <= 4 ? 2 : shareMovies.length <= 9 ? 3 : 4;
    const margin = 70, gap = 28, contentWidth = 1200 - margin * 2;
    const cardW = columns === 1 ? 660 : (contentWidth - gap * (columns - 1)) / columns;
    const posterH = cardW * 1.5, infoH = 92, cardH = posterH + infoH;
    const rows = Math.ceil(shareMovies.length / columns), startY = 300;
    const canvasHeight = startY + rows * cardH + (rows - 1) * gap + 100;
    const canvas = document.createElement("canvas"); canvas.width = 1200; canvas.height = canvasHeight;
    const ctx = canvas.getContext("2d"); if (!ctx) return;
    const gradient = ctx.createLinearGradient(0, 0, 1200, canvasHeight); gradient.addColorStop(0, theme.start); gradient.addColorStop(1, theme.end);
    ctx.fillStyle = gradient; ctx.fillRect(0, 0, 1200, canvasHeight);
    ctx.fillStyle = theme.accent; ctx.fillRect(margin, 70, 54, 3);
    ctx.font = "600 23px Arial"; ctx.fillText("MY CINEMA CLUB", margin + 72, 80);
    ctx.fillStyle = theme.text; ctx.font = "bold 72px Georgia, serif"; ctx.fillText("Movies I love", margin, 180);
    ctx.fillStyle = theme.muted; ctx.font = "26px Arial"; ctx.fillText(`${shareMovies.length} films · curated by me`, margin + 2, 232);
    ctx.strokeStyle = `${theme.accent}88`; ctx.lineWidth = 2; ctx.strokeRect(42, 38, 1116, canvasHeight - 76);
    for (let i = 0; i < shareMovies.length; i++) {
      const movie = shareMovies[i], row = Math.floor(i / columns), column = i % columns;
      const itemsOnRow = Math.min(columns, shareMovies.length - row * columns);
      const rowWidth = cardW * itemsOnRow + gap * (itemsOnRow - 1);
      const x = (1200 - rowWidth) / 2 + column * (cardW + gap), y = startY + row * (cardH + gap);
      ctx.fillStyle = theme.card; ctx.fillRect(x, y, cardW, cardH);
      ctx.fillStyle = theme.accent; ctx.fillRect(x, y, cardW, 5);
      if (movie.Poster && movie.Poster !== "N/A") {
        try {
          const img = new Image(); img.crossOrigin = "anonymous"; img.src = movie.Poster;
          await new Promise<void>((resolve, reject) => { img.onload = () => resolve(); img.onerror = () => reject(); });
          const scale = Math.max(cardW / img.naturalWidth, posterH / img.naturalHeight);
          const sourceW = cardW / scale, sourceH = posterH / scale;
          ctx.drawImage(img, (img.naturalWidth - sourceW) / 2, (img.naturalHeight - sourceH) / 2, sourceW, sourceH, x, y, cardW, posterH);
        } catch { ctx.fillStyle = theme.end; ctx.fillRect(x, y, cardW, posterH); }
      }
      ctx.fillStyle = theme.text; ctx.font = `bold ${columns === 4 ? 19 : 22}px Georgia, serif`; ctx.fillText(movie.Title, x + 16, y + posterH + 38, cardW - 32);
      ctx.fillStyle = theme.muted; ctx.font = `${columns === 4 ? 14 : 17}px Arial`; ctx.fillText(movie.Genre || "", x + 16, y + posterH + 68, cardW - 32);
    }
    ctx.fillStyle = theme.muted; ctx.font = "20px Arial"; ctx.fillText("favorite movies · made with love", margin, canvasHeight - 48);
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
          <div className="collection-actions"><span className="result-count">{shownMovies.length} FILMS</span>{activeTab === "favorites" && <button className="share-button" disabled={!favorites.length} onClick={() => { setSelectedShareIds([]); setSelectedShareThemeId(SHARE_THEMES[0].id); setShareStep("movies"); setShowThemePicker(true); }}><span>↗</span> Share collection</button>}</div>
        </div>
        {showThemePicker && <div className="theme-modal-backdrop" style={{ position: "fixed", inset: 0, zIndex: 1000, display: "flex", alignItems: "flex-end", justifyContent: "center", padding: 0, background: "#171512bb", backdropFilter: "blur(5px)" }} onClick={() => setShowThemePicker(false)}><section className="theme-modal" style={{ position: "relative", width: "min(560px, 100%)", maxHeight: "94vh", overflowY: "auto", padding: "26px 18px 18px", borderRadius: "22px 22px 0 0", background: "#f7f4ee", color: "#292721", boxShadow: "0 -12px 50px #0004" }} role="dialog" aria-modal="true" aria-labelledby="share-theme-title" onClick={(event) => event.stopPropagation()}>
          <button className="theme-modal-close" style={{ position: "absolute", right: 18, top: 13, width: 38, height: 38, border: "1px solid #d3ccc1", borderRadius: "50%", background: "transparent", color: "#716a60", fontSize: 26, lineHeight: 1 }} onClick={() => setShowThemePicker(false)} aria-label="ปิด">×</button>
          <div className="eyebrow"><span className="eyebrow-line" /> {shareStep === "movies" ? "SELECT MOVIES" : "CHOOSE A THEME"}</div>
          <h2 id="share-theme-title">{shareStep === "movies" ? "เลือกรูปภาพยนตร์" : "เลือกธีมภาพแชร์"}</h2>
          {shareStep === "movies" ? <>
            <p className="theme-modal-intro">แตะโปสเตอร์เพื่อเลือกได้สูงสุด 10 เรื่อง</p>
            <div className="share-poster-picker" style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 3, maxHeight: "56vh", overflowY: "auto", padding: 2 }}>
              {favorites.map((movie) => {
              const selectedIndex = selectedShareIds.indexOf(movie.imdbID);
              const selected = selectedIndex >= 0;
              const atLimit = selectedShareIds.length >= 10;
              return <button key={movie.imdbID} type="button" className={selected ? "share-poster-choice selected" : "share-poster-choice"} style={{ position: "relative", display: "flex", flexDirection: "column", gap: 0, minWidth: 0, overflow: "hidden", padding: 0, border: `2px solid ${selected ? "#1684ff" : "transparent"}`, background: "#fff", textAlign: "left", cursor: atLimit && !selected ? "not-allowed" : "pointer", opacity: atLimit && !selected ? 0.5 : 1 }} aria-pressed={selected} aria-label={`${selected ? "ยกเลิกเลือก" : "เลือก"} ${movie.Title}`} disabled={!selected && atLimit} onClick={() => toggleShareSelection(movie)}>
                {movie.Poster && movie.Poster !== "N/A" ? <img style={{ display: "block", width: "100%", aspectRatio: "2 / 3", objectFit: "cover" }} src={movie.Poster} alt={`${movie.Title} poster`} /> : <span className="share-poster-empty">✦</span>}
                {selected && <span className="share-poster-number" style={{ position: "absolute", top: 8, right: 8, left: "auto", width: 25, height: 25, display: "grid", placeItems: "center", border: "2px solid #fff", borderRadius: "50%", background: "#1684ff", color: "#fff", font: "bold 12px Arial" }}>{selectedIndex + 1}</span>}
                <span className="share-poster-title" style={{ overflow: "hidden", padding: "6px 5px 7px", color: "#292721", font: "12px/1.25 Arial, sans-serif", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{movie.Title}</span>
              </button>;
            })}</div>
            <div className="share-picker-toolbar" style={{ position: "sticky", bottom: -18, zIndex: 2, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16, margin: "16px -18px -18px", padding: "14px 18px calc(14px + env(safe-area-inset-bottom))", borderTop: "1px solid #e3ded6", background: "#f9f8f5ee", color: "#706a61", fontSize: 14, backdropFilter: "blur(14px)" }}><span>{selectedShareMovies.length} จาก 10 เรื่องที่เลือก</span><button type="button" style={{ minWidth: 94, padding: "11px 20px", border: 0, borderRadius: 999, background: selectedShareMovies.length ? "#1684ff" : "#a9a9a9", color: "white", fontSize: 15, fontWeight: 600, cursor: selectedShareMovies.length ? "pointer" : "not-allowed", opacity: selectedShareMovies.length ? 1 : 0.48 }} disabled={!selectedShareMovies.length} onClick={() => setShareStep("theme")}>ถัดไป</button></div>
          </> : <>
          <button className="share-back-button" onClick={() => setShareStep("movies")}>‹ กลับไปเลือกหนัง</button>
          <p className="theme-modal-intro">เลือกธีมภาพที่ชอบ แล้วกดยืนยันเพื่อแชร์หนัง {selectedShareMovies.length} เรื่อง</p>
          <div className="theme-options" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 16 }}>{SHARE_THEMES.map((theme) => <button key={theme.id} className="theme-option" aria-pressed={selectedShareThemeId === theme.id} style={{ display: "flex", flexDirection: "column", gap: 9, minWidth: 0, padding: 10, textAlign: "left", border: `2px solid ${selectedShareThemeId === theme.id ? "#a76036" : "#ded7cc"}`, background: "#fffdfa", color: "#292721" }} onClick={() => setSelectedShareThemeId(theme.id)}>
            <span className="theme-preview" style={{ aspectRatio: "4 / 3", display: "flex", flexDirection: "column", justifyContent: "center", gap: 10, padding: 14, border: `1px solid ${theme.accent}`, background: `linear-gradient(145deg, ${theme.start}, ${theme.end})`, color: theme.text }}><span style={{ color: theme.accent, fontSize: 8, letterSpacing: 1 }}>✦　MY CINEMA CLUB</span><strong style={{ font: "bold 26px/1 Georgia, serif" }}>Movies<br />I love</strong><i style={{ background: theme.accent, width: "24%", height: 36 }} /><i style={{ background: theme.accent, width: "24%", height: 36 }} /><i style={{ background: theme.accent, width: "24%", height: 36 }} /></span>
            <strong className="theme-name">{theme.name}</strong><span className="theme-subtitle">{theme.subtitle}</span>
          </button>)}</div>
          <button type="button" className="share-confirm-button" disabled={!selectedShareMovies.length} onClick={() => { const theme = SHARE_THEMES.find((item) => item.id === selectedShareThemeId) || SHARE_THEMES[0]; void shareFavorites(theme, selectedShareMovies); }}>ยืนยันและแชร์ {selectedShareMovies.length ? `(${selectedShareMovies.length} เรื่อง)` : ""}</button>
          </>}
        </section></div>}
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
