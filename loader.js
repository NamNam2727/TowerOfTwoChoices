// loader.js - GitHub Pages側に置く。index.htmlからはこのファイルだけを読む。
(function () {
  // 自分自身のURLからベースURLを求めるので、リポジトリ名をここに書かなくてよい
  const baseURL = document.currentScript.src.replace(/[^/]*$/, '');

  // 読み込む順に並べる。外部CDNはそのままURLで書く
  const coreScripts = [
    // 'https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js',
    'game.js',
  ];
  const styles = [
    // 'style.css',
  ];

  styles.forEach(function (href) {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = baseURL + href;
    document.head.appendChild(link);
  });

  function loadScript(src) {
    return new Promise(function (resolve, reject) {
      const script = document.createElement('script');
      script.src = src.startsWith('http') ? src : baseURL + src + '?v=' + Date.now();
      script.onload = resolve;
      script.onerror = function () { reject(new Error('Failed to load: ' + src)); };
      document.head.appendChild(script);
    });
  }

  async function init() {
    try {
      for (const src of coreScripts) await loadScript(src);
      if (typeof window.startGame === 'function') window.startGame();
    } catch (e) {
      console.error(e);
      // エラー表示も上部GRAVITY UI（812px以上で98px、未満で74px）の下に出す
      var top = (window.innerHeight >= 812 ? 98 : 74) + 20;
      document.getElementById('app').innerHTML =
        '<p style="color:red;text-align:center;margin-top:' + top + 'px">ゲームの読み込みに失敗しました。</p>';
    }
  }

  init();
})();
