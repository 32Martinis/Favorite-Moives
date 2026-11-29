## frame. — Favorite Movies

A personal movie journal built with Next.js. Browse a growing movie feed, search films, save favorites in your browser, and export a shareable collection image.

### Movie search

Movie search, genres, and posters come from [OMDb](https://www.omdbapi.com/) using IMDb identifiers. The home page loads 20 movies first in a four-column grid on desktop, then requests more as you scroll. Search results also load in pages. Select a poster to open a detail page with the synopsis, director, cast, release date, and year. Create an OMDb API key and add it to `.env.local`:

```bash
OMDB_API_KEY=your_api_key
```

Favorites (including their posters and genres) are stored in local storage on the current browser. `.env.local` is ignored by git and should not be committed.

### Run locally

```bash
npm run dev
```

Then open [http://localhost:3000](http://localhost:3000).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
