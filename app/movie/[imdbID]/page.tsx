"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";

type Movie = {
  imdbID: string; Title: string; Year?: string; Released?: string; Poster?: string;
  Genre?: string; Plot?: string; Director?: string; Actors?: string; Runtime?: string; imdbRating?: string;
};

function display(value?: string) { return value && value !== "N/A" ? value : "Not available"; }

export default function MovieDetailsPage() {
  const { imdbID } = useParams<{ imdbID: string }>();
  const [movie, setMovie] = useState<Movie | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    fetch(`/api/movies?id=${encodeURIComponent(imdbID)}`, { signal: controller.signal })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Could not load movie details");
        setMovie(data.Movie);
      })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : "Could not load movie details");
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [imdbID]);

  if (loading) return <main className="detail-shell"><Link href="/" className="back-link">← Back to movies</Link><div className="detail-loading">Loading movie details…</div></main>;
  if (error || !movie) return <main className="detail-shell"><Link href="/" className="back-link">← Back to movies</Link><div className="detail-error"><h1>Movie details unavailable</h1><p>{error || "This title could not be found."}</p></div></main>;

  const genres = movie.Genre && movie.Genre !== "N/A" ? movie.Genre.split(",").map((genre) => genre.trim()) : [];
  const cast = movie.Actors && movie.Actors !== "N/A" ? movie.Actors.split(",").map((actor) => actor.trim()) : [];

  return (
    <main className="detail-shell">
      <header className="detail-header"><Link href="/" className="brand">Favorite Moives</Link><Link href="/" className="detail-search-link">⌕ Search</Link><Link href="/?view=favorites" className="my-favorite-button">My Favorite</Link></header>
      <article className="detail-layout">
        <div className="detail-poster-wrap">{movie.Poster && movie.Poster !== "N/A" ? <img className="detail-poster" src={movie.Poster} alt={`${movie.Title} poster`} /> : <div className="detail-poster detail-poster-empty">✳</div>}</div>
        <div className="detail-copy">
          <div className="eyebrow"><span className="eyebrow-line" /> MOVIE DETAILS</div>
          <h1>{movie.Title}</h1>
          <p className="detail-year">{display(movie.Year)}{movie.Runtime && movie.Runtime !== "N/A" ? ` · ${movie.Runtime}` : ""}</p>
          <div className="detail-genres">{genres.length ? genres.map((genre) => <span key={genre}>{genre}</span>) : <span>Genre unavailable</span>}</div>
          <section className="detail-block"><h2>Storyline</h2><p>{display(movie.Plot)}</p></section>
          <div className="detail-facts">
            <section className="detail-block"><h2>Director</h2><p>{display(movie.Director)}</p></section>
            <section className="detail-block"><h2>Release date</h2><p>{display(movie.Released)}</p></section>
            <section className="detail-block"><h2>Year</h2><p>{display(movie.Year)}</p></section>
            <section className="detail-block cast-block"><h2>Cast</h2><p>{cast.length ? cast.join(" · ") : "Not available"}</p></section>
          </div>
          <a className="detail-imdb" href={`https://www.imdb.com/title/${movie.imdbID}/`} target="_blank" rel="noreferrer">Open on IMDb ↗</a>
        </div>
      </article>
      <footer><Link href="/" className="brand">Favorite Moives</Link><span>Movie information via OMDb</span></footer>
    </main>
  );
}
