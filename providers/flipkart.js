// Flipkart Affiliate API: affiliate.flipkart.com > API > API Token
const e = process.env;
exports.name = "Flipkart";
exports.enabled = () => Boolean(e.FLIPKART_AFFILIATE_ID && e.FLIPKART_AFFILIATE_TOKEN);

exports.search = async q => {
  const res = await fetch(`https://affiliate-api.flipkart.net/affiliate/1.0/search.json?query=${encodeURIComponent(q)}&resultCount=10`, {
    headers: { "Fk-Affiliate-Id": e.FLIPKART_AFFILIATE_ID, "Fk-Affiliate-Token": e.FLIPKART_AFFILIATE_TOKEN }
  });
  if (!res.ok) throw new Error("Flipkart API " + res.status);
  return ((await res.json()).productInfoList || []).map(x => {
    const b = x.productBaseInfoV1 || x.productBaseInfo || {};
    const a = b.productAttributes || b;
    return {
      title: a.title, store: "Flipkart", url: a.productUrl,
      image: a.imageUrls?.["400x400"] || Object.values(a.imageUrls || {})[0],
      price: a.flipkartSellingPrice?.amount ?? a.sellingPrice?.amount, mrp: a.maximumRetailPrice?.amount
    };
  });
};
