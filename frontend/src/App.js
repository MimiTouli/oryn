import { useState, useEffect } from "react";

const API_BASE = "http://localhost:8000";
const SUGGESTIONS = ["Ukraine", "NATO", "Gaza", "Cyberattaque", "Chine", "Russie", "Iran"];

function useWikipedia(query) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!query) { setData(null); return; }
    setLoading(true);
    setData(null);

    const run = async () => {
      try {
        const searchRes = await fetch(
          `https://fr.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(query)}&format=json&origin=*&srlimit=1`
        );
        const searchData = await searchRes.json();
        const title = searchData?.query?.search?.[0]?.title;
        if (!title) { setLoading(false); return; }

        const [summaryRes, imgListRes] = await Promise.all([
          fetch(`https://fr.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title)}`),
          fetch(`https://fr.wikipedia.org/w/api.php?action=query&titles=${encodeURIComponent(title)}&prop=images&imlimit=20&format=json&origin=*`)
        ]);

        const summary = await summaryRes.json();
        const imgListData = await imgListRes.json();
        const pages = imgListData?.query?.pages || {};
        const pageId = Object.keys(pages)[0];
        const rawImages = pages?.[pageId]?.images || [];

        const validTitles = rawImages
          .map(i => i.title)
          .filter(t => t.match(/\.(jpg|jpeg|png|webp)/i) && !t.toLowerCase().match(/(flag|logo|icon|map|blank|edit|stub)/));

        let photos = [];
        if (validTitles.length > 0) {
          const titleStr = validTitles.slice(0, 6).join("|");
          const infoRes = await fetch(
            `https://fr.wikipedia.org/w/api.php?action=query&titles=${encodeURIComponent(titleStr)}&prop=imageinfo&iiprop=url|extmetadata&iiextmetadatafilter=ImageDescription|Artist&format=json&origin=*`
          );
          const infoData = await infoRes.json();
          const infoPages = infoData?.query?.pages || {};
          photos = Object.values(infoPages)
            .map(p => ({
              url: p?.imageinfo?.[0]?.url,
              caption: p?.imageinfo?.[0]?.extmetadata?.ImageDescription?.value?.replace(/<[^>]+>/g, "").slice(0, 120) || p.title?.replace("File:", "").replace(/\.[^.]+$/, "") || "",
            }))
            .filter(p => p.url && !p.url.match(/\.svg$/i));
        }

        if (summary.thumbnail?.source && !photos.find(p => p.url === summary.thumbnail.source)) {
          photos = [{ url: summary.thumbnail.source, caption: summary.title }, ...photos];
        }

        setData({
          title: summary.title,
          extract: summary.extract,
          photos: photos.slice(0, 6),
          url: summary.content_urls?.desktop?.page,
        });
      } catch (e) {
        console.error(e);
      } finally {
        setLoading(false);
      }
    };
    run();
  }, [query]);

  return { data, loading };
}

function PhotoGrid({ photos }) {
  const [lightbox, setLightbox] = useState(null);
  if (!photos?.length) return null;

  return (
    <>
      <div style={{ display: "grid", gridTemplateColumns: photos.length === 1 ? "1fr" : "1fr 1fr", gap: 2 }}>
        {photos.slice(0, 4).map((photo, i) => (
          <div key={i} onClick={() => setLightbox(photo)} style={{
            position: "relative", cursor: "zoom-in", overflow: "hidden",
            gridColumn: i === 0 && photos.length >= 3 ? "1 / -1" : undefined,
            height: i === 0 && photos.length >= 3 ? 180 : 110,
          }}>
            <img src={photo.url} alt={photo.caption} style={{ width: "100%", height: "100%", objectFit: "cover", display: "block", transition: "transform 0.3s" }}
              onMouseEnter={e => e.target.style.transform = "scale(1.04)"}
              onMouseLeave={e => e.target.style.transform = "scale(1)"}
              onError={e => e.target.closest("div").style.display = "none"}
            />
            {photo.caption && (
              <div style={{ position: "absolute", bottom: 0, left: 0, right: 0, background: "linear-gradient(transparent, rgba(0,0,0,0.65))", padding: "16px 8px 6px", fontSize: 10, color: "white", lineHeight: 1.3 }}>
                {photo.caption.slice(0, 60)}{photo.caption.length > 60 ? "..." : ""}
              </div>
            )}
          </div>
        ))}
      </div>

      {lightbox && (
        <div onClick={() => setLightbox(null)} style={{
          position: "fixed", inset: 0, background: "rgba(0,0,0,0.88)", zIndex: 1000,
          display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center",
          padding: 32, cursor: "zoom-out",
        }}>
          <img src={lightbox.url} alt={lightbox.caption} style={{ maxWidth: "90vw", maxHeight: "75vh", objectFit: "contain", borderRadius: 4 }} />
          {lightbox.caption && (
            <div style={{ color: "rgba(255,255,255,0.75)", fontSize: 13, marginTop: 14, maxWidth: 560, textAlign: "center", lineHeight: 1.6 }}>
              {lightbox.caption}
            </div>
          )}
          <div style={{ color: "rgba(255,255,255,0.3)", fontSize: 11, marginTop: 10 }}>Cliquer pour fermer</div>
        </div>
      )}
    </>
  );
}

