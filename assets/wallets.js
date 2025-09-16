async function fetchWalletData(name, address) {
  try {
    // 1) TRX bakiyesi
    const balanceRes = await fetch(`https://apilist.tronscanapi.com/api/account?address=${address}`);
    const balanceData = await balanceRes.json();
    const trxBalance = (balanceData.balance || 0) / 1e6; 

    // 2) Token bakiyeleri
    const tokensRes = await fetch(`https://apilist.tronscanapi.com/api/account/tokens?address=${address}`);
    const tokensData = await tokensRes.json();

    return {
      name,
      address,
      balance: trxBalance.toFixed(2) + " TRX",
      tokens: tokensData.data.map(t => ({
        name: t.tokenName,
        symbol: t.tokenAbbr,
        balance: t.balance / Math.pow(10, t.tokenDecimal || 6),
        price: t.tokenPriceInTrx || null
      }))
    };
  } catch (err) {
    console.error("API Hatası:", err);
    return null;
  }
}

window.wallets = [];

// wallets.json içinden yükleme
async function loadWallets() {
  try {
    const res = await fetch("assets/wallets.json");
    const jsonWallets = await res.json();

    // Hepsini sırayla Tronscan’dan çek
    for (const w of jsonWallets) {
      const walletData = await fetchWalletData(w.name, w.address);
      if (walletData) {
        window.wallets.push(walletData);
      }
    }

    // İlk cüzdanı ekrana bas
    if (window.wallets.length > 0) {
      updateWalletDisplay(0);
    }
  } catch (err) {
    console.error("Cüzdan listesi yüklenemedi:", err);
  }
}

// Başlat
loadWallets();