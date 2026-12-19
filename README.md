# Tower of Two Choices（二択の塔）

GRAVITY向けシングルプレイゲーム。GraNotes形式。

## ファイル
- `index.html` … GRAVITY側に載せる最軽量HTML。GitHubリポジトリ名は `TowerOfTwoChoices`。
- `loader.js` … GitHub Pages側。game.jsを読み込んで `window.startGame()` を呼ぶ。
- `game.js` … ゲーム本体。GitHub Pages側に置く。
- `preview.html` … ローカル確認用（game.jsを埋め込んだ単体版）。GRAVITYには載せない。

## 手順
1. GitHubに英数字名のリポジトリを作り、`loader.js` と `game.js` を置く。
2. GitHub Pagesを有効化する。
3. `index.html` のリポジトリ名を合わせて、GRAVITY側に載せる。
4. サムネイルはGIFで用意する（未作成）。

## 仕様メモ
- スコアは到達階層。ゲームオーバー時に親へ `postMessage({type:'gameOver', score}, '*')` を1プレイにつき1回送信。
- 上部GRAVITY UI回避：画面高さ812px以上で98px、未満で74px。