function ContextPanel({ query, resultCount }) {
  const { data, loading } = useWikipedia(query);

  if (!query) return (
    <div style={{ padding: "48px 24px", textAlign: "center", color: "#c7c7c7" }}>
      <div style={{ fontSize: 36, opacity: 0.2, fontFamily: "Georgia, serif", fontWeight: 700, marginBottom: 12 }}>◎</div>
      <div style={{ fontSize: 13, lineHeight: 1.8, color: "#999" }}>Le contexte et les images<br />du sujet analysé<br />apparaîtront ici.</div>
    </div>
  );

  if (loading) return (
    <div style={{ padding: "32px 24px", color: "#999", fontSize: 13 }}>
      <div style={{ width: 18, height: 18, border: "2px solid #eee", borderTopColor: "#333", borderRadius: "50%", animation: "spin 0.7s linear infinite", marginBottom: 10 }} />
      Chargement...
    </div>
  );

  if (!data) return (
    <div style={{ padding: "24px", fontSize: 13, color: "#999" }}>Aucun contexte trouvé pour ce sujet.</div>
  );

  return (
    <div style={{ animation: "fadeIn 0.35s ease" }}>
      <PhotoGrid photos={data.photos} />
      <div style={{ padding: "20px 22px 32px" }}>
        <div style={{ fontSize: 10, letterSpacing: 3, color: "#aaa", textTransform: "uppercase", marginBottom: 6 }}>Contexte</div>
        <div style={{ fontSize: 19, fontWeight: 700, color: "#111", fontFamily: "Georgia, serif", lineHeight: 1.25, marginBottom: 14 }}>{data.title}</div>
        <div style={{ fontSize: 13, color: "#555", lineHeight: 1.8, marginBottom: 18 }}>
          {data.extract?.slice(0, 500)}{data.extract?.length > 500 ? "..." : ""}
        </div>
        {resultCount > 0 && (
          <div style={{ fontSize: 12, color: "#aaa", paddingTop: 14, borderTop: "1px solid #f0f0f0" }}>
            {resultCount} sources analysées
          </div>
        )}
      </div>
    </div>
  );
}

const SOURCE_COLORS = {
  "Reddit": "#ff4500",
  "r/": "#ff4500",
  "Le Monde": "#1a1a6e",
  "Reuters": "#ff8000",
  "BBC": "#bb1919",
  "Google News": "#4285f4",
};

function getSourceColor(source) {
  for (const [key, color] of Object.entries(SOURCE_COLORS)) {
    if (source.includes(key)) return color;
  }
  return "#6b7280";
}

function ArticleCard({ item, index }) {
  return (
    <a href={item.url && item.url !== "#" ? item.url : undefined} target="_blank" rel="noreferrer"
      style={{ textDecoration: "none", display: "block" }}>
      <div style={{
        padding: "16px 0",
        borderBottom: "1px solid #f0f0f0",
        transition: "padding-left 0.2s",
        animation: "fadeIn 0.3s ease both",
        animationDelay: `${Math.min(index * 0.03, 0.3)}s`,
      }}
        onMouseEnter={e => e.currentTarget.style.paddingLeft = "6px"}
        onMouseLeave={e => e.currentTarget.style.paddingLeft = "0"}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 7 }}>
          <span style={{ fontSize: 10, fontWeight: 700, letterSpacing: 1, textTransform: "uppercase", color: getSourceColor(item.source) }}>
            {item.source}
          </span>
          <span style={{ color: "#ddd" }}>·</span>
          <span style={{ fontSize: 11, color: "#aaa" }}>{item.time}</span>
          {item.category && (
            <>
              <span style={{ color: "#ddd" }}>·</span>
              <span style={{ fontSize: 10, letterSpacing: 1, textTransform: "uppercase", color: "#aaa" }}>{item.category}</span>
            </>
          )}
        </div>
        <div style={{ fontSize: 15, color: "#111", lineHeight: 1.6, fontFamily: "Georgia, 'Times New Roman', serif" }}>
          {item.text}
        </div>
        {item.score > 0 && (
          <div style={{ marginTop: 5, fontSize: 11, color: "#bbb" }}>↑ {item.score.toLocaleString()} votes</div>
        )}
      </div>
    </a>
  );
}

