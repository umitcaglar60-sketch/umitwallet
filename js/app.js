// app.js — ana uygulama mantığı
const App = (function(){
  const PASSWORD = "dsku200520072011"; // demo şifre
  const apiNode = "https://api.trongrid.io";
  const tronscanTxApi = "https://apilist.tronscanapi.com/api/transaction";
  const coingecko = "https://api.coingecko.com/api/v3/simple/price?ids=tron,tether,binance-usd,bitcoin&vs_currencies=usd";
  const trc20contracts = {
    USDT: "TXLAQ63Xg1NAzckPwKHvzw7CSEmLMEqcdj",
    BUSD: "TLa2f6VPqDgRE67v1736s7bJ8Ray5wYjU7",
    BTC:  "TXpw8XeWYeTUd4quDskoUqeQPowRh4jY65"
  };

  // state
  let wallets = {};                // {name: address}
  let currentName = null;
  let prices = {};
  let balances = {};               // {TRX:..., USDT:...}
  let useProxy = false;            // eğer CORS çıkarsa true yap ve php/proxy_* çağrıları kullan

  /* ---------- Helperler ---------- */
  function $(id){ return document.getElementById(id); }
  function show(id){ $(id).classList.remove("hidden"); }
  function hide(id){ $(id).classList.add("hidden"); }

  /* ---------- Local wallets yükle: localStorage -> yoksa data/wallets.json ---------- */
  async function loadInitialWallets(){
    const raw = localStorage.getItem("wallets");
    if(raw){
      wallets = JSON.parse(raw);
      return;
    }
    // fallback dosyadan yükle (data/wallets.json)
    try{
      const r = await fetch('data/wallets.json');
      wallets = await r.json();
      localStorage.setItem("wallets", JSON.stringify(wallets));
    }catch(e){
      // defaults
      wallets = {
        "Demo1":"TPY8DNgD3gF7f9tx5MSScXjqZc8U9hUJSr"
      };
      localStorage.setItem("wallets", JSON.stringify(wallets));
    }
  }

  /* ---------- UI: dropdown doldur ---------- */
  function refreshWalletDropdown(){
    const sel = $('walletSelector');
    sel.innerHTML = '';
    for(const name of Object.keys(wallets)){
      const opt = document.createElement('option');
      opt.value = name; opt.textContent = name;
      sel.appendChild(opt);
    }
    if(!currentName) currentName = Object.keys(wallets)[0];
    sel.value = currentName;
  }

  /* ---------- CoinGecko fiyatları ---------- */
  async function loadPrices(){
    try{
      const r = await fetch(coingecko);
      prices = await r.json();
    }catch(e){
      console.error("CoinGecko hata:", e);
      prices = {tron:{usd:0.07},tether:{usd:1}, "binance-usd":{usd:1}, bitcoin:{usd:30000}};
      useProxy = true; // fallback
    }
  }

  /* ---------- TRX ve TRC20 bakiye çekme ---------- */
  async function getTRX(address){
    // doğrudan node
    try{
      const r = await fetch(${apiNode}/v1/accounts/${address});
      const j = await r.json();
      if(j.data && j.data.length>0 && j.data[0].balance !== undefined) return j.data[0].balance/1e6;
      return 0;
    }catch(e){
      console.warn("getTRX doğrudan hata, proxy deneyelim", e);
      useProxy = true;
      return proxyGetTRX(address);
    }
  }
  async function getTRC20(address, contract){
    try{
      // önce tokens endpoint denenebilir (daha güvenilir)
      const r = await fetch(${apiNode}/v1/accounts/${address}/tokens);
      const j = await r.json(); // j bir dizi token objesi
      if(Array.isArray(j) && j.length>0){
        // TRON API: token info includes 'tokenId' or 'tokenName', 'balance', 'decimals'
        for(const t of j){
          if(t && (t.tokenName===contract || t.tokenId===contract || t.tokenId===contract.toLowerCase() || t.contract_address===contract)){
            // farklı api sürümlerinde alanlar değişir, ama deniyoruz:
            if(t.balance !== undefined && t.decimals !== undefined) return t.balance / Math.pow(10, t.decimals);
            if(t.balance !== undefined) return t.balance / 1e6;
          }
        }
      }
      // fallback: transactions trc20 - eski yaklaşımla
      const r2 = await fetch(${apiNode}/v1/accounts/${address}/transactions/trc20?limit=200&contract_address=${contract});
      const j2 = await r2.json();
      if(j2.data && j2.data.length>0 && j2.data[0].value !== undefined) return j2.data[0].value/1e6;
      return 0;
    }catch(e){
      console.warn("getTRC20 doğrudan hata, proxy deneyelim", e);
      useProxy = true;
      return proxyGetTRC20(address, contract);
    }
  }

  /* ---------- Proxy fallback (PHP) ---------- */
  async function proxyGetTRX(address){
    try{
      const r = await fetch(php/proxy_balance.php?address=${encodeURIComponent(address)});
      const j = await r.json();
      if(j.trx !== undefined) return j.trx;
      return 0;
    }catch(e){
      console.error("proxyGetTRX hata", e);
      return 0;
    }
  }
  async function proxyGetTRC20(address, contract){
    try{
      const r = await fetch(php/proxy_balance.php?address=${encodeURIComponent(address)}&contract=${encodeURIComponent(contract)});
      const j = await r.json();
      if(j.tokens && j.tokens[contract]) return j.tokens[contract];
      return 0;
    }catch(e){
      console.error("proxyGetTRC20 hata", e);
      return 0;
    }
  }

  /* ---------- TronScan transaction history ---------- */
  async function loadTransactions(address){
    try{
      const r = await fetch(${tronscanTxApi}?address=${encodeURIComponent(address)}&limit=30);
      const j = await r.json();
      renderTransactions(j.data || []);
    }catch(e){
      console.error("TronScan fetch hata, proxy deneyin", e);
      // fallback proxy
      try{
        const r2 = await fetch(php/proxy_tx.php?address=${encodeURIComponent(address)}&limit=30);
        const j2 = await r2.json();
        renderTransactions(j2.data || []);
      }catch(err){
        $('historyList').innerHTML = "<div class='small'>İşlem geçmişi alınamadı.</div>";
      }
    }
  }

  function renderTransactions(txArr){
    const box = $('historyList'); box.innerHTML = '';
    if(!txArr || txArr.length===0){ box.innerHTML = "<div class='small'>İşlem bulunamadı</div>"; return; }
    for(const tx of txArr){
      const div = document.createElement('div'); div.className='history-entry';
      // tronScan tx objeleri farklı alanlar içerir; güvenli al
      const hash = tx.hash || tx.txHash || (tx.raw_data && tx.raw_data.txID) || '—';
      const time = tx.timestamp ? new Date(tx.timestamp).toLocaleString() : (tx.blockTimeStamp? new Date(tx.blockTimeStamp).toLocaleString() : '—');
      const from = tx.ownerAddress || tx.from || tx.raw_data && tx.raw_data.contract && tx.raw_data.contract[0] && tx.raw_data.contract[0].parameter && tx.raw_data.contract[0].parameter.value.owner_address || '—';
      const to = tx.toAddress || tx.to || '—';
      // amount: bazı tx tiplerinde farklı alan
      let amount = '-';
      if(tx.amount !== undefined) amount = (tx.amount/1e6) + '';
      else if(tx.value !== undefined) amount = (tx.value/1e6)+'';
      div.innerHTML = `<div><b>TxID:</b> ${hash.slice(0,18)}...</div>
                       <div class="small"><b>Tarih:</b> ${time}</div>
                       <div class="small"><b>Gönderen:</b> ${from}</div>
                       <div class="small"><b>Alıcı:</b> ${to}</div>
                       <div class="small"><b>Miktar:</b> ${amount}</div>`;
      box.appendChild(div);
    }
  }

  /* ---------- UI: token list render ---------- */
  function renderTokenList(){
    const container = $('tokenList');
    container.innerHTML = '';
    // TRX
    const trxRow = document.createElement('div'); trxRow.className='token';
    trxRow.innerHTML = <div>TRX</div><div id="ui_trx">${balances.TRX !== undefined ? format(balances.TRX,3) : '—'}</div>;
    container.appendChild(trxRow);
    // TRC20 tokens
    for(const key of Object.keys(trc20contracts)){
      const row = document.createElement('div'); row.className='token';
      row.innerHTML = <div>${key}</div><div id="ui_${key}">${balances[key] !== undefined ? format(balances[key],3) : '—'}</div>;
      container.appendChild(row);
    }

    // güncelle gönder modal selectler
    const sendSel = $('sendToken'); sendSel.innerHTML='';
    const swapFrom = $('swapFrom'); swapFrom.innerHTML=''; const swapTo = $('swapTo'); swapTo.innerHTML='';
    ['TRX', ...Object.keys(trc20contracts)].forEach(t=>{
      const o1 = document.createElement('option'); o1.value=t; o1.text=t; sendSel.appendChild(o1);
      const o2 = document.createElement('option'); o2.value=t; o2.text=t; swapFrom.appendChild(o2);
      const o3 = document.createElement('option'); o3.value=t; o3.text=t; swapTo.appendChild(o3);
    });
  }

  /* ---------- Format helpers ---------- */
  function format(num,dec){
    if(isNaN(num)) return '0.000';
    return Number(num).toLocaleString('en-US', {minimumFractionDigits:dec, maximumFractionDigits:dec});
  }

  /* ---------- Modaller ve simülasyon işlemleri ---------- */
  function openSendModal(){ show('sendModal'); }
  function closeSendModal(){ hide('sendModal'); }
  function openReceiveModal(){ show('receiveModal'); $('receiveAddr').innerText = wallets[currentName]; }
  function closeReceiveModal(){ hide('receiveModal'); }
  function openSwapModal(){ show('swapModal'); }
  function closeSwapModal(){ hide('swapModal'); }

  function addWallet(name, addr){
    wallets[name] = addr;
    localStorage.setItem('wallets', JSON.stringify(wallets));
    currentName = name;
    refreshWalletDropdown();
    loadCurrentWallet();
  }
  function refreshWalletDropdown(){
    refreshWalletDropdownUI();
  }
  function refreshWalletDropdownUI(){
    const sel = $('walletSelector');
    sel.innerHTML=''; for(const name of Object.keys(wallets)){ const o=document.createElement('option'); o.value=name; o.text=name; sel.appendChild(o);}
    if(currentName) sel.value = currentName; else{ currentName = Object.keys(wallets)[0]; sel.value = currentName; }
  }

  async function loadCurrentWallet(){
    const addr = wallets[currentName];
    $('walletName').innerText = currentName;
    // reset balances
    balances = {TRX:0, USDT:0, BUSD:0, BTC:0};
    await loadPrices();
    balances.TRX = await getTRX(addr);
    // trc20
    for(const key of Object.keys(trc20contracts)){
      balances[key] = await getTRC20(addr, trc20contracts[key]);
    }
    // toplam USD hesapla
    let totalUSD = 0;
    totalUSD += (balances.TRX || 0) * (prices.tron ? prices.tron.usd : 0);
    if(prices.tether) totalUSD += (balances.USDT||0) * prices.tether.usd;
    if(prices['binance-usd']) totalUSD += (balances.BUSD||0) * prices['binance-usd'].usd;
    if(prices.bitcoin) totalUSD += (balances.BTC||0) * prices.bitcoin.usd;

    $('walletBalance').innerText = '$' + (totalUSD? totalUSD.toFixed(2): '0.00');
    renderTokenList();
    loadTransactions(addr);
    renderLocalHistoryForWallet(currentName);
  }

  /* ---------- Local simulated history (Gönder/Al/Takas) ---------- */
  function addLocalSimulation(type, token, amount, to){
    const key = 'sim_history';
    const arr = JSON.parse(localStorage.getItem(key) || "[]");
    arr.unshift({wallet:currentName, type, token, amount, to, date:new Date().toLocaleString()});
    localStorage.setItem(key, JSON.stringify(arr));
    renderLocalHistoryForWallet(currentName);
  }
  function renderLocalHistoryForWallet(name){
    const box = $('historyList'); // önce tronscan gerçek verileri yüklüyor, buraya concat yap
    // alttaki kod yalnızca local simulator kayıtlarını da gösterir
    const arr = JSON.parse(localStorage.getItem('sim_history') || "[]").filter(x=>x.wallet===name);
    // Yap: mevcut içeriğin sonuna ekle (üstte TronScan verileri zaten var)
    // Burayı basit tutuyoruz: öncelikle zaten TronScan verileri yüklendi; ek olarak local simleri ekle
    // Clear local-only entries first (we don't know which are TronScan ones) => append after current entries
    for(const s of arr){
      const d = document.createElement('div'); d.className='history-entry';
      d.innerHTML = <div><b>${s.type}</b> ${s.amount} ${s.token} → ${s.to||''}</div><div class="small">${s.date}</div>;
      box.appendChild(d);
    }
  }

  /* ---------- Public API ---------- */
  return {
    init: async function(){
      await loadInitialWallets();
      refreshWalletDropdownUI();
      // bind UI events
      $('walletSelector').addEventListener('change', (e)=>{ currentName = e.target.value; loadCurrentWallet(); });
      $('sendToken').innerHTML = '';
      // show login screen initial
      // nothing more here until login
    },
    login: function(){
      const v = $('passwordInput').value;
      if(v===PASSWORD){
        hide('loginScreen'); show('app'); // show app wrapper
        // init after login
        if(!currentName) currentName = Object.keys(wallets)[0];
        refreshWalletDropdownUI();
        loadCurrentWallet();
      }else alert('Yanlış şifre');
    },
    logout: function(){ show('loginScreen'); hide('app'); $('passwordInput').value=''; },
    addWallet: function(){
      const name = $('walletLabel').value.trim();
      const addr = $('walletAddr').value.trim();
      if(!name || !addr){ alert('İsim ve adres giriniz'); return; }
      addWallet(name, addr);
      $('walletLabel').value=''; $('walletAddr').value='';
    },
    refresh: function(){ loadCurrentWallet(); },
    openSendModal: openSendModal,
    closeSendModal: closeSendModal,
    openReceiveModal: openReceiveModal,
    closeReceiveModal: closeReceiveModal,
    openSwapModal: openSwapModal,
    closeSwapModal: closeSwapModal,
    confirmSend: function(){
      const token = $('sendToken').value;
      const to = $('sendTo').value.trim();
      const amount = parseFloat($('sendAmount').value);
      if(!to || !amount || amount<=0){ alert('Geçerli bilgi gir'); return; }
      // Simülasyon: local history ekle ve bakiye UI'dan düş
      addLocalSimulation('Gönder', token, amount, to);
      // UI güncelle (sadece gösterim)
      balances[token] = Math.max(0, (balances[token]||0) - amount);
      renderTokenList();
      closeSendModal();
      alert('Gönderim simülasyonu kaydedildi');
    },
    confirmSwap: function(){
      const from = $('swapFrom').value;
      const to = $('swapTo').value;
      const amt = parseFloat($('swapAmount').value);
      if(!from || !to || from===to || !amt || amt<=0){ alert('Geçerli seçim yap'); return; }
      // basit sim: from azalt, to arttır (1:1 or price-based could be added)
      balances[from] = Math.max(0, (balances[from]||0) - amt);
      balances[to] = (balances[to]||0) + amt; // simülasyon
      addLocalSimulation('Takas', from+'→'+to, amt, '');
      renderTokenList();
      closeSwapModal();
      alert('Takas simülasyonu yapıldı');
    }
  };
})();

// init
App.init();