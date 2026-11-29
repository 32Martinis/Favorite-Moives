import { NextResponse } from "next/server";

const discoveryTerms = ["the", "love", "star", "man", "night", "day", "life", "world", "time", "last", "new", "black", "blue", "one", "home"];

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const query = params.get("q")?.trim();
  const imdbID = params.get("id")?.trim();
  const ids = params.get("ids")?.split(",").map((id) => id.trim()).filter(Boolean);
  const isDiscover = params.get("discover") === "1";
  const cursor = Math.max(0, Number.parseInt(params.get("cursor") || "0", 10) || 0);
  const page = Math.min(100, Math.max(1, Number.parseInt(params.get("page") || "1", 10) || 1));
  const termIndex = Math.floor(cursor / 100) % discoveryTerms.length;
  const discoveryPage = (cursor % 100) + 1;
  const searchTerm = isDiscover ? discoveryTerms[termIndex] : query;

  if (!query && !imdbID && !ids?.length && !isDiscover) return NextResponse.json({ Search: [] });
  if (isDiscover && !searchTerm) return NextResponse.json({ Search: [], hasMore: false });

  const apiKey = process.env.OMDB_API_KEY;
  if (!apiKey) return NextResponse.json({ error: "เพิ่ม OMDB_API_KEY ในไฟล์ .env.local เพื่อเปิดใช้การค้นหาหนังและโปสเตอร์" }, { status: 503 });

  try {
    const fetchDetails = async (imdbID: string) => {
      const detailUrl = new URL("https://www.omdbapi.com/");
      detailUrl.searchParams.set("apikey", apiKey);
      detailUrl.searchParams.set("i", imdbID);
      detailUrl.searchParams.set("plot", "short");
      const response = await fetch(detailUrl, { next: { revalidate: 86400 } });
      const data = await response.json();
      if (data.Error?.toLowerCase().includes("invalid api key")) throw new Error("OMDb API key ไม่ถูกต้อง ตรวจสอบค่าในไฟล์ .env.local");
      return response.ok && data.Response === "True" ? data : null;
    };

    if (imdbID) {
      const Movie = await fetchDetails(imdbID);
      if (!Movie) return NextResponse.json({ error: "ไม่พบข้อมูลหนังเรื่องนี้" }, { status: 404 });
      return NextResponse.json({ Movie });
    }

    if (ids?.length) {
      const results = await Promise.all(ids.slice(0, 10).map((id) => fetchDetails(id).catch((error) => {
        if (error instanceof Error && error.message.includes("OMDb API key")) throw error;
        return null;
      })));
      const Search = results.filter(Boolean);
      if (!Search.length) return NextResponse.json({ error: "ยังโหลดข้อมูลหนังไม่ได้ ตรวจสอบ OMDB_API_KEY แล้วลองใหม่" }, { status: 502 });
      return NextResponse.json({ Search });
    }

    if (!searchTerm) return NextResponse.json({ Search: [] });
    const searchUrl = new URL("https://www.omdbapi.com/");
    searchUrl.searchParams.set("apikey", apiKey);
    searchUrl.searchParams.set("s", searchTerm);
    searchUrl.searchParams.set("type", "movie");
    searchUrl.searchParams.set("page", String(isDiscover ? discoveryPage : page));
    const response = await fetch(searchUrl, { next: { revalidate: 3600 } });
    if (!response.ok) return NextResponse.json({ error: "แหล่งข้อมูลหนังไม่พร้อมใช้งานชั่วคราว" }, { status: 502 });
    const result = await response.json();
    if (result.Error?.toLowerCase().includes("invalid api key")) return NextResponse.json({ error: "OMDb API key ไม่ถูกต้อง ตรวจสอบค่าในไฟล์ .env.local" }, { status: 502 });
    const results = result.Response === "True" ? result.Search || [] : [];
    const Search = await Promise.all(results.map(async (movie: { imdbID: string }) => await fetchDetails(movie.imdbID).catch((error) => {
      if (error instanceof Error && error.message.includes("OMDb API key")) throw error;
      return null;
    }) || movie));

    if (isDiscover) {
      const totalResults = Number(result.totalResults || 0);
      const pagesForTerm = Math.min(100, Math.ceil(totalResults / 10));
      const hasMoreInTerm = results.length > 0 && discoveryPage < pagesForTerm;
      return NextResponse.json({
        Search,
        hasMore: true,
        nextCursor: hasMoreInTerm ? cursor + 1 : ((termIndex + 1) % discoveryTerms.length) * 100,
      });
    }

    const totalResults = Number(result.totalResults || 0);
    return NextResponse.json({ Search, totalResults, hasMore: results.length > 0 && page < 100 && totalResults > page * 10 });
  } catch (error) {
    const message = error instanceof Error && error.message.includes("OMDb API key")
      ? error.message
      : "เชื่อมต่อแหล่งข้อมูลหนังไม่สำเร็จ ลองใหม่อีกครั้งนะ";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
