// Multi-store search (Myntra, Croma, Amazon.in, Flipkart... whatever Google Shopping lists) via SerpApi
exports.name = "GoogleShopping";
exports.enabled = () => Boolean(process.env.SERPAPI_KEY);

exports.search = async q => {
  const res = await fetch(`https://serpapi.com/search.json?engine=google_shopping&q=${encodeURIComponent(q)}&gl=in&hl=en&google_domain=google.co.in&api_key=${process.env.SERPAPI_KEY}`);
  if (!res.ok) throw new Error("SerpApi " + res.status);
  return ((await res.json()).shopping_results || []).map(r => ({
    title: r.title, store: r.source, url: r.link || r.product_link, image: r.thumbnail,
    price: r.extracted_price, mrp: r.extracted_old_price, rating: r.rating, reviews: r.reviews, delivery: r.delivery
  }));
};