export default function Oryn() {
  const [query, setQuery] = useState("");
  const [submitted, setSubmitted] = useState("");
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const [error, setError] = useState(null);
  const [filter, setFilter] = useState("Tous");
  const [backendOk, setBackendOk] = useState(null);

  useEffect(() => {
    fetch(`${API_BASE}/`).then(() => setBackendOk(true)).catch(() => setBackendOk(false));
  }, []);

  const handleSearch = async (q) => {
    const sq = (q || query).trim();
    if (!sq) return;
    setQuery(sq);
    setSubmitted(sq);
    setLoading(true);
    setError(null);
    setFilter("Tous");
    setResults([]);

    try {
      const res = await fetch(`${API_BASE}/api/feed?query=${encodeURIComponent(sq)}`);
      const data = await res.json();
      setResults(Array.isArray(data) ? data : []);
    } catch {
      setError("Backend non connecté — lance : python -m uvicorn main:app --reload");
    } finally {
      setLoading(false);
      setSearched(true);
    }
  };

  const categories = ["Tous", ...new Set(results.map(r => r.category).filter(Boolean))];
  const filtered = filter === "Tous" ? results : results.filter(r => r.category === filter);

  return (
    <div style={{ minHeight: "100vh", background: "#fff", fontFamily: "'Inter', 'Segoe UI', sans-serif", color: "#111" }}>
      <style>{`
        @keyframes fadeIn { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: translateY(0); } }
        @keyframes spin { to { transform: rotate(360deg); } }
        * { box-sizing: border-box; margin: 0; padding: 0; }
        ::placeholder { color: #bbb; }
        ::-webkit-scrollbar { width: 3px; }
        ::-webkit-scrollbar-thumb { background: #e5e5e5; border-radius: 4px; }
      `}</style>

      {/* HEADER */}
      <header style={{ borderBottom: "2.5px solid #111", padding: "0 36px", position: "sticky", top: 0, background: "white", zIndex: 50 }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", height: 54 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
            <span style={{ fontSize: 23, fontWeight: 800, letterSpacing: -1, fontFamily: "Georgia, serif", lineHeight: 1 }}>ORYN</span>
            <span style={{ fontSize: 9, letterSpacing: 3.5, color: "#aaa", borderLeft: "1px solid #e5e5e5", paddingLeft: 16 }}>VEILLE GÉOPOLITIQUE</span>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <div style={{ width: 6, height: 6, borderRadius: "50%", background: backendOk === true ? "#22c55e" : backendOk === false ? "#ef4444" : "#f59e0b" }} />
            <span style={{ fontSize: 10, color: "#bbb", letterSpacing: 0.5 }}>
              {backendOk === true ? "API en ligne" : backendOk === false ? "API hors ligne" : "..."}
            </span>
          </div>
        </div>
      </header>

      {/* SEARCH */}
      <div style={{ borderBottom: "1px solid #ebebeb", padding: "14px 36px 12px", background: "#fdfdfd" }}>
        <div style={{ display: "flex", gap: 8, marginBottom: 10, maxWidth: 720 }}>
          <input
            value={query}
            onChange={e => setQuery(e.target.value)}
            onKeyDown={e => e.key === "Enter" && handleSearch()}
            placeholder="Rechercher un sujet — Ukraine, NATO, Gaza, Chine..."
            style={{ flex: 1, border: "1.5px solid #ddd", borderRadius: 7, padding: "10px 15px", fontSize: 14, outline: "none", fontFamily: "inherit", color: "#111", background: "white", transition: "border-color 0.2s" }}
            onFocus={e => e.target.style.borderColor = "#111"}
            onBlur={e => e.target.style.borderColor = "#ddd"}
          />
          <button onClick={() => handleSearch()} disabled={loading} style={{ background: "#111", border: "none", borderRadius: 7, padding: "10px 24px", color: "white", fontSize: 13, fontWeight: 600, cursor: loading ? "not-allowed" : "pointer", fontFamily: "inherit", opacity: loading ? 0.5 : 1, transition: "opacity 0.2s, transform 0.1s" }}
            onMouseDown={e => e.currentTarget.style.transform = "scale(0.97)"}
            onMouseUp={e => e.currentTarget.style.transform = "scale(1)"}
          >
            {loading ? "..." : "Analyser →"}
          </button>
        </div>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
          <span style={{ fontSize: 10, color: "#bbb", letterSpacing: 1 }}>TENDANCES</span>
          {SUGGESTIONS.map((s, i) => (
            <button key={i} onClick={() => handleSearch(s)} style={{
              fontSize: 11, padding: "3px 11px", border: `1px solid ${submitted === s ? "#111" : "#e5e5e5"}`,
              borderRadius: 20, background: submitted === s ? "#111" : "white",
              color: submitted === s ? "white" : "#888",
              cursor: "pointer", fontFamily: "inherit", transition: "all 0.15s",
            }}
              onMouseEnter={e => { if (submitted !== s) { e.currentTarget.style.borderColor = "#888"; e.currentTarget.style.color = "#333"; }}}
              onMouseLeave={e => { if (submitted !== s) { e.currentTarget.style.borderColor = "#e5e5e5"; e.currentTarget.style.color = "#888"; }}}
            >{s}</button>
          ))}
        </div>
      </div>

      {/* LAYOUT */}
      <div style={{ display: "grid", gridTemplateColumns: "290px 1fr", minHeight: "calc(100vh - 118px)" }}>

        {/* GAUCHE */}
        <aside style={{ borderRight: "1px solid #ebebeb", overflowY: "auto", background: "#fafafa" }}>
          <ContextPanel query={submitted} resultCount={results.length} />
        </aside>

        {/* DROITE */}
        <main style={{ padding: "24px 36px", overflowY: "auto" }}>
          {!searched && !loading && (
            <div style={{ padding: "80px 0", textAlign: "center" }}>
              <div style={{ fontSize: 72, fontWeight: 800, fontFamily: "Georgia, serif", letterSpacing: -3, color: "#f0f0f0", marginBottom: 14 }}>ORYN</div>
              <div style={{ fontSize: 14, color: "#bbb" }}>Tape un sujet pour analyser ce qui se dit dans le monde</div>
            </div>
          )}

          {loading && (
            <div style={{ padding: "80px 0", textAlign: "center", color: "#bbb" }}>
              <div style={{ width: 26, height: 26, border: "2px solid #eee", borderTopColor: "#111", borderRadius: "50%", animation: "spin 0.7s linear infinite", margin: "0 auto 12px" }} />
              <div style={{ fontSize: 13 }}>Analyse en cours...</div>
            </div>
          )}

          {error && (
            <div style={{ background: "#fff5f5", border: "1px solid #ffd5d5", borderRadius: 7, padding: "12px 16px", color: "#cc0000", fontSize: 13, marginBottom: 20 }}>⚠ {error}</div>
          )}

          {searched && !loading && results.length > 0 && (
            <>
              {categories.length > 2 && (
                <div style={{ display: "flex", gap: 5, marginBottom: 18, flexWrap: "wrap" }}>
                  {categories.map(cat => (
                    <button key={cat} onClick={() => setFilter(cat)} style={{
                      fontSize: 11, padding: "3px 12px",
                      border: `1.5px solid ${filter === cat ? "#111" : "#e5e5e5"}`,
                      borderRadius: 20, background: filter === cat ? "#111" : "white",
                      color: filter === cat ? "white" : "#888",
                      cursor: "pointer", fontFamily: "inherit", fontWeight: filter === cat ? 600 : 400, transition: "all 0.15s",
                    }}>
                      {cat} <span style={{ opacity: 0.5 }}>({cat === "Tous" ? results.length : results.filter(r => r.category === cat).length})</span>
                    </button>
                  ))}
                </div>
              )}
              <div style={{ fontSize: 10, color: "#bbb", letterSpacing: 1.5, textTransform: "uppercase", marginBottom: 4, paddingBottom: 12, borderBottom: "1px solid #f0f0f0" }}>
                {filtered.length} résultats — Reddit · Google News · Presse internationale
              </div>
              {filtered.map((item, i) => <ArticleCard key={item.id || i} item={item} index={i} />)}
            </>
          )}

          {searched && !loading && results.length === 0 && !error && (
            <div style={{ padding: "80px 0", textAlign: "center", color: "#bbb" }}>
              <div style={{ fontSize: 15, marginBottom: 8 }}>Aucun résultat pour « {submitted} »</div>
              <div style={{ fontSize: 12 }}>Essaie un autre mot-clé</div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}