// game.js - Tower of Two Choices（二択の塔 / GRAVITY向けシングルプレイ）
// GRAVITY側 index.html -> loader.js -> このファイル -> window.startGame()
(function () {
  'use strict';

  // --- 上部GRAVITY UIとの被り回避（812px以上で98px、未満で74px） ---
  function topExclusionHeight() { return window.innerHeight >= 812 ? 98 : 74; }
  function adjustLayout() {
    document.documentElement.style.setProperty('--exclusion-height', topExclusionHeight() + 'px');
  }
  window.addEventListener('resize', adjustLayout);
  adjustLayout();

  // --- ランキング用スコア送信（1プレイにつき1回だけ） ---
  let scoreSent = false;
  function reportScore(score) {
    if (scoreSent) return;
    scoreSent = true;
    if (window.parent && window.parent !== window) {
      window.parent.postMessage({ type: 'gameOver', score: Math.floor(score) }, '*');
    }
  }

  // --- ピンチズーム防止（ボタン操作のためダブルタップはCSSのtouch-actionで防ぐ） ---
  document.addEventListener('touchstart', function (e) {
    if (e.touches.length > 1) e.preventDefault();
  }, { passive: false });

  // ================= データ =================
  const STAT_KEYS = ['hp', 'atk', 'matk', 'def', 'mdef', 'spd'];
  const STAT_LABEL = { hp: '体力', atk: '攻撃力', matk: '魔法攻撃力', def: '防御力', mdef: '魔法防御力', spd: '速度' };
  const STAT_SHORT = { hp: '体力', atk: '攻撃', matk: '魔攻', def: '防御', mdef: '魔防', spd: '速度' };
  const RARITY = {
    N:  { label: 'N',  price: 60,  color: '#b8c4ce' },
    R:  { label: 'R',  price: 130, color: '#57b6ff' },
    SR: { label: 'SR', price: 240, color: '#c792ff' },
    UR: { label: 'UR', price: 400, color: '#ffd34d' }
  };

  // kind: phys=物理 / magic=魔法。multは%表記。effectsは戦闘中だけの%増減。
  const SKILLS = {
    normal:    { name: '通常攻撃', rarity: 'N', kind: 'phys', mult: 100 },
    slash:     { name: '斬撃', rarity: 'N', kind: 'phys', mult: 135 },
    double:    { name: '二連撃', rarity: 'N', kind: 'phys', mult: 75, hits: 2 },
    fire:      { name: 'ファイア', rarity: 'N', kind: 'magic', mult: 135 },
    ice:       { name: 'アイス', rarity: 'N', kind: 'magic', mult: 110, effects: [{ target: 'foe', stat: 'spd', pct: -15 }] },
    heal_s:    { name: '小回復', rarity: 'N', healPct: 25 },
    focus:     { name: '集中', rarity: 'N', effects: [{ target: 'self', stat: 'atk', pct: 20 }] },
    meditate:  { name: '瞑想', rarity: 'N', effects: [{ target: 'self', stat: 'matk', pct: 20 }] },
    guard:     { name: '防御態勢', rarity: 'N', effects: [{ target: 'self', stat: 'def', pct: 25 }, { target: 'self', stat: 'mdef', pct: 25 }] },
    poison:    { name: 'ポイズン', rarity: 'N', kind: 'magic', mult: 85, effects: [{ target: 'foe', stat: 'mdef', pct: -20 }] },

    heavy:     { name: '重撃', rarity: 'R', kind: 'phys', mult: 185 },
    triple:    { name: '三連撃', rarity: 'R', kind: 'phys', mult: 65, hits: 3 },
    thunder:   { name: 'サンダー', rarity: 'R', kind: 'magic', mult: 175 },
    drain:     { name: '吸血斬', rarity: 'R', kind: 'phys', mult: 125, drainPct: 50 },
    heal_m:    { name: '中回復', rarity: 'R', healPct: 45 },
    rage:      { name: '怒り', rarity: 'R', once: true, effects: [{ target: 'self', stat: 'atk', pct: 45 }, { target: 'self', stat: 'matk', pct: 45 }] },
    weaken:    { name: '弱体化', rarity: 'R', effects: [{ target: 'foe', stat: 'atk', pct: -20 }, { target: 'foe', stat: 'matk', pct: -20 }, { target: 'foe', stat: 'def', pct: -20 }, { target: 'foe', stat: 'mdef', pct: -20 }, { target: 'foe', stat: 'spd', pct: -20 }] },
    slow:      { name: 'スロウ', rarity: 'R', kind: 'magic', mult: 70, effects: [{ target: 'foe', stat: 'spd', pct: -30 }] },
    haste:     { name: '加速', rarity: 'R', effects: [{ target: 'self', stat: 'spd', pct: 30 }] },

    meteor:    { name: 'メテオ', rarity: 'SR', kind: 'magic', mult: 270, once: true },
    berserk:   { name: '乱撃', rarity: 'SR', kind: 'phys', mult: 95, hits: 4 },
    holy:      { name: 'ホーリー', rarity: 'SR', kind: 'magic', mult: 155, healPct: 20 },
    execute:   { name: '処刑斬', rarity: 'SR', kind: 'phys', mult: 235 },
    barrier:   { name: '結界', rarity: 'SR', once: true, effects: [{ target: 'self', stat: 'def', pct: 50 }, { target: 'self', stat: 'mdef', pct: 50 }] },
    heal_l:    { name: '大回復', rarity: 'SR', healPct: 70, once: true },
    curse:     { name: '呪縛', rarity: 'SR', kind: 'magic', mult: 120, effects: [{ target: 'foe', stat: 'def', pct: -30 }, { target: 'foe', stat: 'mdef', pct: -30 }] },

    dragon:    { name: '竜牙斬', rarity: 'UR', kind: 'phys', mult: 360, once: true },
    supernova: { name: '超新星', rarity: 'UR', kind: 'magic', mult: 390, once: true },
    phoenix:   { name: '不死鳥の加護', rarity: 'UR', healPct: 100, once: true, overheal: true },
    infinity:  { name: '無限連撃', rarity: 'UR', kind: 'phys', mult: 125, hits: 5, once: true },
    timewarp:  { name: '時の加速', rarity: 'UR', once: true, effects: [{ target: 'self', stat: 'spd', pct: 60 }, { target: 'self', stat: 'atk', pct: 25 }, { target: 'self', stat: 'matk', pct: 25 }] },

    // ---- ユニークスキル（そのモンスターしか保有しない。ショップ・イベント・鍛冶屋には出ない） ----
    u_slime:    { name: 'スライムプレス', rarity: 'R', unique: true, kind: 'phys', mult: 130, regen: { pct: 3, turns: 2 }, effects: [{ target: 'self', stat: 'def', pct: 10 }, { target: 'self', stat: 'mdef', pct: 10 }] },
    u_goblin:   { name: 'ゴブリンダガー', rarity: 'R', unique: true, kind: 'phys', mult: 85, hits: 2, effects: [{ target: 'self', stat: 'spd', pct: 20 }] },
    u_bat:      { name: '超音波', rarity: 'R', unique: true, kind: 'magic', mult: 110, effects: [{ target: 'foe', stat: 'spd', pct: -20 }, { target: 'foe', stat: 'atk', pct: -15 }, { target: 'foe', stat: 'matk', pct: -15 }] },
    u_mush:     { name: '毒胞子', rarity: 'R', unique: true, kind: 'magic', mult: 100, dot: { pct: 3, turns: 3 }, effects: [{ target: 'foe', stat: 'def', pct: -10 }, { target: 'foe', stat: 'mdef', pct: -10 }] },
    u_skeleton: { name: '骨の雨', rarity: 'R', unique: true, kind: 'phys', mult: 70, hits: 3, effects: [{ target: 'foe', stat: 'def', pct: -10 }] },
    u_mage:     { name: '闇の渦', rarity: 'SR', unique: true, kind: 'magic', mult: 150, effects: [{ target: 'foe', stat: 'matk', pct: -20 }, { target: 'foe', stat: 'mdef', pct: -15 }] },
    u_orc:      { name: 'オークスマッシュ', rarity: 'SR', unique: true, kind: 'phys', mult: 210, recoilPct: 10 },
    u_golem:    { name: '大地の一撃', rarity: 'SR', unique: true, kind: 'phys', mult: 170, invuln: 1 },
    u_vampire:  { name: '夜の抱擁', rarity: 'SR', unique: true, kind: 'magic', mult: 150, drainPct: 60 },
    u_chimera:  { name: '三獣咆哮', rarity: 'SR', unique: true, kind: 'phys', mult: 110, hits: 3 },
    u_lich:     { name: '死の宣告', rarity: 'SR', unique: true, kind: 'magic', mult: 150, dot: { pct: 5, turns: 3 } },
    u_drake:    { name: '竜炎', rarity: 'SR', unique: true, kind: 'magic', mult: 180, dot: { pct: 4, turns: 3 } },
    u_witch:    { name: '腐敗の霧', rarity: 'SR', unique: true, kind: 'magic', mult: 90, dot: { pct: 3, turns: 3 }, effects: [{ target: 'foe', stat: 'atk', pct: -15 }, { target: 'foe', stat: 'matk', pct: -15 }] },
    u_seraph:   { name: '天使の羽ばたき', rarity: 'SR', unique: true, healPct: 20, regen: { pct: 4, turns: 3 }, effects: [{ target: 'self', stat: 'spd', pct: 15 }] },
    u_timekeeper: { name: '時止め', rarity: 'UR', unique: true, once: true, addNoop: 1, effects: [{ target: 'foe', stat: 'spd', pct: -20 }] },
    u_imp:      { name: 'いたずら', rarity: 'R', unique: true, addNoop: 1 },
    u_bomber:   { name: '自爆', rarity: 'SR', unique: true, kind: 'phys', mult: 260, recoilPct: 30 },
    u_spider:   { name: '猛毒の牙', rarity: 'R', unique: true, kind: 'phys', mult: 110, dot: { pct: 4, turns: 3 } },
    u_treant:   { name: '森の祝福', rarity: 'R', unique: true, regen: { pct: 5, turns: 3 } },
    u_turtle:   { name: '水晶の甲羅', rarity: 'SR', unique: true, invuln: 2 },
    u_ogre:     { name: '鬼王粉砕', rarity: 'UR', unique: true, once: true, kind: 'phys', mult: 300, recoilPct: 15 },
    u_hydra:    { name: '九頭連撃', rarity: 'UR', unique: true, kind: 'phys', mult: 60, hits: 4, healPct: 15 },
    u_demon:    { name: '魔王波', rarity: 'UR', unique: true, once: true, kind: 'magic', mult: 240, effects: [{ target: 'foe', stat: 'atk', pct: -20 }, { target: 'foe', stat: 'matk', pct: -20 }] },
    u_titan:    { name: '大地崩壊', rarity: 'UR', unique: true, once: true, kind: 'phys', mult: 220, invuln: 1, effects: [{ target: 'foe', stat: 'spd', pct: -20 }] },
    u_lichk:    { name: '冥府の呼び声', rarity: 'UR', unique: true, kind: 'magic', mult: 200, healPct: 20, dot: { pct: 4, turns: 3 } },
    u_dragon:   { name: '古龍の咆哮', rarity: 'UR', unique: true, kind: 'phys', mult: 180, hits: 2, effects: [{ target: 'foe', stat: 'atk', pct: -20 }, { target: 'foe', stat: 'matk', pct: -20 }] },
    u_succubus: { name: '夢の霧', rarity: 'UR', unique: true, once: true, addNoop: 2 },
    u_ifrit:    { name: '地獄の業火', rarity: 'UR', unique: true, once: true, kind: 'magic', mult: 300, recoilPct: 20, dot: { pct: 3, turns: 3 } },
    u_unicorn:  { name: '聖なる守り', rarity: 'UR', unique: true, once: true, invuln: 3, regen: { pct: 4, turns: 3 } },

    // 戦闘中だけ相手デッキに混ぜられる一時カード（保有はできない）
    noop:       { name: '何もしない', rarity: 'N', unique: true, noop: true }
  };

  const PASSIVES = [
    { id: 'power',    name: '力の紋章',   icon: '💪', desc: '攻撃力+10%' },
    { id: 'mpower',   name: '魔力の紋章', icon: '🔮', desc: '魔法攻撃力+10%' },
    { id: 'iron',     name: '鉄の皮膚',   icon: '🛡️', desc: '防御力+15%' },
    { id: 'ward',     name: '魔除け',     icon: '🧿', desc: '魔法防御力+15%' },
    { id: 'vital',    name: '生命の核',   icon: '❤️', desc: '最大体力+25' },
    { id: 'swift',    name: '疾風の靴',   icon: '👟', desc: '速度+10%' },
    { id: 'crit',     name: '会心の眼',   icon: '🎯', desc: '10%でダメージ1.5倍' },
    { id: 'gold',     name: '黄金の指輪', icon: '💍', desc: '獲得ゴールド+25%' },
    { id: 'regen',    name: '再生の芽',   icon: '🌱', desc: '戦闘勝利時、最大体力の8%回復' },
    { id: 'leech',    name: '吸血の牙',   icon: '🦇', desc: '与えたダメージの5%回復' },
    { id: 'thorn',    name: '茨の鎧',     icon: '🌵', desc: '受けたダメージの10%を反射' },
    { id: 'guardian', name: '守護の加護', icon: '🕊️', desc: '受けるダメージ-10%' },
    { id: 'discount', name: '商人の目利き', icon: '👁️', desc: 'ショップ価格-20%' },
    { id: 'training', name: '努力の天才', icon: '📈', desc: 'トレーニングの全数値+1' },
    { id: 'first',    name: '先制の心得', icon: '⚡', desc: '戦闘開始時、最初の行動が早くなる' },
    { id: 'luck',     name: '幸運のお守り', icon: '🍀', desc: 'イベントで良い結果が出やすくなる' },
    { id: 'tough',    name: '不屈の心',   icon: '🔥', desc: '受けるダメージ-5%' },
    { id: 'pierce',   name: '貫通の矢',   icon: '🏹', desc: '与えるダメージ+8%' },
    { id: 'healboost',name: '癒しの手',   icon: '🤲', desc: '戦闘中の回復効果+20%' },
    { id: 'avenger',  name: '復讐心',     icon: '😤', desc: '体力が半分以下のとき与えるダメージ+15%' },
    { id: 'giant',    name: '巨人の血',   icon: '🩸', desc: '最大体力+40' },
    { id: 'gambler',  name: '賭博師',     icon: '🎲', desc: '会心率+5%、会心ダメージ+0.2倍' },
    { id: 'sturdy',   name: '頑健な体',   icon: '🧱', desc: '継続ダメージが半分になる' },
    { id: 'battlemage',name:'魔戦士の心得',icon: '⚔️', desc: '攻撃力と魔法攻撃力+5%' },
    { id: 'bulwark',  name: '城壁の守り', icon: '🏰', desc: '防御力と魔法防御力+8%' },
    { id: 'haggle',   name: '値切り上手', icon: '🪙', desc: 'スキル削除の価格-30%' }
  ];
  const PASSIVE_BY_ID = {};
  PASSIVES.forEach(function (p) { PASSIVE_BY_ID[p.id] = p; });

  // deckはスキルIDの並び。minFloor以降に出現。
  const MONSTERS = [
    { id: 'slime',    name: 'スライム',     icon: '🟢', minFloor: 1,  hp: 55,  atk: 14, matk: 8,  def: 6,  mdef: 6,  spd: 80,  gold: 25, deck: ['u_slime', 'normal', 'slash', 'heal_s'] },
    { id: 'goblin',   name: 'ゴブリン',     icon: '👺', minFloor: 1,  hp: 62,  atk: 16, matk: 6,  def: 8,  mdef: 5,  spd: 105, gold: 32, deck: ['u_goblin', 'slash', 'double', 'focus'] },
    { id: 'bat',      name: 'コウモリ',     icon: '🦇', minFloor: 1,  hp: 48,  atk: 15, matk: 10, def: 5,  mdef: 7,  spd: 135, gold: 28, deck: ['u_bat', 'double', 'drain', 'haste'] },
    { id: 'mush',     name: 'キノコ魔人',   icon: '🍄', minFloor: 3,  hp: 75,  atk: 13, matk: 17, def: 9,  mdef: 11, spd: 85,  gold: 38, deck: ['u_mush', 'fire', 'heal_s', 'guard'] },
    { id: 'skeleton', name: 'スケルトン',   icon: '💀', minFloor: 5,  hp: 80,  atk: 19, matk: 8,  def: 12, mdef: 7,  spd: 95,  gold: 45, deck: ['u_skeleton', 'slash', 'normal', 'guard'] },
    { id: 'mage',     name: '闇魔導士',     icon: '🧙', minFloor: 7,  hp: 70,  atk: 9,  matk: 23, def: 7,  mdef: 14, spd: 100, gold: 55, deck: ['u_mage', 'fire', 'ice', 'meditate'] },
    { id: 'orc',      name: 'オーク戦士',   icon: '👹', minFloor: 9,  hp: 105, atk: 22, matk: 6,  def: 13, mdef: 8,  spd: 90,  gold: 58, deck: ['u_orc', 'slash', 'rage', 'normal'] },
    { id: 'golem',    name: 'ゴーレム',     icon: '🗿', minFloor: 12, hp: 150, atk: 21, matk: 8,  def: 22, mdef: 12, spd: 65,  gold: 70, deck: ['u_golem', 'normal', 'guard', 'barrier'] },
    { id: 'vampire',  name: 'ヴァンパイア', icon: '🧛', minFloor: 15, hp: 110, atk: 24, matk: 20, def: 13, mdef: 15, spd: 125, gold: 85, deck: ['u_vampire', 'double', 'slow', 'heal_m'] },
    { id: 'chimera',  name: 'キメラ',       icon: '🦁', minFloor: 18, hp: 135, atk: 26, matk: 22, def: 15, mdef: 15, spd: 115, gold: 95, deck: ['u_chimera', 'slash', 'fire', 'rage'] },
    { id: 'lich',     name: 'リッチ',       icon: '☠️', minFloor: 22, hp: 120, atk: 12, matk: 32, def: 13, mdef: 24, spd: 105, gold: 110, deck: ['u_lich', 'thunder', 'curse', 'meditate'] },
    { id: 'drake',    name: 'ドレイク',     icon: '🐲', minFloor: 26, hp: 165, atk: 30, matk: 26, def: 18, mdef: 18, spd: 110, gold: 125, deck: ['u_drake', 'heavy', 'normal', 'fire'] },
    { id: 'spider',   name: '毒蜘蛛',       icon: '🕷️', minFloor: 4,  hp: 65,  atk: 17, matk: 10, def: 8,  mdef: 8,  spd: 115, gold: 40,  deck: ['u_spider', 'double', 'slash', 'slow'] },
    { id: 'imp',      name: 'いたずら小鬼', icon: '🃏', minFloor: 6,  hp: 68,  atk: 16, matk: 18, def: 8,  mdef: 12, spd: 125, gold: 48,  deck: ['u_imp', 'slash', 'double', 'haste'] },
    { id: 'witch',    name: '腐敗の魔女',   icon: '🧙‍♀️', minFloor: 8,  hp: 78,  atk: 10, matk: 24, def: 9,  mdef: 16, spd: 95,  gold: 58,  deck: ['u_witch', 'weaken', 'meditate', 'heal_s'] },
    { id: 'bomber',   name: '爆弾魔',       icon: '💣', minFloor: 10, hp: 95,  atk: 24, matk: 12, def: 10, mdef: 10, spd: 85,  gold: 65,  deck: ['u_bomber', 'normal', 'slash', 'focus'] },
    { id: 'treant',   name: '樹人トレント', icon: '🌳', minFloor: 11, hp: 140, atk: 20, matk: 14, def: 18, mdef: 14, spd: 60,  gold: 68,  deck: ['u_treant', 'guard', 'heavy', 'slash'] },
    { id: 'turtle',   name: '水晶亀',       icon: '🐢', minFloor: 13, hp: 130, atk: 18, matk: 16, def: 24, mdef: 20, spd: 55,  gold: 72,  deck: ['u_turtle', 'normal', 'heavy', 'slash'] },
    { id: 'seraph',   name: 'セラフ',       icon: '🪽', minFloor: 14, hp: 105, atk: 18, matk: 26, def: 14, mdef: 20, spd: 110, gold: 85,  deck: ['u_seraph', 'holy', 'guard', 'thunder'] },
    { id: 'timekeeper', name: '時の番人',   icon: '⏰', minFloor: 24, hp: 150, atk: 24, matk: 30, def: 18, mdef: 22, spd: 120, gold: 120, deck: ['u_timekeeper', 'timewarp', 'haste', 'thunder'] }
  ];

  const BOSSES = [
    { id: 'ogre',   name: 'オーガキング', icon: '🧌', hp: 130, atk: 24, matk: 10, def: 14, mdef: 10, spd: 88,  gold: 90,  deck: ['u_ogre', 'heavy', 'slash', 'rage', 'normal'] },
    { id: 'hydra',  name: 'ヒドラ',       icon: '🐍', hp: 145, atk: 22, matk: 20, def: 13, mdef: 16, spd: 100, gold: 100, deck: ['u_hydra', 'triple', 'poison', 'heal_m', 'normal'] },
    { id: 'demon',  name: '魔王の影',     icon: '😈', hp: 125, atk: 20, matk: 30, def: 12, mdef: 20, spd: 112, gold: 110, deck: ['u_demon', 'thunder', 'curse', 'meteor', 'meditate'] },
    { id: 'titan',  name: '古代巨人',     icon: '🏔️', hp: 190, atk: 27, matk: 12, def: 24, mdef: 14, spd: 70,  gold: 105, deck: ['u_titan', 'heavy', 'barrier', 'execute', 'guard'] },
    { id: 'lichk',  name: '不死王',       icon: '👻', hp: 135, atk: 16, matk: 32, def: 15, mdef: 24, spd: 102, gold: 115, deck: ['u_lichk', 'curse', 'meditate', 'heal_l', 'phoenix'] },
    { id: 'dragon', name: '古龍',         icon: '🐉', hp: 170, atk: 29, matk: 27, def: 18, mdef: 18, spd: 108, gold: 130, deck: ['u_dragon', 'berserk', 'dragon', 'rage', 'infinity'] },
    { id: 'succubus', name: '夢魔クイーン', icon: '💤', hp: 140, atk: 20, matk: 30, def: 14, mdef: 22, spd: 115, gold: 115, deck: ['u_succubus', 'curse', 'supernova', 'heal_l', 'weaken'] },
    { id: 'ifrit',   name: '炎獄の巨人',   icon: '🌋', hp: 180, atk: 28, matk: 30, def: 16, mdef: 14, spd: 82,  gold: 125, deck: ['u_ifrit', 'slash', 'heavy', 'rage', 'heal_m'] },
    { id: 'unicorn', name: '聖獣ユニコーン', icon: '🦄', hp: 155, atk: 24, matk: 28, def: 18, mdef: 22, spd: 118, gold: 125, deck: ['u_unicorn', 'holy', 'guard', 'thunder', 'haste'] }
  ];

  // イベント: actionsのoutcomesを重み付き抽選。good:trueは幸運のお守りで出やすくなる。
  const EVENTS = [
    { title: '不思議な泉', icon: '⛲', text: '澄んだ水が湧き出る泉がある。何となく神秘的な気配がする。', actions: [
      { label: '水を飲んでみる', outcomes: [
        { w: 55, good: true, text: '体に力が満ちた！体力が回復した。', effect: { hpPct: 40 } },
        { w: 25, good: true, text: '最大体力が上がった！', effect: { maxHp: 15, hpPct: 20 } },
        { w: 20, text: 'お腹を壊した…体力が減った。', effect: { hpPct: -15 } } ] },
      { label: '泉にコインを投げる', outcomes: [
        { w: 50, good: true, text: '泉の精霊が現れ、ゴールドをくれた！', effect: { gold: 120 } },
        { w: 50, text: '何も起きなかった。コインだけ消えた。', effect: { gold: -10 } } ] } ] },
    { title: '宝箱', icon: '🎁', text: '道の脇に宝箱が置かれている。罠の可能性もある。', actions: [
      { label: '開けてみる', outcomes: [
        { w: 45, good: true, text: 'ゴールドが入っていた！', effect: { gold: 150 } },
        { w: 30, good: true, text: 'スキルカードを手に入れた！', effect: { skillRarity: 'R' } },
        { w: 25, text: '罠だ！毒針が刺さった。', effect: { hpPct: -20 } } ] },
      { label: '蹴ってみる', outcomes: [
        { w: 60, good: true, text: '中からゴールドが飛び出した！', effect: { gold: 80 } },
        { w: 40, text: '足を痛めた…', effect: { hpPct: -8 } } ] } ] },
    { title: '光るキノコ', icon: '🍄', text: '暗がりでぼんやり光るキノコが生えている。', actions: [
      { label: '食べてみる', outcomes: [
        { w: 40, good: true, text: '魔法攻撃力が上がった！', effect: { stat: { matk: 15 } } },
        { w: 30, good: true, text: '体力が回復した。', effect: { hpPct: 30 } },
        { w: 30, text: '毒キノコだった…', effect: { hpPct: -18 } } ] },
      { label: '触れてみる', outcomes: [
        { w: 50, good: true, text: '胞子が舞い、速度が上がった！', effect: { stat: { spd: 15 } } },
        { w: 50, text: '何も起きなかった。', effect: {} } ] } ] },
    { title: '古い祠', icon: '⛩️', text: '苔むした祠がある。誰かが供物を置いていったようだ。', actions: [
      { label: '祈ってみる', outcomes: [
        { w: 35, good: true, text: '神の加護を受けた！パッシブスキル獲得！', effect: { passive: true } },
        { w: 40, good: true, text: '心が澄み、防御力が上がった。', effect: { stat: { def: 12, mdef: 12 } } },
        { w: 25, text: '何も起きなかった。', effect: {} } ] },
      { label: '供物をいただく', outcomes: [
        { w: 55, good: true, text: '美味しい！体力が回復した。', effect: { hpPct: 35 } },
        { w: 45, text: '祟りだ！体力が減った。', effect: { hpPct: -15 } } ] } ] },
    { title: '呪われた剣', icon: '🗡️', text: '地面に剣が突き刺さっている。禍々しいオーラを放っている。', actions: [
      { label: '引き抜いてみる', outcomes: [
        { w: 45, good: true, text: '剣が力を貸してくれた！攻撃力が大きく上がった。', effect: { stat: { atk: 15 } } },
        { w: 30, good: true, text: 'スキルカードを手に入れた！', effect: { skillRarity: 'SR' } },
        { w: 25, text: '呪いを受けた…体力が大きく減った。', effect: { hpPct: -30 } } ] },
      { label: '近寄って観察する', outcomes: [
        { w: 60, good: true, text: '剣の技を盗み見た。攻撃力が大きく上がった。', effect: { stat: { atk: 12 } } },
        { w: 40, text: 'オーラに当てられた…', effect: { hpPct: -10 } } ] } ] },
    { title: '妖精の輪', icon: '🧚', text: '小さな妖精たちが輪になって踊っている。', actions: [
      { label: '一緒に踊る', outcomes: [
        { w: 50, good: true, text: '妖精が祝福してくれた！全能力が大きく上がった。', effect: { statAll: 10 } },
        { w: 30, good: true, text: 'パッシブスキルを授かった！', effect: { passive: true } },
        { w: 20, text: '踊り疲れた…', effect: { hpPct: -10 } } ] },
      { label: '近寄ってみる', outcomes: [
        { w: 55, good: true, text: '妖精がゴールドをくれた！', effect: { gold: 100 } },
        { w: 45, text: '妖精たちは逃げてしまった。', effect: {} } ] } ] },
    { title: '古代の書物', icon: '📖', text: '台座の上に古い魔導書が置かれている。', actions: [
      { label: '読んでみる', outcomes: [
        { w: 50, good: true, text: '魔法の知識を得た！魔法攻撃力が上がった。', effect: { stat: { matk: 15 } } },
        { w: 30, good: true, text: 'スキルカードを手に入れた！', effect: { skillRarity: 'R' } },
        { w: 20, text: '頭が痛くなった…', effect: { hpPct: -12 } } ] },
      { label: '触れてみる', outcomes: [
        { w: 50, good: true, text: '魔力が流れ込んできた。魔法防御力が上がった。', effect: { stat: { mdef: 14 } } },
        { w: 50, text: '何も起きなかった。', effect: {} } ] } ] },
    { title: '温泉', icon: '♨️', text: '湯気が立ち上る温泉を見つけた。気持ちよさそうだ。', actions: [
      { label: '入ってみる', outcomes: [
        { w: 65, good: true, text: '極楽だ…体力が大きく回復した。', effect: { hpPct: 60 } },
        { w: 20, good: true, text: '最大体力が上がった！', effect: { maxHp: 15, hpPct: 40 } },
        { w: 15, text: '熱すぎた！', effect: { hpPct: -10 } } ] },
      { label: '湯を飲んでみる', outcomes: [
        { w: 50, good: true, text: '体が温まり、防御力が上がった。', effect: { stat: { def: 14 } } },
        { w: 50, text: 'まずい…', effect: { hpPct: -5 } } ] } ] },
    { title: '謎の卵', icon: '🥚', text: '大きな卵が転がっている。中で何かが動いている。', actions: [
      { label: '温めてみる', outcomes: [
        { w: 40, good: true, text: '雛が孵り、力を分けてくれた！全能力が大きく上がった。', effect: { statAll: 10 } },
        { w: 30, good: true, text: 'パッシブスキルを授かった！', effect: { passive: true } },
        { w: 30, text: '殻が割れて爆発した！', effect: { hpPct: -20 } } ] },
      { label: '食べてみる', outcomes: [
        { w: 55, good: true, text: '栄養満点！体力が回復し、攻撃力が上がった。', effect: { hpPct: 30, stat: { atk: 12 } } },
        { w: 45, text: '親鳥が怒って襲ってきた！', effect: { hpPct: -18 } } ] } ] },
    { title: '石像', icon: '🗽', text: '英雄の石像が立っている。台座に文字が刻まれている。', actions: [
      { label: '文字を読んでみる', outcomes: [
        { w: 55, good: true, text: '英雄の心得を学んだ。速度と攻撃力が上がった。', effect: { stat: { spd: 12, atk: 12 } } },
        { w: 45, text: '読めなかった…', effect: {} } ] },
      { label: '触れてみる', outcomes: [
        { w: 40, good: true, text: '石像が光り、ゴールドが現れた！', effect: { gold: 130 } },
        { w: 30, good: true, text: '防御力が上がった。', effect: { stat: { def: 15 } } },
        { w: 30, text: '石像が倒れてきた！', effect: { hpPct: -15 } } ] } ] },
    { title: '虹色スライム', icon: '🌈', text: '七色に輝くスライムがぷるぷる震えている。', actions: [
      { label: '触れてみる', outcomes: [
        { w: 45, good: true, text: '幸運が舞い込んだ！ゴールドを手に入れた。', effect: { gold: 180 } },
        { w: 30, good: true, text: 'スキルカードを手に入れた！', effect: { skillRarity: 'SR' } },
        { w: 25, text: 'ベタベタになって速度が下がった…', effect: { stat: { spd: -6 } } } ] },
      { label: '近寄ってみる', outcomes: [
        { w: 60, good: true, text: 'スライムが体力を分けてくれた。', effect: { hpPct: 35 } },
        { w: 40, text: '逃げられてしまった。', effect: {} } ] } ] },
    { title: '賭博師', icon: '🎲', text: '怪しい賭博師が声をかけてきた。「一勝負どうだい？」', actions: [
      { label: '賭けてみる（50G）', outcomes: [
        { w: 45, good: true, text: '大勝ちだ！ゴールドが増えた。', effect: { gold: 170 } },
        { w: 55, text: '負けた…ゴールドを失った。', effect: { gold: -50 } } ] },
      { label: '話を聞いてみる', outcomes: [
        { w: 50, good: true, text: '役立つ話を聞けた。速度が大きく上がった。', effect: { stat: { spd: 12 } } },
        { w: 50, text: '長話に付き合わされた…', effect: {} } ] } ] },
    { title: '謎の鍛冶屋', icon: '⚒️', special: 'forge',
      text: '腕の良さそうな鍛冶屋がいる。「カードを1枚、強化するか、別のカードに変化させるか、壊してやるか。どれか選べ」',
      actions: [
        { label: '強化してもらう', mode: 'upgrade' },
        { label: '変化させてもらう', mode: 'transform' },
        { label: '壊してもらう', mode: 'delete' } ] },
    { title: '運命の祭壇', icon: '🔯', special: 'fate',
      text: '怪しく光る祭壇がある。カードを1枚捧げると、消えてしまうか、+0〜+3強化されるという。',
      actions: [
        { label: 'カードを捧げる', mode: 'fate' } ] },
    { title: '封印された扉', icon: '🚪', special: 'boss',
      text: '重い扉の向こうから強大な気配がする。ボスモンスターが封印されているようだ。倒せば宝箱も手に入るだろう。',
      actions: [
        { label: '扉を開ける', mode: 'boss' } ] }
  ];


  const SKILL_ICONS = {
    normal: '⚔️', slash: '🗡️', double: '✌️', fire: '🔥', ice: '❄️', heal_s: '💚',
    focus: '🎯', meditate: '🧘', guard: '🛡️', poison: '☠️', heavy: '🪓', triple: '🔱',
    thunder: '⚡', drain: '🩸', heal_m: '💖', rage: '😡', weaken: '📉', slow: '🐌',
    haste: '💨', meteor: '☄️', berserk: '🌀', holy: '✨', execute: '💀', barrier: '🔷',
    heal_l: '🌟', curse: '🔮', dragon: '🐉', supernova: '💥', phoenix: '🦅',
    infinity: '♾️', timewarp: '⏳',
    u_slime: '🟢', u_goblin: '🗡️', u_bat: '🔊', u_mush: '🍄', u_skeleton: '🦴',
    u_mage: '🌀', u_orc: '👹', u_golem: '🪨', u_vampire: '🦇', u_chimera: '🦁',
    u_lich: '☠️', u_drake: '🔥', u_witch: '🧙‍♀️', u_seraph: '🪽', u_timekeeper: '⏰',
    u_imp: '🃏', u_bomber: '💣', u_spider: '🕷️', u_treant: '🌳', u_turtle: '🐢',
    u_ogre: '🧌', u_hydra: '🐍', u_demon: '😈', u_titan: '🏔️', u_lichk: '👻',
    u_dragon: '🐉', u_succubus: '💤', u_ifrit: '🌋', u_unicorn: '🦄', noop: '💤'
  };

  // ================= スタイル（スクロール不要・1画面完結） =================
  const CSS = `
  :root{--exclusion-height:74px}
  *{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
  html,body{margin:0;padding:0;width:100%;height:100%;overflow:hidden;background:#0b0e1a;
    font-family:"Hiragino Kaku Gothic ProN","Noto Sans JP",sans-serif;color:#eef1ff;
    user-select:none;-webkit-user-select:none;-webkit-touch-callout:none}
  #app{width:100%;height:100dvh;overflow:hidden;touch-action:manipulation;
    background:radial-gradient(120% 60% at 50% 0%,#2a3260 0%,#141a38 45%,#0b0e1a 100%)}
  .wrap{max-width:520px;height:100dvh;margin:0 auto;display:flex;flex-direction:column;
    padding:calc(var(--exclusion-height) + 8px) 12px 12px}
  .hud{background:rgba(16,20,44,.92);border:1px solid #3a4478;border-radius:14px;
    padding:8px 11px;margin-bottom:10px;flex:none}
  .hud-top{display:flex;justify-content:space-between;align-items:center;font-weight:700;font-size:16px}
  .gold{color:#ffd34d}
  .hpbar{height:14px;background:#2a1030;border-radius:8px;overflow:hidden;margin:6px 0 3px;border:1px solid #553}
  .hpfill{height:100%;background:linear-gradient(90deg,#ff5a6e,#ff9a5a);transition:width .45s}
  .hpfill.foe{background:linear-gradient(90deg,#b45aff,#ff5ad2)}
  .hptext{font-size:13px;color:#cdd5ff}
  .hud-btns{display:flex;gap:7px;margin-top:7px}
  .gear-btn{flex:0 0 46px !important;font-size:19px !important}
  .small-btn{flex:1;padding:7px 2px;border-radius:9px;border:1px solid #4a5696;background:#232b57;
    color:#eef1ff;font-size:13px;font-weight:700}
  h1.title{font-size:38px;text-align:center;margin:14px 0 2px;letter-spacing:.08em;flex:none;
    background:linear-gradient(180deg,#fff3b0,#ffb84d);-webkit-background-clip:text;background-clip:text;color:transparent}
  .subtitle{text-align:center;color:#aeb9ea;margin-bottom:14px;font-size:14px;line-height:1.65;flex:none}
  .panel{background:rgba(22,28,60,.88);border:1px solid #3a4478;border-radius:16px;padding:13px 15px;margin-bottom:10px;flex:none}
  .panel h2{margin:0 0 7px;font-size:18px}
  .panel.grow{flex:1;min-height:0;display:flex;flex-direction:column;justify-content:center}
  .big-btn{display:block;width:100%;padding:15px;border:none;border-radius:14px;font-size:18px;font-weight:700;flex:none;
    background:linear-gradient(180deg,#ffb84d,#ff7a3d);color:#2a1400;box-shadow:0 4px 0 #a34a12;touch-action:manipulation}
  .big-btn:active{transform:translateY(3px);box-shadow:0 1px 0 #a34a12}
  .sub-btn{display:block;width:100%;padding:12px;border-radius:12px;font-size:15px;font-weight:700;margin-top:9px;flex:none;
    background:#2a3468;color:#eef1ff;border:1px solid #4a5696;touch-action:manipulation}
  button{cursor:pointer;font-family:inherit}
  button:disabled{opacity:.42;cursor:default}
  .choices-row{display:flex;gap:10px;flex:none}
  .choice{flex:1;min-width:0;text-align:center;border-radius:18px;padding:18px 9px 16px;color:#eef1ff;overflow:hidden;
    background:linear-gradient(160deg,#26306a,#171e44);border:2px solid #4a5696;touch-action:manipulation;
    display:flex;flex-direction:column;align-items:center;justify-content:center;min-height:196px}
  .choice:active{transform:scale(.98)}
  .choice .c-icon{font-size:66px;line-height:1.15;filter:drop-shadow(0 6px 8px rgba(0,0,0,.5))}
  .choice .c-name{font-size:20px;font-weight:800;margin:6px 0 4px;line-height:1.3}
  .choice .c-desc{font-size:12.5px;color:#c3ccf5;line-height:1.55}
  .choice.boss{border-color:#ffd34d;background:linear-gradient(160deg,#5a2a4a,#2a1430)}
  .tile-row{display:flex;gap:8px;flex:none}
  .tile-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;flex:1 1 auto;min-height:0;
    overflow-y:auto;align-content:start;padding-bottom:4px;-webkit-overflow-scrolling:touch}
  .tile-grid.cols3{grid-template-columns:repeat(3,1fr)}
  .tile{flex:1;min-width:0;border-radius:14px;padding:10px 4px 8px;color:#eef1ff;text-align:center;
    background:linear-gradient(160deg,#2c3773,#1a2150);border:2px solid #4a5696;touch-action:manipulation;position:relative}
  .tile:active{transform:scale(.96)}
  .tile .t-icon{font-size:36px;line-height:1.2}
  .tile .t-name{font-size:11.5px;font-weight:800;line-height:1.3;margin-top:3px;min-height:30px}
  .tile .t-sub{font-size:11px;color:#ffd34d;font-weight:800}
  .tile .t-rarity{position:absolute;top:5px;right:7px;font-size:11px;font-weight:900}
  .tile .t-once{position:absolute;top:5px;left:6px;font-size:10px;background:#7a2a4a;color:#ffd9e8;
    border-radius:99px;padding:1px 6px}
  .tile.gray{filter:grayscale(1);opacity:.5}
  .tile.sold{opacity:.45}
  .tile.small .t-icon{font-size:27px}
  .tile.small .t-name{font-size:10.5px;min-height:26px}
  .rarity{font-weight:900;font-size:13px;padding:1px 8px;border-radius:99px;border:1.5px solid currentColor;margin-left:8px;vertical-align:2px}
  .once-tag{font-size:11px;background:#7a2a4a;color:#ffd9e8;border-radius:99px;padding:2px 8px;margin-left:6px;vertical-align:2px}
  .lv-tag{font-size:12px;color:#8ef0c0;font-weight:800;margin-left:6px}
  .log{background:rgba(8,10,26,.75);border:1px solid #2c3468;border-radius:12px;padding:9px 11px;
    font-size:13px;line-height:1.7;flex:1;min-height:70px;overflow-y:auto;color:#d5dbff}
  .log .p{color:#9fe8ff}.log .e{color:#ffb3c8}.log .sys{color:#ffe9a8}
  .versus{display:flex;gap:10px;margin-bottom:10px;flex:none}
  .fighter{flex:1;background:rgba(22,28,60,.9);border:1px solid #3a4478;border-radius:16px;padding:11px;text-align:center;position:relative}
  .fighter .f-icon{font-size:50px;line-height:1.15}
  .fighter .f-name{font-weight:800;font-size:15px}
  .fighter .f-hp{font-size:12.5px;color:#cdd5ff}
  .fighter .hpbar{margin:6px 0 4px}
  .pile-count{font-size:12px;color:#aeb9ea;margin-top:6px}
  .pile-count b{color:#ffe9a8}
  .shake{animation:shake .4s}
  @keyframes shake{0%,100%{transform:translateX(0)}25%{transform:translateX(-7px)}75%{transform:translateX(7px)}}
  .flash{animation:flash .4s}
  @keyframes flash{0%{filter:brightness(2.2)}100%{filter:brightness(1)}}
  .dmg-pop{position:absolute;left:50%;top:6%;z-index:5;transform:translateX(-50%);font-size:30px;font-weight:900;
    color:#ffd34d;text-shadow:0 2px 6px #000;animation:pop 1s forwards;pointer-events:none;z-index:3}
  @keyframes pop{0%{opacity:0;transform:translate(-50%,8px) scale(.7)}25%{opacity:1;transform:translate(-50%,0) scale(1.15)}100%{opacity:0;transform:translate(-50%,-34px) scale(1)}}
  .roulette{display:grid;grid-template-columns:repeat(3,1fr);gap:9px;margin:12px 0}
  .r-box{background:rgba(22,28,60,.92);border:2px solid #3a4478;border-radius:14px;padding:11px 4px;text-align:center}
  .r-box .r-label{font-size:12px;color:#aeb9ea}
  .r-box .r-num{font-size:34px;font-weight:900;min-height:42px}
  .r-box.tier0{border-color:#5a6274}.r-box.tier0 .r-num{color:#9aa3b5}
  .r-box.tier1{border-color:#57b6ff;box-shadow:0 0 14px rgba(87,182,255,.45)}.r-box.tier1 .r-num{color:#8fd2ff}
  .r-box.tier2{border-color:#ffd34d;box-shadow:0 0 22px rgba(255,211,77,.65)}.r-box.tier2 .r-num{color:#ffd34d}
  .r-box.tier3{border-color:#ff5ad2;box-shadow:0 0 30px rgba(255,90,210,.8);animation:rainbow .5s infinite alternate}
  .r-box.tier3 .r-num{color:#ff9ae4;font-size:42px}
  @keyframes rainbow{from{filter:hue-rotate(0)}to{filter:hue-rotate(90deg)}}
  .big-banner{position:fixed;inset:0;display:flex;align-items:center;justify-content:center;z-index:40;pointer-events:none;
    font-size:76px;font-weight:900;color:#fff;text-shadow:0 0 24px #ff5ad2,0 0 60px #ffd34d;animation:banner 1s forwards}
  @keyframes banner{0%{opacity:0;transform:scale(.4) rotate(-6deg)}35%{opacity:1;transform:scale(1.15) rotate(2deg)}70%{opacity:1}100%{opacity:0;transform:scale(1.3)}}
  .confetti{position:fixed;top:-14px;z-index:39;width:9px;height:14px;pointer-events:none;animation:fall linear forwards}
  @keyframes fall{to{transform:translateY(110vh) rotate(720deg)}}
  .result-floor{font-size:62px;font-weight:900;text-align:center;color:#ffd34d;margin:6px 0}
  .center{text-align:center}
  .note{font-size:13px;color:#aeb9ea;line-height:1.65}
  .overlay{position:fixed;inset:0;background:rgba(4,6,18,.82);z-index:30}
  .overlay .wrap{padding-top:calc(var(--exclusion-height) + 14px)}
  .overlay-panel{background:rgba(22,28,60,.97);border:1px solid #4a5696;border-radius:16px;padding:15px;
    max-height:100%;overflow-y:auto}
  .overlay-panel h2{margin:0 0 9px;font-size:18px}
  .overlay.center{display:flex;align-items:center;justify-content:center;padding:18px}
  .detail-panel{background:rgba(24,30,66,.98);border:2px solid #4a5696;border-radius:18px;padding:20px 18px;
    width:min(420px,94vw);text-align:center;box-shadow:0 12px 40px rgba(0,0,0,.6)}
  .detail-panel .d-icon{font-size:64px;line-height:1.2}
  .detail-panel .d-name{font-size:22px;font-weight:900;margin:4px 0}
  .detail-panel .d-desc{font-size:14px;color:#c3ccf5;line-height:1.7;margin-bottom:6px}
  .stat-grid{display:grid;grid-template-columns:1fr 1fr;gap:8px;font-size:15px}
  .stat-grid div{background:rgba(30,38,80,.85);border:1px solid #3a4478;border-radius:11px;padding:9px 11px}
  .stat-grid b{float:right;color:#fff}
  .deck-section{font-size:13px;font-weight:800;color:#ffe9a8;margin:12px 0 7px}
  .deck-section.used{color:#8a93ad}
  .price{color:#ffd34d;font-weight:800}
  .spacer{flex:1;min-height:0}
  .arena{position:relative;flex:1;min-height:230px;border-radius:18px;overflow:hidden;margin-bottom:10px;
    border:1px solid #3a4478;
    background:linear-gradient(180deg,#232c5e 0%,#1a2148 52%,#2c2440 72%,#3a2c28 72.5%,#241a18 100%)}
  .arena.boss-arena{background:linear-gradient(180deg,#3d1e4e 0%,#2a1438 52%,#3a2030 72%,#40241e 72.5%,#261614 100%)}
  .arena::before{content:'';position:absolute;left:0;right:0;top:71%;height:2px;background:rgba(255,211,77,.35)}
  .stage{position:relative;display:flex;justify-content:space-between;align-items:flex-end;height:100%;padding:26px 14px 10px}
  .actor{width:44%;text-align:center;position:relative}
  .sprite{font-size:96px;line-height:1.1;filter:drop-shadow(0 10px 10px rgba(0,0,0,.55));animation:bob 1.6s ease-in-out infinite}
  .actor.foe .sprite{animation-delay:.7s}
  .sprite.boss-sprite{font-size:118px}
  .sprite{display:flex;align-items:flex-end;justify-content:center;min-height:110px}
  .sprite svg{width:85px;height:109px;display:block;flex:none}
  @keyframes bob{0%,100%{transform:translateY(0)}50%{transform:translateY(-7px)}}
  .sprite.lunge-p{animation:lungeP .45s ease}
  .sprite.lunge-e{animation:lungeE .45s ease}
  @keyframes lungeP{35%{transform:translateX(34px) scale(1.06)}}
  @keyframes lungeE{35%{transform:translateX(-34px) scale(1.06)}}
  .sprite.hurt{animation:hurtShake .45s ease}
  @keyframes hurtShake{0%,100%{transform:translateX(0);filter:brightness(2.4)}25%{transform:translateX(-9px)}60%{transform:translateX(8px);filter:brightness(1.6)}}
  .actor-name{font-weight:800;font-size:15px;margin-top:2px;text-shadow:0 2px 4px #000}
  .actor-hp{font-size:12px;color:#e6ebff;text-shadow:0 1px 3px #000}
  .actor .hpbar{margin:5px 4px 3px}
  .atb{height:9px;background:rgba(10,12,30,.85);border:1px solid #4a5696;border-radius:99px;overflow:hidden;margin:4px 4px 0}
  .atb-fill{height:100%;width:0%;background:linear-gradient(90deg,#57b6ff,#8ef0c0);border-radius:99px}
  .actor.foe .atb-fill{background:linear-gradient(90deg,#ff5ad2,#ffd34d)}
  .atb-label{font-size:10px;color:#aeb9ea;margin-top:2px}
  .skill-pop{position:absolute;left:50%;top:-30px;transform:translateX(-50%);z-index:4;
    background:linear-gradient(160deg,#fff7dd,#ffe3a8);color:#3a2400;border:2px solid #ffb84d;border-radius:12px;
    padding:5px 10px;font-weight:900;font-size:14px;white-space:nowrap;box-shadow:0 6px 18px rgba(0,0,0,.5);
    animation:skillPop .35s ease}
  @keyframes skillPop{from{opacity:0;transform:translate(-50%,10px) scale(.7)}to{opacity:1;transform:translate(-50%,0) scale(1)}}
  .battle-banner{flex:none;text-align:center;font-size:16.5px;font-weight:800;min-height:46px;
    display:flex;align-items:center;justify-content:center;padding:6px 10px;margin-bottom:9px;
    background:rgba(8,10,26,.8);border:1px solid #2c3468;border-radius:12px;line-height:1.45}
  .deck-queue{flex:none;background:rgba(16,20,44,.92);border:1px solid #3a4478;border-radius:14px;padding:8px 10px}
  .dq-label{font-size:11.5px;color:#ffe9a8;font-weight:800;margin-bottom:6px}
  .dq-row{display:flex;gap:6px;overflow-x:auto;padding-bottom:3px;scrollbar-width:none}
  .dq-row::-webkit-scrollbar{display:none}
  .mini-card{flex:0 0 54px;border-radius:10px;padding:5px 2px 4px;text-align:center;position:relative;
    background:linear-gradient(160deg,#2c3773,#1a2150);border:2px solid #4a5696}
  .mini-card .m-icon{font-size:24px;line-height:1.2}
  .mini-card .m-name{font-size:9.5px;font-weight:800;line-height:1.25;min-height:24px}
  .mini-card.next{border-color:#ffd34d;box-shadow:0 0 12px rgba(255,211,77,.65);transform:translateY(-2px)}
  .mini-card.used{filter:grayscale(1);opacity:.45}
  .dq-sep{flex:0 0 auto;align-self:center;font-size:10px;color:#8a93ad;writing-mode:vertical-rl}
  .seg{display:flex;gap:7px;margin:6px 0 14px}
  .seg button{flex:1;padding:11px 2px;border-radius:11px;border:1.5px solid #4a5696;background:#232b57;color:#eef1ff;font-size:15px;font-weight:800}
  .seg button.on{background:linear-gradient(180deg,#ffb84d,#ff7a3d);color:#2a1400;border-color:#ffb84d}
  .set-label{font-size:14px;font-weight:800;color:#ffe9a8;margin-top:10px}
  input[type=range]{width:100%;height:34px;accent-color:#ffb84d}
  `;

  // ================= 設定・効果音 =================
  const SETTINGS = { sound: true, volume: 0.7, speed: 1 };
  try {
    const saved = JSON.parse(localStorage.getItem('tower-settings') || '{}');
    if (typeof saved.sound === 'boolean') SETTINGS.sound = saved.sound;
    if (typeof saved.volume === 'number') SETTINGS.volume = Math.max(0, Math.min(1, saved.volume));
    if ([1, 2, 4].indexOf(saved.speed) >= 0) SETTINGS.speed = saved.speed;
  } catch (e) { /* localStorageが使えない環境では既定値 */ }
  function saveSettings() {
    try { localStorage.setItem('tower-settings', JSON.stringify(SETTINGS)); } catch (e) {}
  }
  let settingsOpen = false;
  let audioCtx = null;
  function ensureAudio() {
    if (!SETTINGS.sound) return null;
    try {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state === 'suspended') audioCtx.resume();
      return audioCtx;
    } catch (e) { return null; }
  }
  function tone(freq, dur, type, vol, delay, slideTo) {
    const ctx = ensureAudio();
    if (!ctx) return;
    const t = ctx.currentTime + (delay || 0);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type || 'square';
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t + dur);
    gain.gain.setValueAtTime((vol || 0.15) * SETTINGS.volume, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(gain); gain.connect(ctx.destination);
    osc.start(t); osc.stop(t + dur + 0.02);
  }
  function noiseBurst(dur, vol, delay) {
    const ctx = ensureAudio();
    if (!ctx) return;
    const t = ctx.currentTime + (delay || 0);
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource(); src.buffer = buf;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime((vol || 0.2) * SETTINGS.volume, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    const filter = ctx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 900;
    src.connect(filter); filter.connect(gain); gain.connect(ctx.destination);
    src.start(t);
  }
  function sfx(name) {
    if (!SETTINGS.sound || SETTINGS.volume <= 0) return;
    switch (name) {
      case 'click': tone(660, 0.06, 'square', 0.06); break;
      case 'choice': tone(523, 0.09, 'square', 0.1); tone(784, 0.12, 'square', 0.1, 0.07); break;
      case 'confirm': tone(784, 0.09, 'square', 0.1); tone(1047, 0.14, 'square', 0.1, 0.07); break;
      case 'cancel': tone(440, 0.09, 'square', 0.08, 0, 330); break;
      case 'hit': noiseBurst(0.13, 0.28); tone(170, 0.13, 'sawtooth', 0.14, 0, 70); break;
      case 'crit': noiseBurst(0.18, 0.34); tone(1200, 0.16, 'square', 0.12, 0, 300); tone(90, 0.22, 'sawtooth', 0.2, 0, 45); break;
      case 'magic': tone(740, 0.22, 'sine', 0.16, 0, 1480); tone(1108, 0.2, 'triangle', 0.1, 0.05, 1760); break;
      case 'heal': [523, 659, 784].forEach(function (f, i) { tone(f, 0.16, 'sine', 0.13, i * 0.08); }); break;
      case 'buff': tone(440, 0.12, 'triangle', 0.13, 0, 880); break;
      case 'debuff': tone(660, 0.2, 'triangle', 0.13, 0, 330); break;
      case 'coin': tone(988, 0.08, 'square', 0.1); tone(1319, 0.16, 'square', 0.1, 0.07); break;
      case 'card': tone(880, 0.08, 'triangle', 0.12); tone(1175, 0.12, 'triangle', 0.12, 0.06); break;
      case 'shuffle': noiseBurst(0.2, 0.12); noiseBurst(0.2, 0.12, 0.12); break;
      case 'encounter': tone(392, 0.14, 'sawtooth', 0.1); tone(523, 0.18, 'sawtooth', 0.1, 0.11); break;
      case 'boss': tone(98, 0.5, 'sawtooth', 0.2); tone(147, 0.5, 'sawtooth', 0.16, 0.05); tone(196, 0.6, 'sawtooth', 0.14, 0.35); break;
      case 'victory': [523, 659, 784, 1047].forEach(function (f, i) { tone(f, 0.22, 'square', 0.11, i * 0.13); }); break;
      case 'defeat': [392, 330, 262, 196].forEach(function (f, i) { tone(f, 0.3, 'triangle', 0.14, i * 0.2); }); break;
      case 'good': [659, 880, 1108].forEach(function (f, i) { tone(f, 0.15, 'triangle', 0.12, i * 0.08); }); break;
      case 'bad': tone(220, 0.28, 'sawtooth', 0.12, 0, 140); break;
      case 'tick': tone(1200, 0.03, 'square', 0.045); break;
      case 'tier0': tone(330, 0.14, 'triangle', 0.1); break;
      case 'tier1': tone(659, 0.12, 'square', 0.1); tone(880, 0.16, 'square', 0.1, 0.09); break;
      case 'tier2': [784, 988, 1175].forEach(function (f, i) { tone(f, 0.16, 'square', 0.11, i * 0.09); }); break;
      case 'tier3': [784, 988, 1175, 1568, 2093].forEach(function (f, i) { tone(f, 0.24, 'square', 0.12, i * 0.1); }); noiseBurst(0.4, 0.1, 0.1); break;
    }
  }
  let retireConfirm = false;
  function showSettingsOverlay() {
    closeOverlay();
    settingsOpen = true;
    appEl().insertAdjacentHTML('beforeend', overlayHTML(
      '<h2>⚙️ 設定</h2>' +
      '<div class="set-label">🔊 効果音</div>' +
      '<div class="seg">' +
      '<button data-act="setting-sound" data-val="on" class="' + (SETTINGS.sound ? 'on' : '') + '">ON</button>' +
      '<button data-act="setting-sound" data-val="off" class="' + (!SETTINGS.sound ? 'on' : '') + '">OFF</button></div>' +
      '<div class="set-label">音量 ' + Math.round(SETTINGS.volume * 100) + '%</div>' +
      '<input type="range" id="vol-range" min="0" max="100" value="' + Math.round(SETTINGS.volume * 100) + '">' +
      '<div class="set-label">⏩ ゲーム速度</div>' +
      '<div class="seg">' + [1, 2, 4].map(function (v) {
        return '<button data-act="setting-speed" data-val="' + v + '" class="' + (SETTINGS.speed === v ? 'on' : '') + '">×' + v + '</button>';
      }).join('') + '</div>' +
      '<p class="note">設定を開いている間、ゲームは止まります。</p>' +
      (S && S.stats.hp > 0
        ? (retireConfirm
          ? '<div class="set-label">🏳️ 本当にリタイアしますか？<br>敗北として到達階層がランキングに送信されます。</div>' +
            '<div class="seg"><button data-act="retire-yes">リタイアする</button>' +
            '<button data-act="retire-no">やめる</button></div>'
          : '<button class="sub-btn" data-act="retire">🏳️ リタイアする</button>')
        : '')));
  }

  // ================= 状態・ユーティリティ =================
  let uidCounter = 1;
  let S = null;
  let waiter = null;
  let detailRegistry = {};
  let currentDetail = null;

  function rand(n) { return Math.floor(Math.random() * n); }
  function pick(arr) { return arr[rand(arr.length)]; }
  function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = rand(i + 1); const t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }
  let retireReject = null;
  function sleep(ms) {
    const total = ms / SETTINGS.speed;
    return new Promise(function (resolve, reject) {
      retireReject = reject;
      let elapsed = 0;
      const iv = setInterval(function () {
        if (settingsOpen) return;
        elapsed += 30;
        if (elapsed >= total) { clearInterval(iv); resolve(); }
      }, 30);
    });
  }
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;'); }

  function makeCard(skillId, origin) {
    return { uid: uidCounter++, skillId: skillId, lv: 0, origin: origin || 'acquired' };
  }
  function skillOf(card) { return SKILLS[card.skillId]; }
  function upMult(card) { return 1 + 0.2 * card.lv; }

  function skillDesc(card) {
    const sk = skillOf(card);
    const m = upMult(card);
    const parts = [];
    if (sk.mult) {
      parts.push((sk.kind === 'magic' ? '魔法' : '物理') + Math.round(sk.mult * m) + '%' +
        (sk.hits ? '×' + sk.hits + '回' : ''));
    }
    if (sk.healPct) parts.push(sk.overheal
      ? '体力を最大体力の' + Math.round(sk.healPct * m) + '%にする（最大体力を超えられる）'
      : '体力を最大の' + Math.round(sk.healPct * m) + '%回復');
    if (sk.drainPct) parts.push('与ダメージの' + Math.round(sk.drainPct * m) + '%回復');
    (sk.effects || []).forEach(function (e) {
      const pct = Math.round(e.pct * m);
      parts.push((e.target === 'self' ? '自分' : '相手') + 'の' + STAT_SHORT[e.stat] +
        (pct >= 0 ? '+' : '') + pct + '%（戦闘中）');
    });
    if (sk.recoilPct) parts.push('反動で与ダメージの' + Math.round(sk.recoilPct * m) + '%を自分も受ける');
    if (sk.dot) parts.push('相手に継続ダメージ（最大体力の' + Math.round(sk.dot.pct * m) + '%×' + sk.dot.turns + '回）');
    if (sk.regen) parts.push('継続回復（最大体力の' + Math.round(sk.regen.pct * m) + '%×' + sk.regen.turns + '回）');
    if (sk.invuln) parts.push('次の' + sk.invuln + '回のダメージを無効化');
    if (sk.addNoop) parts.push('相手のデッキに「何もしない」カードを' + sk.addNoop + '枚混ぜる（この戦闘のみ）');
    if (sk.noop) parts.push('何も起きない（この戦闘のみの一時カード）');
    if (sk.once) parts.push('1回限り（使ったらその戦闘中は消滅し、次の戦闘で使用済みに入る）');
    return parts.join('／');
  }
  function cardNameHTML(card) {
    const sk = skillOf(card);
    return esc(sk.name) +
      (card.lv > 0 ? '<span class="lv-tag">+' + card.lv + '</span>' : '') +
      '<span class="rarity" style="color:' + RARITY[sk.rarity].color + '">' + sk.rarity + '</span>' +
      (sk.once ? '<span class="once-tag">1回限り</span>' : '') +
      (sk.unique && !sk.noop ? '<span class="once-tag" style="background:#5a3a7a;color:#ecd9ff">ユニーク</span>' : '');
  }

  function passiveCount(id) { return S.passives.filter(function (p) { return p === id; }).length; }
  function effMaxHp() { return S.stats.hpMax + 25 * passiveCount('vital') + 40 * passiveCount('giant'); }
  function effStats() {
    const s = S.stats;
    return {
      atk: Math.round(s.atk * Math.pow(1.10, passiveCount('power')) * Math.pow(1.05, passiveCount('battlemage'))),
      matk: Math.round(s.matk * Math.pow(1.10, passiveCount('mpower')) * Math.pow(1.05, passiveCount('battlemage'))),
      def: Math.round(s.def * Math.pow(1.15, passiveCount('iron')) * Math.pow(1.08, passiveCount('bulwark'))),
      mdef: Math.round(s.mdef * Math.pow(1.15, passiveCount('ward')) * Math.pow(1.08, passiveCount('bulwark'))),
      spd: Math.round(s.spd * Math.pow(1.10, passiveCount('swift')))
    };
  }

  // デッキは山札（未使用）と使用済みに分かれ、使用状況は次の戦闘に持ち越す。
  // 山札が空になっても戦闘外では戻さない。次の戦闘で1行動使ってシャッフルする。
  function gainCard(card) {
    S.deck.push(card);
    // 山札のランダムな位置に混ぜる
    S.drawPile.splice(rand(S.drawPile.length + 1), 0, card);
  }
  function removeCard(card) {
    S.deck = S.deck.filter(function (c) { return c.uid !== card.uid; });
    S.drawPile = S.drawPile.filter(function (c) { return c.uid !== card.uid; });
    S.usedPile = S.usedPile.filter(function (c) { return c.uid !== card.uid; });
  }

  // 進行状況の保存・再開。GRAVITYではlocalStorageがアプリ終了で消えるため、
  // 再起動後も残るCache APIとcookieにも同じ内容を控える（読む時は一番新しいもの）
  const SAVE_COOKIE = 'tower_of_two_choices_save';
  const SAVE_CACHE = 'tower-of-two-choices-save-v1';
  function saveCacheKey() { return location.origin + '/tower-of-two-choices-save'; }
  function saveRun(choices) {
    if (!S || S.stats.hp <= 0) return;
    const json = JSON.stringify({
      floor: S.floor, gold: S.gold, stats: S.stats, deck: S.deck,
      choices: choices || null,
      drawUids: S.drawPile.map(function (c) { return c.uid; }),
      usedUids: S.usedPile.map(function (c) { return c.uid; }),
      passives: S.passives, deleteCount: S.deleteCount, kills: S.kills,
      uidCounter: uidCounter, savedAt: Date.now()
    });
    try { localStorage.setItem('tower-save', json); } catch (e) {}
    try {
      // cookieは約4KBまで。収まる時だけ控える
      const enc = encodeURIComponent(json);
      if (enc.length < 3500) {
        document.cookie = SAVE_COOKIE + '=' + enc + '; max-age=' + (60 * 60 * 24 * 30) + '; path=/; SameSite=Lax';
      } else {
        document.cookie = SAVE_COOKIE + '=; max-age=0; path=/; SameSite=Lax';
      }
    } catch (e) {}
    try {
      if (window.caches) {
        caches.open(SAVE_CACHE).then(function (c) {
          return c.put(saveCacheKey(), new Response(json, { headers: { 'Content-Type': 'application/json' } }));
        }).catch(function () {});
      }
    } catch (e) {}
  }
  function validSave(d) {
    return (d && d.floor >= 1 && d.stats && d.stats.hp > 0 && Array.isArray(d.deck)) ? d : null;
  }
  function parseSave(text) {
    try { return validSave(JSON.parse(text || 'null')); } catch (e) { return null; }
  }
  function loadSaveData() {
    const candidates = [];
    try { candidates.push(parseSave(localStorage.getItem('tower-save'))); } catch (e) {}
    try {
      const m = document.cookie.match(new RegExp('(?:^|; )' + SAVE_COOKIE + '=([^;]*)'));
      if (m) candidates.push(parseSave(decodeURIComponent(m[1])));
    } catch (e) {}
    let best = null;
    candidates.forEach(function (d) {
      if (d && (!best || (d.savedAt || 0) > (best.savedAt || 0))) best = d;
    });
    if (!window.caches) return Promise.resolve(best);
    const fromCache = caches.open(SAVE_CACHE)
      .then(function (c) { return c.match(saveCacheKey()); })
      .then(function (res) { return res ? res.text() : null; })
      .then(function (text) {
        const d = parseSave(text);
        if (d && (!best || (d.savedAt || 0) > (best.savedAt || 0))) return d;
        return best;
      })
      .catch(function () { return best; });
    // Cache読み込みが返らない環境でもタイトルを止めない
    return Promise.race([
      fromCache,
      new Promise(function (resolve) { setTimeout(function () { resolve(best); }, 1500); })
    ]);
  }
  function clearSave() {
    try { localStorage.removeItem('tower-save'); } catch (e) {}
    try { document.cookie = SAVE_COOKIE + '=; max-age=0; path=/; SameSite=Lax'; } catch (e) {}
    try {
      if (window.caches) {
        caches.open(SAVE_CACHE).then(function (c) { return c.delete(saveCacheKey()); }).catch(function () {});
      }
    } catch (e) {}
  }
  function resumeRun(d) {
    scoreSent = false;
    const byUid = {};
    d.deck.forEach(function (c) { byUid[c.uid] = c; });
    const pile = function (uids) {
      return (uids || []).map(function (u) { return byUid[u]; }).filter(Boolean);
    };
    let draw = pile(d.drawUids), used = pile(d.usedUids);
    // 山札にも使用済みにもいないカードは使用済みへ（念のため）
    d.deck.forEach(function (c) {
      if (draw.indexOf(c) < 0 && used.indexOf(c) < 0) used.push(c);
    });
    uidCounter = Math.max(d.uidCounter || 1, 1);
    S = {
      floor: d.floor, gold: d.gold, stats: d.stats, deck: d.deck,
      drawPile: draw, usedPile: used, passives: d.passives || [],
      deleteCount: d.deleteCount || 0, kills: d.kills || 0, onAction: null,
      savedChoices: (Array.isArray(d.choices) && d.choices.length === 2) ? d.choices : null
    };
  }

  function newRun() {
    scoreSent = false;
    const deck = [makeCard('normal', 'initial'), makeCard('normal', 'initial'), makeCard('normal', 'initial'),
                  makeCard('normal', 'initial'), makeCard('normal', 'initial')];
    S = {
      floor: 1,
      gold: 50,
      stats: { hpMax: 120, hp: 120, atk: 22, matk: 22, def: 10, mdef: 10, spd: 100 },
      deck: deck,
      drawPile: shuffle(deck),
      usedPile: [],
      passives: [],
      deleteCount: 0,
      kills: 0,
      onAction: null
    };
  }

  // ================= 画面共通 =================
  function appEl() { return document.getElementById('app'); }
  function render(html) {
    // detailRegistryはタイル生成時に登録されるため、ここでは消さない
    closeOverlay();
    appEl().innerHTML = '<div class="wrap">' + html + '</div>';
  }
  function hudHTML() {
    const max = effMaxHp();
    const pct = Math.max(0, Math.min(100, S.stats.hp / max * 100));
    return '<div class="hud">' +
      '<div class="hud-top"><span>🏰 第' + S.floor + '階層</span><span class="gold">💰 ' + S.gold + 'G</span></div>' +
      '<div class="hpbar"><div class="hpfill" style="width:' + pct + '%"></div></div>' +
      '<div class="hptext">❤️ 体力 ' + Math.max(0, S.stats.hp) + ' / ' + max + '</div>' +
      '<div class="hud-btns">' +
      '<button class="small-btn" data-act="show-status">📊 ステータス</button>' +
      '<button class="small-btn" data-act="show-deck">🃏 デッキ</button>' +
      '<button class="small-btn" data-act="show-passives">✨ パッシブ</button>' +
      '<button class="small-btn gear-btn" data-act="show-settings">⚙️</button></div></div>';
  }

  // アイコンタイル。タップで詳細ポップアップ、決定ボタンで act を確定する。
  function skillTile(card, opts) {
    opts = opts || {};
    const sk = skillOf(card);
    const key = (opts.act || 'detail') + ':' + (opts.val !== undefined ? opts.val : card.uid);
    detailRegistry[key] = {
      act: opts.act, val: opts.val,
      icon: SKILL_ICONS[card.skillId] || '🃏',
      titleHTML: cardNameHTML(card),
      desc: skillDesc(card) + (opts.extraDesc ? '<br>' + opts.extraDesc : ''),
      confirmLabel: opts.confirmLabel,
      confirmDisabled: !!opts.disabled
    };
    return '<button class="tile' + (opts.small ? ' small' : '') + (opts.gray ? ' gray' : '') +
      (opts.sold ? ' sold' : '') + '" style="border-color:' + RARITY[sk.rarity].color + '"' +
      ' data-act="detail" data-val="' + key + '">' +
      (sk.once ? '<span class="t-once">1回</span>' : '') +
      '<span class="t-rarity" style="color:' + RARITY[sk.rarity].color + '">' + sk.rarity + '</span>' +
      '<div class="t-icon">' + (SKILL_ICONS[card.skillId] || '🃏') + '</div>' +
      '<div class="t-name">' + esc(sk.name) + (card.lv ? ' +' + card.lv : '') + '</div>' +
      (opts.sub ? '<div class="t-sub">' + opts.sub + '</div>' : '') + '</button>';
  }
  function passiveTile(p, opts) {
    opts = opts || {};
    const key = (opts.act || 'detail') + ':' + (opts.val !== undefined ? opts.val : p.id);
    const owned = passiveCount(p.id);
    detailRegistry[key] = {
      act: opts.act, val: opts.val, icon: p.icon,
      titleHTML: esc(p.name) + (owned ? '（所持×' + owned + '）' : ''),
      desc: esc(p.desc) + (opts.extraDesc ? '<br>' + opts.extraDesc : ''),
      confirmLabel: opts.confirmLabel,
      confirmDisabled: !!opts.disabled
    };
    return '<button class="tile' + (opts.small ? ' small' : '') + (opts.sold ? ' sold' : '') + '"' +
      ' data-act="detail" data-val="' + key + '">' +
      '<div class="t-icon">' + p.icon + '</div>' +
      '<div class="t-name">' + esc(p.name) + (owned ? ' ×' + owned : '') + '</div>' +
      (opts.sub ? '<div class="t-sub">' + opts.sub + '</div>' : '') + '</button>';
  }
  function showDetail(key) {
    const info = detailRegistry[key];
    if (!info) return;
    currentDetail = info;
    closeOverlay();
    appEl().insertAdjacentHTML('beforeend',
      '<div class="overlay center" id="overlay" data-act="close-overlay">' +
      '<div class="detail-panel" data-act="detail-panel">' +
      '<div class="d-icon">' + info.icon + '</div>' +
      '<div class="d-name">' + info.titleHTML + '</div>' +
      '<div class="d-desc">' + info.desc + '</div>' +
      (info.confirmLabel
        ? '<button class="big-btn" data-act="confirm-detail" ' + (info.confirmDisabled ? 'disabled' : '') + '>' + info.confirmLabel + '</button>'
        : '') +
      '<button class="sub-btn" data-act="close-overlay">閉じる</button>' +
      '</div></div>');
  }

  function waitAct(act) {
    return new Promise(function (resolve, reject) {
      waiter = { act: act, resolve: resolve };
      retireReject = reject;
    });
  }
  function dispatch(act, val) {
    if (waiter && waiter.act === act) {
      const w = waiter; waiter = null;
      w.resolve(val);
    } else if (S && S.onAction) {
      S.onAction(act, val);
    }
  }
  function onClick(e) {
    const btn = e.target.closest('[data-act]');
    if (!btn || btn.disabled) return;
    const act = btn.getAttribute('data-act');
    const val = btn.getAttribute('data-val');
    if (act === 'detail-panel') return;
    ensureAudio();
    if (act === 'detail') { sfx('click'); showDetail(val); return; }
    if (act === 'close-overlay') { sfx('cancel'); closeOverlay(); currentDetail = null; return; }
    if (act === 'confirm-detail') {
      sfx('confirm');
      const info = currentDetail;
      closeOverlay(); currentDetail = null;
      if (info && info.act) dispatch(info.act, info.val);
      return;
    }
    if (act === 'show-status') { sfx('click'); showStatusOverlay(); return; }
    if (act === 'show-deck') { sfx('click'); showDeckOverlay(); return; }
    if (act === 'show-passives') { sfx('click'); showPassiveOverlay(); return; }
    if (act === 'show-settings') { sfx('click'); showSettingsOverlay(); return; }
    if (act === 'setting-sound') {
      SETTINGS.sound = val === 'on'; saveSettings(); showSettingsOverlay(); sfx('confirm');
      return;
    }
    if (act === 'setting-speed') {
      SETTINGS.speed = parseInt(val, 10); saveSettings(); showSettingsOverlay(); sfx('confirm');
      return;
    }
    if (act === 'retire') { sfx('click'); retireConfirm = true; showSettingsOverlay(); return; }
    if (act === 'retire-no') { sfx('cancel'); retireConfirm = false; showSettingsOverlay(); return; }
    if (act === 'retire-yes') {
      sfx('defeat'); retireConfirm = false;
      if (S) S.retire = true;
      closeOverlay();
      if (retireReject) { const r = retireReject; retireReject = null; r('retire'); }
      return;
    }
    if (act === 'choice' || act === 'rest' || act === 'event') sfx('choice');
    else sfx('click');
    dispatch(act, val);
  }
  function closeOverlay() {
    settingsOpen = false;
    retireConfirm = false;
    const ov = document.getElementById('overlay');
    if (ov) ov.remove();
  }
  function overlayHTML(inner) {
    return '<div class="overlay" id="overlay"><div class="wrap" data-act="close-overlay">' +
      '<div class="overlay-panel" data-act="detail-panel">' + inner +
      '<button class="sub-btn" data-act="close-overlay">閉じる</button></div></div></div>';
  }
  function showStatusOverlay() {
    closeOverlay();
    const es = effStats();
    appEl().insertAdjacentHTML('beforeend', overlayHTML(
      '<h2>📊 ステータス</h2><div class="stat-grid">' +
      '<div>❤️ 体力 <b>' + Math.max(0, S.stats.hp) + ' / ' + effMaxHp() + '</b></div>' +
      '<div>💰 ゴールド <b>' + S.gold + 'G</b></div>' +
      '<div>⚔️ 攻撃力 <b>' + es.atk + '</b></div>' +
      '<div>🔮 魔法攻撃力 <b>' + es.matk + '</b></div>' +
      '<div>🛡️ 防御力 <b>' + es.def + '</b></div>' +
      '<div>🧿 魔法防御力 <b>' + es.mdef + '</b></div>' +
      '<div>💨 速度 <b>' + es.spd + '</b></div>' +
      '<div>🏰 階層 <b>第' + S.floor + '階層</b></div></div>'));
  }
  function sortForDisplay(cards) {
    const order = { UR: 0, SR: 1, R: 2, N: 3 };
    return cards.slice().sort(function (a, b) {
      return order[skillOf(a).rarity] - order[skillOf(b).rarity] ||
        skillOf(a).name.localeCompare(skillOf(b).name);
    });
  }
  function showDeckOverlay() {
    closeOverlay();
    const unused = sortForDisplay(S.drawPile);
    const used = sortForDisplay(S.usedPile);
    function grid(cards, gray) {
      if (!cards.length) return '<p class="note">なし</p>';
      return '<div class="tile-grid">' + cards.map(function (c) {
        return skillTile(c, { small: true, gray: gray, val: 'deck-' + c.uid });
      }).join('') + '</div>';
    }
    appEl().insertAdjacentHTML('beforeend', overlayHTML(
      '<h2>🃏 デッキ（全' + S.deck.length + '枚）</h2>' +
      '<p class="note">山札はシャッフルされた順に使う。使い切ったら、次の行動を使って使用済みをシャッフルして戻す。使用状況は次の戦闘にも持ち越す。</p>' +
      '<div class="deck-section">🂠 未使用（山札）' + unused.length + '枚</div>' + grid(unused, false) +
      '<div class="deck-section used">🗑️ 使用済み ' + used.length + '枚</div>' + grid(used, true)));
  }
  function showPassiveOverlay() {
    closeOverlay();
    let body;
    if (!S.passives.length) {
      body = '<p class="note">まだ持っていない。ボス撃破・ショップ・イベントで手に入る。</p>';
    } else {
      const counts = {};
      S.passives.forEach(function (id) { counts[id] = (counts[id] || 0) + 1; });
      body = '<div class="tile-grid cols3">' + Object.keys(counts).map(function (id) {
        return passiveTile(PASSIVE_BY_ID[id], { small: true, val: 'passive-' + id });
      }).join('') + '</div>';
    }
    appEl().insertAdjacentHTML('beforeend', overlayHTML('<h2>✨ パッシブスキル</h2>' + body));
  }
  function confetti(n) {
    const colors = ['#ffd34d', '#ff5ad2', '#57b6ff', '#8ef0c0', '#ff7a3d'];
    for (let i = 0; i < n; i++) {
      const d = document.createElement('div');
      d.className = 'confetti';
      d.style.left = Math.random() * 100 + 'vw';
      d.style.background = colors[rand(colors.length)];
      d.style.animationDuration = (1.2 + Math.random() * 1.3) + 's';
      d.style.animationDelay = (Math.random() * 0.35) + 's';
      document.body.appendChild(d);
      setTimeout(function () { d.remove(); }, 3200);
    }
  }

  // ================= 敵生成・選択肢 =================
  function scaleEnemy(tpl, floor, isBoss) {
    // 1〜100階は1階ごとに5%強化。101階以降は8%、201階以降は11%…と100階ごとに上がる
    let mult = Math.pow(1.05, Math.min(floor, 100) - 1);
    if (floor > 100) {
      let rest = floor - 100, block = 1;
      while (rest > 0) {
        const n = Math.min(rest, 100);
        mult *= Math.pow(1.05 + 0.03 * block, n);
        rest -= n; block++;
      }
    }
    const defMult = 1 + (mult - 1) * 0.7;
    return {
      tplId: tpl.id, name: tpl.name, icon: tpl.icon, isBoss: !!isBoss,
      hp: Math.round(tpl.hp * 0.88 * mult * (isBoss ? 0.85 : 1)),
      atk: Math.round(tpl.atk * 0.58 * mult * (isBoss ? 0.75 : 1)),
      matk: Math.round(tpl.matk * 0.58 * mult * (isBoss ? 0.75 : 1)),
      def: Math.round(tpl.def * defMult),
      mdef: Math.round(tpl.mdef * defMult),
      spd: Math.round(tpl.spd * (1 + floor * 0.008)),
      gold: Math.round((tpl.gold + floor * 4) * (isBoss ? 4 : 1) * (0.9 + Math.random() * 0.2)),
      deckIds: tpl.deck.slice()
    };
  }
  function randomMonster(floor) {
    const eligible = MONSTERS.filter(function (m) { return m.minFloor <= floor; });
    const weights = eligible.map(function (m) { return 1 + Math.max(0, floor - m.minFloor) * 0.04; });
    let total = weights.reduce(function (a, b) { return a + b; }, 0);
    let r = Math.random() * total;
    for (let i = 0; i < eligible.length; i++) { r -= weights[i]; if (r <= 0) return eligible[i]; }
    return eligible[eligible.length - 1];
  }

  // 100階ごとに現れる自分のコピー（ステータスもデッキもそのまま、体力は全快）
  function makeMirrorEnemy() {
    const es = effStats();
    return {
      tplId: 'mirror', name: 'あなたのコピー', icon: '🪞', isBoss: true, isMirror: true,
      hp: effMaxHp(), atk: es.atk, matk: es.matk, def: es.def, mdef: es.mdef, spd: es.spd,
      gold: 500 + S.floor * 10,
      deckIds: S.deck.map(function (c) { return c.skillId; }),
      deckCards: S.deck.map(function (c) { return { skillId: c.skillId, lv: c.lv }; })
    };
  }

  const SLOT_TYPES = ['rest', 'battle', 'event', 'shop'];
  function genChoices() {
    if (S.floor % 100 === 0) {
      return [0, 1].map(function () { return { type: 'mirror', enemy: makeMirrorEnemy() }; });
    }
    if (S.floor % 10 === 0) {
      return shuffle(BOSSES).slice(0, 2).map(function (b) {
        return { type: 'boss', enemy: scaleEnemy(b, S.floor, true) };
      });
    }
    return [0, 1].map(function () {
      const type = pick(SLOT_TYPES);
      const slot = { type: type };
      if (type === 'battle') slot.enemy = scaleEnemy(randomMonster(S.floor), S.floor, false);
      return slot;
    });
  }
  function slotHTML(slot, i) {
    let icon, name, desc, cls = 'choice';
    if (slot.type === 'rest') { icon = '🛏️'; name = '休息'; desc = '回復・トレーニング・スキル強化のどれかひとつ。'; }
    else if (slot.type === 'event') { icon = '❓'; name = 'イベント'; desc = '何が起きるか分からない。運次第。'; }
    else if (slot.type === 'shop') { icon = '🏪'; name = 'ショップ'; desc = 'スキルカードとパッシブスキルを買える。'; }
    else if (slot.type === 'battle') {
      icon = slot.enemy.icon; name = '戦闘<br>' + slot.enemy.name;
      desc = '勝てば相手のスキルを1枚もらえる。';
    } else if (slot.type === 'mirror') {
      icon = '🪞'; name = '🪞 鏡の試練<br>' + slot.enemy.name; cls += ' boss';
      desc = 'ステータスもデッキもあなたと同じ。倒せばスキルとパッシブがもらえる。';
    } else {
      icon = slot.enemy.icon; name = '👑 ボス<br>' + slot.enemy.name; cls += ' boss';
      desc = '倒せばボスのスキルとパッシブがもらえる。';
    }
    return '<button class="' + cls + '" data-act="choice" data-val="' + i + '">' +
      '<div class="c-icon">' + icon + '</div><div class="c-name">' + name + '</div>' +
      '<div class="c-desc">' + desc + '</div></button>';
  }

  async function mainLoop() {
    try {
    while (S.stats.hp > 0 && !S.retire) {
      // 再開時は保存済みの選択肢をそのまま出す（リセマラ防止）
      const choices = S.savedChoices || genChoices();
      S.savedChoices = null;
      saveRun(choices);
      const isBoss = S.floor % 10 === 0;
      const isMirror = S.floor % 100 === 0;
      const bossIn = 10 - (S.floor % 10);
      render(hudHTML() +
        '<div class="panel center"><h2>' + (isMirror ? '🪞 ' + S.floor + '階層、鏡の試練！自分のコピーと戦え' : isBoss ? '👑 ボス部屋！どちらのボスと戦う？' : '右か、左か。どちらへ進む？') + '</h2>' +
        (isBoss ? '' : '<div class="note">ボス部屋まであと' + bossIn + '階層</div>') + '</div>' +
        '<div class="choices-row">' + choices.map(slotHTML).join('') + '</div><div class="spacer"></div>');
      const idx = parseInt(await waitAct('choice'), 10);
      const slot = choices[idx];
      if (slot.type === 'rest') await doRest();
      else if (slot.type === 'event') await doEvent();
      else if (slot.type === 'shop') await doShop();
      else await doBattle(slot.enemy);
      if (S.stats.hp > 0 && !S.retire) S.floor++;
    }
    } catch (e) {
      if (e !== 'retire') throw e;
    }
    if (S.retire) {
      S.retire = false;
      S.inBattle = false;
      S.stats.hp = 0;
      sfx('defeat');
      render(hudHTML() + '<div class="panel grow center"><div style="font-size:76px">🏳️</div><h2>' +
        'リタイアした…</h2><p class="note">到達階層 ' + S.floor + '階で挑戦を終えた。</p></div>' +
        '<button class="big-btn" data-act="continue">……</button>');
      await waitAct('continue');
    }
    await gameOver();
  }

  async function gameOver() {
    clearSave();
    const score = S.floor;
    render('<div class="spacer"></div><div class="panel center">' +
      '<div style="font-size:60px">💀</div><h2>力尽きた…</h2>' +
      '<div class="note">到達階層</div><div class="result-floor">' + score + '階</div>' +
      '<div class="note">倒した敵：' + S.kills + '体／所持ゴールド：' + S.gold + 'G<br>デッキ：' + S.deck.length + '枚／パッシブ：' + S.passives.length + '個</div></div>' +
      '<button class="big-btn" data-act="retry">もう一度挑戦する</button><div class="spacer"></div>');
    setTimeout(function () { reportScore(score); }, 500);
    await waitAct('retry');
    newRun();
    await mainLoop();
  }

  // ================= 休息 =================
  async function doRest() {
    render(hudHTML() +
      '<div class="panel center"><h2>🛏️ 休息</h2><p class="note">どれかひとつを選ぼう。</p></div>' +
      '<div class="choices-row">' +
      '<button class="choice" data-act="rest" data-val="heal"><div class="c-icon">💚</div><div class="c-name">回復</div>' +
      '<div class="c-desc">体力が最大値の半分（' + Math.floor(effMaxHp() / 2) + '）回復する。<br>現在 ' + S.stats.hp + ' / ' + effMaxHp() + '</div></button>' +
      '<button class="choice" data-act="rest" data-val="training"><div class="c-icon">🏋️</div><div class="c-name">トレーニング</div>' +
      '<div class="c-desc">ルーレットで全ステータスが上がる。+15を狙え！</div></button>' +
      '<button class="choice" data-act="rest" data-val="upgrade" ' + (S.deck.length ? '' : 'disabled') + '><div class="c-icon">⬆️</div><div class="c-name">スキル強化</div>' +
      '<div class="c-desc">スキルカード1枚を強化して、倍率や効果を上げる。</div></button></div><div class="spacer"></div>');
    const v = await waitAct('rest');
    if (v === 'heal') {
      S.stats.hp = Math.min(effMaxHp(), S.stats.hp + Math.floor(effMaxHp() / 2));
      sfx('heal');
      render(hudHTML() + '<div class="panel grow center"><div style="font-size:52px">💚</div><h2>体力が回復した！</h2>' +
        '<p class="note">体力 ' + S.stats.hp + ' / ' + effMaxHp() + '</p></div>' +
        '<button class="big-btn" data-act="continue">進む</button>');
      await waitAct('continue');
    } else if (v === 'training') {
      await doTraining();
    } else {
      await upgradeCard();
    }
  }

  async function upgradeCard() {
    const usedUids = {};
    S.usedPile.forEach(function (c) { usedUids[c.uid] = true; });
    render(hudHTML() +
      '<div class="panel center"><h2>⬆️ スキル強化</h2><p class="note">強化したいカードをタップして詳細を確認。</p></div>' +
      '<div class="tile-grid">' + sortForDisplay(S.deck).map(function (c) {
        const after = Object.assign({}, c, { lv: c.lv + 1 });
        return skillTile(c, {
          small: true, gray: !!usedUids[c.uid],
          act: 'upgrade', val: c.uid, confirmLabel: 'このカードを強化する',
          extraDesc: '強化後：' + skillDesc(after)
        });
      }).join('') + '</div><div class="spacer"></div>');
    const uid = parseInt(await waitAct('upgrade'), 10);
    const card = S.deck.find(function (c) { return c.uid === uid; });
    card.lv++;
    render(hudHTML() + '<div class="panel grow center"><div style="font-size:52px">' +
      (SKILL_ICONS[card.skillId] || '⬆️') + '</div><h2>' + esc(skillOf(card).name) + ' +' + card.lv + ' に強化！</h2>' +
      '<p class="note">' + skillDesc(card) + '</p></div>' +
      '<button class="big-btn" data-act="continue">進む</button>');
    confetti(24); sfx('tier1');
    await waitAct('continue');
  }

  // ================= トレーニング =================
  function rollTraining() {
    let r = Math.random() * 136;
    for (let v = 0; v <= 15; v++) { r -= (16 - v); if (r <= 0) return v; }
    return 15;
  }
  function tierOf(v) { return v >= 15 ? 3 : (v >= 10 ? 2 : (v >= 5 ? 1 : 0)); }

  async function doTraining() {
    const bonus = passiveCount('training');
    const rolls = {};
    STAT_KEYS.forEach(function (k) { rolls[k] = rollTraining() + bonus; });
    render(hudHTML() + '<div class="panel grow center"><h2>🏋️ トレーニング！</h2>' +
      '<p class="note">ルーレットで全ステータスが上がる…！</p>' +
      '<div class="roulette">' + STAT_KEYS.map(function (k) {
        return '<div class="r-box" id="rbox-' + k + '"><div class="r-label">' + STAT_LABEL[k] + '</div>' +
          '<div class="r-num" id="rnum-' + k + '">?</div></div>';
      }).join('') + '</div><div id="train-footer"></div></div>');
    let tickCount = 0;
    const spin = setInterval(function () {
      if (++tickCount % 2 === 0) sfx('tick');
      STAT_KEYS.forEach(function (k) {
        const el = document.getElementById('rnum-' + k);
        if (el && !el.dataset.done) el.textContent = '+' + rand(16);
      });
    }, 80);
    await sleep(1150);
    clearInterval(spin);
    let maxRoll = 0;
    for (const k of STAT_KEYS) {
      const el = document.getElementById('rnum-' + k);
      const box = document.getElementById('rbox-' + k);
      if (el) { el.dataset.done = '1'; el.textContent = '+' + rolls[k]; }
      if (box) box.classList.add('tier' + tierOf(rolls[k]));
      sfx('tier' + tierOf(rolls[k]));
      maxRoll = Math.max(maxRoll, rolls[k]);
      if (rolls[k] >= 15) {
        const banner = document.createElement('div');
        banner.className = 'big-banner';
        banner.textContent = '+' + rolls[k] + '!!';
        document.body.appendChild(banner);
        setTimeout(function () { banner.remove(); }, 1050);
        confetti(70);
      } else if (rolls[k] >= 10) {
        confetti(26);
      }
      await sleep(rolls[k] >= 10 ? 650 : 320);
    }
    S.stats.hpMax += rolls.hp;
    S.stats.hp = Math.min(effMaxHp(), S.stats.hp + rolls.hp);
    S.stats.atk += rolls.atk;
    S.stats.matk += rolls.matk;
    S.stats.def += rolls.def;
    S.stats.mdef += rolls.mdef;
    S.stats.spd += rolls.spd;
    const footer = document.getElementById('train-footer');
    if (footer) {
      footer.innerHTML = '<p class="note">' +
        (maxRoll >= 15 ? '🌈 伝説級の成長だ！！' : maxRoll >= 10 ? '✨ 素晴らしい成長！' : maxRoll >= 5 ? 'いい感じに鍛えられた。' : '……あまり成長しなかった。') +
        '</p><button class="big-btn" data-act="continue">進む</button>';
    }
    await waitAct('continue');
  }

  // プレイヤー表示（グラちゃん／宇宙飛行士）。画像ではなく軽量なSVG描画で、背景は透明。
  const PLAYER_SVG =
    '<svg viewBox="0 0 200 256" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="グラちゃん">' +
    // 腕（左は横に上げ、右は斜め下へ）
    '<path d="M60 154 L26 136 Q12 128 10 141 Q9 154 26 161 L56 172 Z" fill="#ffffff" stroke="#111111" stroke-width="5" stroke-linejoin="round"/>' +
    '<path d="M140 152 L176 184 Q190 195 193 183 Q195 170 178 158 L146 142 Z" fill="#ffffff" stroke="#111111" stroke-width="5" stroke-linejoin="round"/>' +
    // 胴体から下半身まで一体のスーツ（下端は波型で、ブーツはない）
    '<path d="M57 148 L143 148 L150 190 Q159 228 142 246 Q122 258 106 236 Q100 226 94 236 Q78 258 58 246 Q41 228 50 190 Z" fill="#ffffff" stroke="#111111" stroke-width="5" stroke-linejoin="round"/>' +
    // 胸のパネル
    '<path d="M76 162 L124 162 Q134 162 135 174 L136 192 Q136 204 124 204 L76 204 Q64 204 64 192 L65 174 Q66 162 76 162 Z" fill="#f2d5a7" stroke="#111111" stroke-width="4" stroke-linejoin="round"/>' +
    '<circle cx="80" cy="180" r="6.5" fill="none" stroke="#111111" stroke-width="4"/>' +
    '<path d="M90 204 L92 194 Q93 188 100 188 Q107 188 108 194 L110 204 Z" fill="#f7e3bd" stroke="#111111" stroke-width="4" stroke-linejoin="round"/>' +
    // ヘルメット横のパッド
    '<rect x="7" y="60" width="27" height="56" rx="11" fill="#f2d5a7" stroke="#111111" stroke-width="4"/>' +
    '<rect x="166" y="60" width="27" height="56" rx="11" fill="#f2d5a7" stroke="#111111" stroke-width="4"/>' +
    // ヘルメット
    '<circle cx="100" cy="77" r="67" fill="#ffffff" stroke="#111111" stroke-width="5"/>' +
    // バイザー
    '<ellipse cx="100" cy="80" rx="49" ry="47" fill="#111111"/>' +
    '<circle cx="82" cy="51" r="7.5" fill="#ffffff"/>' +
    '<path d="M107 47 A39 39 0 0 1 140 83" fill="none" stroke="#ffffff" stroke-width="6.5" stroke-linecap="round"/>' +
    // 首元のリング
    '<rect x="56" y="139" width="88" height="13" rx="4" fill="#f2d5a7" stroke="#111111" stroke-width="4"/>' +
    '</svg>';

  // ================= 戦闘 =================
  // 山札はシャッフル済みの順に使い、使用済みへ送る。山札が空になったら
  // 使用済みをシャッフルして山札に戻す。プレイヤーの山札・使用済みは
  // 次の戦闘に持ち越す（S.drawPile / S.usedPile を直接使う）。
  function makeFighter(name, icon, hp, maxHp, stats, drawPile, usedPile, isPlayer) {
    return {
      name: name, icon: icon, hp: hp, maxHp: maxHp, stats: stats,
      draw: drawPile, used: usedPile, gone: [], isPlayer: isPlayer,
      dots: [], regens: [], invulnHits: 0,
      mods: { atk: 0, matk: 0, def: 0, mdef: 0, spd: 0 },
      nextTime: 0
    };
  }
  function effStat(f, key) {
    return Math.max(0, f.stats[key] * (1 + f.mods[key] / 100));
  }

  async function doBattle(enemy) {
    S.inBattle = true;
    S.retire = false;
    const es = effStats();
    const player = makeFighter('あなた', '🦸', S.stats.hp, effMaxHp(),
      { atk: es.atk, matk: es.matk, def: es.def, mdef: es.mdef, spd: es.spd },
      S.drawPile, S.usedPile, true);
    const foe = makeFighter(enemy.name, enemy.icon, enemy.hp, enemy.hp,
      { atk: enemy.atk, matk: enemy.matk, def: enemy.def, mdef: enemy.mdef, spd: enemy.spd },
      shuffle(enemy.deckCards
        ? enemy.deckCards.map(function (c) { const card = makeCard(c.skillId, 'enemy'); card.lv = c.lv; return card; })
        : enemy.deckIds.map(function (id) { return makeCard(id, 'enemy'); })), [], false);
    player.interval = 1000 / Math.max(1, effStat(player, 'spd'));
    player.nextTime = player.interval;
    if (passiveCount('first') > 0) player.nextTime *= Math.pow(0.5, passiveCount('first'));
    foe.interval = 1000 / Math.max(1, effStat(foe, 'spd'));
    foe.nextTime = foe.interval;

    let banner = (enemy.isBoss ? '👑 ボスの' : '') + enemy.name + 'が現れた！';
    let lastHit = null;      // {target:'player'|'foe', text}
    let actingSide = null;   // 'player'|'foe'
    let skillPop = null;     // {side, card}
    let actions = 0;
    let simNow = 0;

    function intervalOf(f) { return 1000 / Math.max(1, effStat(f, 'spd')); }
    function atbPct(f, t) {
      return Math.max(0, Math.min(100, (1 - (f.nextTime - t) / (f.interval || intervalOf(f))) * 100));
    }
    function actorHTML(f, side) {
      const pct = Math.max(0, Math.min(100, f.hp / f.maxHp * 100));
      const hit = lastHit && lastHit.target === side;
      const spriteCls = 'sprite' + (enemy.isBoss && side === 'foe' ? ' boss-sprite' : '') +
        (hit ? ' hurt' : (actingSide === side ? (side === 'player' ? ' lunge-p' : ' lunge-e') : ''));
      return '<div class="actor ' + side + '">' +
        (skillPop && skillPop.side === side
          ? '<div class="skill-pop">' + (SKILL_ICONS[skillPop.card.skillId] || '🃏') + ' ' +
            esc(skillOf(skillPop.card).name) + (skillPop.card.lv ? ' +' + skillPop.card.lv : '') + '</div>'
          : '') +
        (hit ? '<div class="dmg-pop">' + esc(lastHit.text) + '</div>' : '') +
        '<div class="' + spriteCls + '">' + (side === 'player' || enemy.isMirror ? PLAYER_SVG : f.icon) + '</div>' +
        '<div class="actor-name">' + esc(f.name) + '</div>' +
        '<div class="hpbar"><div class="hpfill' + (f.isPlayer ? '' : ' foe') + '" style="width:' + pct + '%"></div></div>' +
        '<div class="actor-hp">❤️ ' + Math.max(0, Math.ceil(f.hp)) + ' / ' + f.maxHp + '</div>' +
        '<div class="atb"><div class="atb-fill" id="atb-' + side + '" style="width:' + atbPct(f, simNow) + '%"></div></div>' +
        '<div class="atb-label">行動バー</div></div>';
    }
    function miniCardHTML(c, cls) {
      const sk = skillOf(c);
      return '<div class="mini-card ' + cls + '" style="border-color:' +
        (cls === 'next' ? '#ffd34d' : RARITY[sk.rarity].color) + '">' +
        '<div class="m-icon">' + (SKILL_ICONS[c.skillId] || '🃏') + '</div>' +
        '<div class="m-name">' + esc(sk.name) + (c.lv ? ' +' + c.lv : '') + '</div></div>';
    }
    function deckQueueHTML() {
      let cards = player.draw.map(function (c, i) {
        return miniCardHTML(c, i === 0 ? 'next' : '');
      }).join('');
      if (!player.draw.length) cards = '<div class="mini-card"><div class="m-icon">🂠</div><div class="m-name">シャッフル</div></div>';
      const used = player.used.map(function (c) { return miniCardHTML(c, 'used'); }).join('');
      return '<div class="deck-queue"><div class="dq-label">🃏 あなたのデッキ（左から使う順）　山札 ' +
        player.draw.length + '枚／使用済み ' + player.used.length + '枚</div>' +
        '<div class="dq-row">' + cards +
        (used ? '<div class="dq-sep">使用済み</div>' + used : '') + '</div></div>';
    }
    function drawBattle() {
      render(hudHTML() +
        '<div class="arena' + (enemy.isBoss ? ' boss-arena' : '') + '"><div class="stage">' +
        actorHTML(player, 'player') + actorHTML(foe, 'foe') + '</div></div>' +
        '<div class="battle-banner">' + esc(banner) + '</div>' +
        deckQueueHTML());
    }
    function syncPlayerPiles() {
      S.drawPile = player.draw.filter(function (c) { return !c.temp; });
      S.usedPile = player.used.concat(player.gone).filter(function (c) { return !c.temp; });
    }
    // 行動バーを進めながら待つ
    async function waitTurn(ms, fromT, toT) {
      const total = ms / SETTINGS.speed;
      let elapsed = 0;
      await new Promise(function (resolve) {
        const iv = setInterval(function () {
          if (settingsOpen) return;
          elapsed += 50;
          const t = fromT + (toT - fromT) * Math.min(1, elapsed / total);
          const pe = document.getElementById('atb-player');
          const fe = document.getElementById('atb-foe');
          if (pe) pe.style.width = atbPct(player, t) + '%';
          if (fe) fe.style.width = atbPct(foe, t) + '%';
          if (elapsed >= total) { clearInterval(iv); simNow = toT; resolve(); }
        }, 50);
      });
    }

    sfx(enemy.isBoss ? 'boss' : 'encounter');
    drawBattle();
    await waitTurn(1050, 0, Math.min(player.nextTime, foe.nextTime));

    while (player.hp > 0 && foe.hp > 0 && !S.retire) {
      const attacker = player.nextTime <= foe.nextTime ? player : foe;
      const defender = attacker === player ? foe : player;
      const atkSide = attacker.isPlayer ? 'player' : 'foe';
      const defSide = defender.isPlayer ? 'player' : 'foe';
      actions++;
      lastHit = null;
      skillPop = null;
      actingSide = null;
      // 継続回復・継続ダメージは自分の行動開始時に発動する
      if (attacker.regens.length) {
        let healSum = 0;
        attacker.regens = attacker.regens.filter(function (r) {
          healSum += Math.round(attacker.maxHp * r.pct / 100);
          return --r.turns > 0;
        });
        if (healSum > 0 && attacker.hp > 0) {
          attacker.hp = Math.min(Math.max(attacker.maxHp, attacker.hp), attacker.hp + healSum);
          banner = attacker.name + 'は継続回復で' + healSum + '回復した。';
          lastHit = { target: atkSide, text: '+' + healSum };
          sfx('heal'); drawBattle(); await sleep(650);
        }
      }
      if (attacker.dots.length && attacker.hp > 0) {
        let dotSum = 0;
        attacker.dots = attacker.dots.filter(function (d) {
          dotSum += Math.max(1, Math.round(attacker.maxHp * d.pct / 100 * (attacker.isPlayer ? Math.pow(0.5, passiveCount('sturdy')) : 1)));
          return --d.turns > 0;
        });
        if (dotSum > 0) {
          attacker.hp -= dotSum;
          banner = attacker.name + 'は継続ダメージで' + dotSum + 'ダメージを受けた。';
          lastHit = { target: atkSide, text: String(dotSum) };
          sfx('debuff'); drawBattle(); await sleep(650);
          if (attacker.hp <= 0) { syncPlayerPiles(); break; }
        }
      }
      lastHit = null;
      skillPop = null;
      actingSide = atkSide;
      simNow = attacker.nextTime;

      if (actions > 200) {
        const fatigue = Math.ceil((actions - 200) * 2);
        attacker.hp -= fatigue;
        banner = attacker.name + 'は疲労で' + fatigue + 'ダメージ！';
        lastHit = { target: atkSide, text: String(fatigue) };
        if (attacker.hp <= 0) { drawBattle(); break; }
      }

      // 山札の左端（先頭）から1枚使う。通常カードは使用済みへ送る。
      // 山札が0枚になったら、次の行動を使って使用済みをシャッフルして戻す（リセットで1行動消費）。
      // 1回限りカードはその戦闘中は消滅し、シャッフルにも入らない。
      let card = null;
      let shuffled = false;
      if (attacker.draw.length === 0 && attacker.used.length > 0) {
        attacker.draw = shuffle(attacker.used);
        attacker.used = [];
        shuffled = true;
      } else if (attacker.draw.length > 0) {
        card = attacker.draw.shift();
        // 一時カード（何もしない）は戦闘中は使用済みへ行き、シャッフルで戻る。戦闘終了時に消える
        if (!card.temp && skillOf(card).once) attacker.gone.push(card);
        else attacker.used.push(card);
      }
      syncPlayerPiles();

      if (shuffled) {
        banner = attacker.name + 'はデッキをシャッフルした！';
        sfx('shuffle');
      } else if (!card) {
        banner = attacker.name + 'は何もしない…';
      } else {
        const sk = skillOf(card);
        const m = upMult(card);
        skillPop = { side: atkSide, card: card };
        const notes = [];
        let totalDealt = 0;
        let critHit = false;
        if (sk.mult) {
          const atkStat = sk.kind === 'magic' ? effStat(attacker, 'matk') : effStat(attacker, 'atk');
          const defStat = sk.kind === 'magic' ? effStat(defender, 'mdef') : effStat(defender, 'def');
          const hits = sk.hits || 1;
          for (let h = 0; h < hits && defender.hp > 0; h++) {
            let dmg = atkStat * (sk.mult * m / 100) * (100 / (100 + defStat)) * (0.95 + Math.random() * 0.1);
            let crit = false;
            if (attacker.isPlayer && Math.random() < 0.10 * passiveCount('crit') + 0.05 * passiveCount('gambler')) {
              dmg *= 1.5 + 0.2 * passiveCount('gambler'); crit = true; critHit = true;
            }
            if (attacker.isPlayer) {
              dmg *= Math.pow(1.08, passiveCount('pierce'));
              if (attacker.hp <= attacker.maxHp / 2) dmg *= Math.pow(1.15, passiveCount('avenger'));
            }
            if (defender.isPlayer) dmg *= Math.pow(0.9, passiveCount('guardian')) * Math.pow(0.95, passiveCount('tough'));
            dmg = Math.max(1, Math.round(dmg));
            if (defender.invulnHits > 0) {
              defender.invulnHits--;
              dmg = 0;
              notes.push(defender.name + 'はダメージを無効化した');
            }
            defender.hp -= dmg;
            totalDealt += dmg;
            lastHit = { target: defSide, text: (crit ? '会心 ' : '') + dmg };
            banner = attacker.name + 'の「' + sk.name + (card.lv ? '+' + card.lv : '') + '」！ ' +
              defender.name + 'に' + dmg + 'ダメージ' + (crit ? '（会心！）' : '') +
              (hits > 1 ? '（' + (h + 1) + '撃目）' : '');
            sfx(crit ? 'crit' : (sk.kind === 'magic' ? 'magic' : 'hit'));
            if (hits > 1) { drawBattle(); await sleep(430); }
          }
          if (sk.drainPct && totalDealt > 0 && attacker.hp > 0) {
            const heal = Math.round(totalDealt * sk.drainPct * m / 100);
            attacker.hp = Math.min(Math.max(attacker.maxHp, attacker.hp), attacker.hp + heal);
            notes.push(attacker.name + 'は' + heal + '回復');
          }
          if (attacker.isPlayer && totalDealt > 0 && passiveCount('leech') > 0) {
            const heal = Math.round(totalDealt * 0.05 * passiveCount('leech'));
            if (heal > 0) {
              attacker.hp = Math.min(Math.max(attacker.maxHp, attacker.hp), attacker.hp + heal);
              notes.push('吸血の牙で' + heal + '回復');
            }
          }
          if (defender.isPlayer && totalDealt > 0 && passiveCount('thorn') > 0 && attacker.hp > 0) {
            const reflect = Math.round(totalDealt * 0.10 * passiveCount('thorn'));
            if (reflect > 0) {
              attacker.hp -= reflect;
              notes.push('茨の鎧が' + reflect + '反射');
            }
          }
        }
        if (sk.healPct && attacker.hp > 0) {
          const heal = Math.round(attacker.maxHp * sk.healPct * m / 100 * (attacker.isPlayer ? Math.pow(1.2, passiveCount('healboost')) : 1));
          if (sk.overheal) {
            // 最大体力のX%の値にする。強化で100%を超えれば最大体力を超える
            const before = attacker.hp;
            attacker.hp = Math.max(attacker.hp, heal);
            notes.push(attacker.name + 'の体力が' + Math.ceil(attacker.hp) + 'になった');
            lastHit = { target: atkSide, text: '+' + Math.max(0, Math.ceil(attacker.hp - before)) };
            if (!sk.mult) sfx('heal');
          } else {
          attacker.hp = Math.min(Math.max(attacker.maxHp, attacker.hp), attacker.hp + heal);
          notes.push(attacker.name + 'は体力を' + heal + '回復');
          lastHit = { target: atkSide, text: '+' + heal };
          if (!sk.mult) sfx('heal');
          }
        }
        if (sk.recoilPct && totalDealt > 0 && attacker.hp > 0) {
          const recoil = Math.round(totalDealt * sk.recoilPct * m / 100);
          if (recoil > 0) {
            attacker.hp -= recoil;
            notes.push(attacker.name + 'は反動で' + recoil + 'ダメージ');
          }
        }
        let buffed = false, debuffed = false;
        if (sk.dot && defender.hp > 0) {
          defender.dots.push({ pct: sk.dot.pct * m, turns: sk.dot.turns });
          notes.push(defender.name + 'に継続ダメージ');
          debuffed = true;
        }
        if (sk.regen && attacker.hp > 0) {
          attacker.regens.push({ pct: sk.regen.pct * m, turns: sk.regen.turns });
          notes.push(attacker.name + 'に継続回復');
          buffed = true;
        }
        if (sk.invuln && attacker.hp > 0) {
          attacker.invulnHits += sk.invuln;
          notes.push(attacker.name + 'は' + sk.invuln + '回ダメージ無効');
          buffed = true;
        }
        if (sk.addNoop && defender.hp > 0) {
          for (let n = 0; n < sk.addNoop; n++) {
            const tmp = makeCard('noop', 'temp');
            tmp.temp = true;
            defender.draw.splice(rand(defender.draw.length + 1), 0, tmp);
          }
          notes.push(defender.name + 'のデッキに「何もしない」が混ざった');
          debuffed = true;
        }
        (sk.effects || []).forEach(function (e) {
          const target = e.target === 'self' ? attacker : defender;
          const pct = Math.round(e.pct * m);
          const oldInterval = e.stat === 'spd' ? intervalOf(target) : 0;
          target.mods[e.stat] = Math.max(-90, target.mods[e.stat] + pct);
          if (e.stat === 'spd') {
            // 速度変化を今の待ち時間にも即反映する（残り時間を比例で伸縮）
            const ratio = intervalOf(target) / oldInterval;
            target.nextTime = simNow + (target.nextTime - simNow) * ratio;
            if (target.interval) target.interval *= ratio;
          }
          notes.push(target.name + 'の' + STAT_SHORT[e.stat] + (pct >= 0 ? 'が上がった' : 'が下がった'));
          if (pct >= 0) buffed = true; else debuffed = true;
        });
        if (!sk.mult && !sk.healPct) sfx(buffed ? 'buff' : 'debuff');
        else if (debuffed && !critHit) { /* 攻撃音を優先 */ }
        if (!sk.mult) {
          banner = attacker.name + 'の「' + sk.name + (card.lv ? '+' + card.lv : '') + '」！';
        }
        if (notes.length) banner += ' ' + notes.join('、') + '。';
      }
      attacker.interval = intervalOf(attacker);
      attacker.nextTime += attacker.interval;
      S.stats.hp = Math.max(0, Math.ceil(player.hp));
      syncPlayerPiles();
      drawBattle();
      const nextT = Math.min(player.nextTime, foe.nextTime);
      await waitTurn(1150, simNow, nextT);
      actingSide = null;
      skillPop = null;
      lastHit = null;
      simNow = nextT;
      if (player.hp > 0 && foe.hp > 0) drawBattle();
    }
    syncPlayerPiles();
    S.stats.hp = Math.max(0, Math.ceil(player.hp));
    S.inBattle = false;

    if (S.retire) return;
    if (player.hp <= 0) {
      sfx('defeat');
      render(hudHTML() + '<div class="panel grow center"><div style="font-size:76px">' + enemy.icon + '</div><h2>' +
        esc(enemy.name) + 'に敗れた…</h2></div><button class="big-btn" data-act="continue">……</button>');
      await waitAct('continue');
      return;
    }

    S.kills++;
    const goldGain = Math.round(enemy.gold * Math.pow(1.25, passiveCount('gold')));
    S.gold += goldGain;
    let regenText = '';
    if (passiveCount('regen') > 0) {
      const heal = Math.round(effMaxHp() * 0.08 * passiveCount('regen'));
      S.stats.hp = Math.min(effMaxHp(), S.stats.hp + heal);
      regenText = '<br>🌱 再生の芽で体力が' + heal + '回復した。';
    }
    sfx('victory');
    render(hudHTML() + '<div class="panel grow center"><div style="font-size:76px">' + enemy.icon + '</div><div style="font-size:34px">🎉</div><h2>' +
      esc(enemy.name) + 'を倒した！</h2><p class="note">💰 ' + goldGain + 'Gを手に入れた。' + regenText +
      '<br>🂠 山札 ' + S.drawPile.length + '枚／使用済み ' + S.usedPile.length + '枚（次の戦闘に持ち越し）' +
      '<br>🏋️ 戦闘の経験でトレーニング効果が得られる。</p></div>' +
      '<button class="big-btn" data-act="continue">トレーニングする</button>');
    confetti(enemy.isBoss ? 80 : 30);
    await waitAct('continue');
    await doTraining();

    // 相手のスキルカードを必ず1枚選んで獲得（アイコン横並び→詳細→決定）
    const uniqueIds = [];
    enemy.deckIds.forEach(function (id) { if (uniqueIds.indexOf(id) < 0) uniqueIds.push(id); });
    render(hudHTML() +
      '<div class="panel center"><h2>🃏 スキルカード獲得</h2>' +
      '<p class="note">' + esc(enemy.name) + 'のスキルから1枚を選んで獲得する（必須）。タップで詳細。</p></div>' +
      '<div class="tile-row">' + uniqueIds.map(function (id, i) {
        return skillTile(makeCard(id), { act: 'reward-card', val: i, confirmLabel: 'これを獲得する' });
      }).join('') + '</div><div class="spacer"></div>');
    const chosen = parseInt(await waitAct('reward-card'), 10);
    gainCard(makeCard(uniqueIds[chosen])); sfx('card');

    if (enemy.isBoss) {
      await choosePassive(passiveCandidates(3), '👑 ボスの宝箱');
    }
  }

  async function choosePassive(candidates, title) {
    render(hudHTML() +
      '<div class="panel center"><h2>' + title + '</h2>' +
      '<p class="note">パッシブスキルを1つ選んで獲得する。タップで詳細。</p></div>' +
      '<div class="tile-row">' + candidates.map(function (p, i) {
        return passiveTile(p, { act: 'reward-passive', val: i, confirmLabel: 'これを獲得する' });
      }).join('') + '</div><div class="spacer"></div>');
    const i = parseInt(await waitAct('reward-passive'), 10);
    gainPassive(candidates[i].id); sfx('good');
    render(hudHTML() + '<div class="panel grow center"><div style="font-size:52px">' + candidates[i].icon + '</div>' +
      '<h2>' + esc(candidates[i].name) + 'を獲得！</h2><p class="note">' + esc(candidates[i].desc) + '</p></div>' +
      '<button class="big-btn" data-act="continue">進む</button>');
    confetti(40);
    await waitAct('continue');
  }
  // パッシブ候補：全種類を入手するまでは未所持のものだけが出る
  function passiveCandidates(n) {
    const unowned = PASSIVES.filter(function (p) { return passiveCount(p.id) === 0; });
    const pool = unowned.length ? unowned : PASSIVES;
    return shuffle(pool).slice(0, n);
  }
  function gainPassive(id) {
    S.passives.push(id);
    if (id === 'vital') S.stats.hp = Math.min(effMaxHp(), S.stats.hp + 25);
  }

  // ================= イベント =================
  function randomSkillByRarity(rarity) {
    const ids = Object.keys(SKILLS).filter(function (id) { return SKILLS[id].rarity === rarity && id !== 'normal' && !SKILLS[id].unique; });
    return pick(ids);
  }

  async function doEvent() {
    const ev = pick(EVENTS);
    const actions = ev.actions.concat([{ label: '何もしない', outcomes: [{ w: 1, text: '何もせずに通り過ぎた。', effect: {} }] }]);
    render(hudHTML() +
      '<div class="panel grow center"><div style="font-size:60px">' + ev.icon + '</div>' +
      '<h2>' + esc(ev.title) + '</h2><p class="note">' + esc(ev.text) + '</p></div>' +
      '<div class="choices-row" style="flex:none">' + actions.map(function (a, i) {
        return '<button class="choice" data-act="event" data-val="' + i + '">' +
          '<div class="c-name" style="font-size:16px">' + esc(a.label) + '</div></button>';
      }).join('') + '</div>');
    const ai = parseInt(await waitAct('event'), 10);
    if (ev.special && actions[ai].mode) {
      await handleSpecialEvent(ev, actions[ai].mode);
      return;
    }
    const outcomes = actions[ai].outcomes;
    const luck = passiveCount('luck');
    const weights = outcomes.map(function (o) { return o.w * (o.good ? Math.pow(1.35, luck) : 1); });
    let r = Math.random() * weights.reduce(function (a, b) { return a + b; }, 0);
    let outcome = outcomes[outcomes.length - 1];
    for (let i = 0; i < outcomes.length; i++) { r -= weights[i]; if (r <= 0) { outcome = outcomes[i]; break; } }
    await applyEventEffect(ev, outcome);
  }

  // 自分のカードを1枚選ぶ（アイコン→詳細→決定）。やめたら null。
  async function selectOwnCard(title, note, confirmLabel) {
    if (!S.deck.length) {
      render(hudHTML() + '<div class="panel grow center"><h2>' + title + '</h2>' +
        '<p class="note">カードが1枚もない。</p></div><button class="big-btn" data-act="continue">進む</button>');
      await waitAct('continue');
      return null;
    }
    const usedUids = {};
    S.usedPile.forEach(function (c) { usedUids[c.uid] = true; });
    render(hudHTML() +
      '<div class="panel center"><h2>' + title + '</h2><p class="note">' + note + '</p></div>' +
      '<div class="tile-grid">' + sortForDisplay(S.deck).map(function (c) {
        return skillTile(c, {
          small: true, gray: !!usedUids[c.uid],
          act: 'select-card', val: c.uid, confirmLabel: confirmLabel,
          extraDesc: usedUids[c.uid] ? '（現在：使用済み）' : '（現在：未使用）'
        });
      }).join('') + '</div><div class="spacer"></div>' +
      '<button class="sub-btn" data-act="select-cancel">やめる</button>');
    const result = await new Promise(function (resolve) {
      S.onAction = function (act, val) {
        if (act === 'select-card' || act === 'select-cancel') {
          S.onAction = null; resolve({ act: act, val: val });
        }
      };
    });
    if (result.act !== 'select-card') return null;
    return S.deck.find(function (c) { return c.uid === parseInt(result.val, 10); }) || null;
  }

  async function eventResultScreen(icon, title, bodyHTML) {
    render(hudHTML() + '<div class="panel grow center"><div style="font-size:56px">' + icon + '</div>' +
      '<h2>' + title + '</h2><p class="note" style="font-size:15px">' + bodyHTML + '</p></div>' +
      '<button class="big-btn" data-act="continue">進む</button>');
    await waitAct('continue');
  }

  async function handleSpecialEvent(ev, mode) {
    if (mode === 'boss') {
      const boss = scaleEnemy(pick(BOSSES), S.floor, true);
      await eventResultScreen('🚪', '封印が解かれた！',
        '扉の向こうから<b>' + esc(boss.name) + '</b>が現れた！');
      await doBattle(boss);
      return;
    }
    if (mode === 'fate') {
      const card = await selectOwnCard('🔯 運命の祭壇',
        '捧げるカードを選ぼう。消えるか、+0〜+3強化される。', 'このカードを捧げる');
      if (!card) return;
      const name = skillOf(card).name;
      const r = Math.random();
      if (r < 0.35) {
        removeCard(card);
        await eventResultScreen('🔯', 'カードが消えた…',
          '「' + esc(name) + '」は光に包まれて消えてしまった。');
      } else {
        const up = r < 0.50 ? 0 : (r < 0.75 ? 1 : (r < 0.90 ? 2 : 3));
        card.lv += up;
        if (up > 0) { confetti(up >= 3 ? 60 : 26); sfx(up >= 3 ? 'tier2' : 'tier1'); } else sfx('bad');
        await eventResultScreen(SKILL_ICONS[card.skillId] || '🔯',
          up > 0 ? '強化された！' : '何も起きなかった…',
          '「' + esc(name) + '」は' + (up > 0 ? '+' + up + '強化されて +' + card.lv + ' になった！' : 'そのまま戻ってきた。（+0）') +
          '<br>' + skillDesc(card));
      }
      return;
    }
    // 鍛冶屋: upgrade / transform / delete
    const labels = {
      upgrade: ['⚒️ 強化してもらう', '強化するカードを選ぼう。', 'このカードを強化する'],
      transform: ['⚒️ 変化させてもらう', '変化させるカードを選ぼう。ランダムな別のカードになる（強化はリセット）。', 'このカードを変化させる'],
      delete: ['⚒️ 壊してもらう', '壊すカードを選ぼう。', 'このカードを壊す']
    }[mode];
    const card = await selectOwnCard(labels[0], labels[1], labels[2]);
    if (!card) return;
    const oldName = skillOf(card).name;
    if (mode === 'upgrade') {
      card.lv++;
      confetti(26); sfx('tier1');
      await eventResultScreen(SKILL_ICONS[card.skillId] || '⚒️', '強化された！',
        '「' + esc(oldName) + '」は +' + card.lv + ' になった！<br>' + skillDesc(card));
    } else if (mode === 'delete') {
      removeCard(card);
      await eventResultScreen('⚒️', '壊してもらった',
        '「' + esc(oldName) + '」を壊した。デッキは' + S.deck.length + '枚になった。');
    } else {
      // 変化: レアリティ重み付きでランダムな別スキルに（強化リセット、山札/使用済みの位置はそのまま）
      const r = Math.random() * 100;
      const rarity = r < 7 ? 'UR' : (r < 25 ? 'SR' : (r < 60 ? 'R' : 'N'));
      let newId = randomSkillByRarity(rarity);
      if (newId === card.skillId) newId = randomSkillByRarity(rarity);
      card.skillId = newId;
      card.lv = 0;
      card.origin = 'acquired';
      confetti(40);
      await eventResultScreen(SKILL_ICONS[card.skillId] || '⚒️', '変化した！',
        '「' + esc(oldName) + '」は「' + esc(skillOf(card).name) + '」に変化した！<br>' + skillDesc(card));
    }
  }

  async function applyEventEffect(ev, outcome) {
    const e = outcome.effect || {};
    const notes = [];
    if (e.maxHp) { S.stats.hpMax += e.maxHp; notes.push('最大体力+' + e.maxHp); }
    if (e.hpPct) {
      const amount = Math.round(effMaxHp() * e.hpPct / 100);
      S.stats.hp = Math.max(0, Math.min(effMaxHp(), S.stats.hp + amount));
      notes.push('体力' + (amount >= 0 ? '+' : '') + amount);
    }
    if (e.gold) {
      const g = e.gold > 0 ? Math.round(e.gold * (1 + S.floor * 0.03)) : Math.max(e.gold, -S.gold);
      S.gold += g;
      notes.push('ゴールド' + (g >= 0 ? '+' : '') + g + 'G');
    }
    if (e.stat) {
      Object.keys(e.stat).forEach(function (k) {
        S.stats[k] = Math.max(k === 'spd' ? 10 : 1, S.stats[k] + e.stat[k]);
        notes.push(STAT_LABEL[k] + (e.stat[k] >= 0 ? '+' : '') + e.stat[k]);
      });
    }
    if (e.statAll) {
      ['atk', 'matk', 'def', 'mdef', 'spd'].forEach(function (k) { S.stats[k] += e.statAll; });
      S.stats.hpMax += e.statAll;
      notes.push('全能力+' + e.statAll);
    }
    render(hudHTML() + '<div class="panel grow center"><div style="font-size:60px">' + ev.icon + '</div>' +
      '<h2>' + esc(ev.title) + '</h2><p class="note" style="font-size:15px">' + esc(outcome.text) + '</p>' +
      (notes.length ? '<p class="note">' + notes.join('／') + '</p>' : '') + '</div>' +
      '<button class="big-btn" data-act="continue">進む</button>');
    if (outcome.good) { confetti(26); sfx('good'); } else if (notes.some(function (n) { return n.indexOf('-') >= 0; })) sfx('bad');
    await waitAct('continue');
    if (S.stats.hp <= 0) return;
    if (e.skillRarity) {
      const card = makeCard(randomSkillByRarity(e.skillRarity));
      gainCard(card);
      render(hudHTML() + '<div class="panel grow center"><div style="font-size:52px">' +
        (SKILL_ICONS[card.skillId] || '🃏') + '</div>' +
        '<h2>' + esc(skillOf(card).name) + 'を手に入れた！</h2><p class="note">' + skillDesc(card) +
        '<br>山札に混ぜた。</p></div><button class="big-btn" data-act="continue">進む</button>');
      await waitAct('continue');
    }
    if (e.passive) {
      const p = passiveCandidates(1)[0];
      gainPassive(p.id); sfx('good');
      render(hudHTML() + '<div class="panel grow center"><div style="font-size:52px">' + p.icon + '</div>' +
        '<h2>' + esc(p.name) + 'を獲得！</h2><p class="note">' + esc(p.desc) + '</p></div>' +
        '<button class="big-btn" data-act="continue">進む</button>');
      confetti(40);
      await waitAct('continue');
    }
  }

  // ================= ショップ =================
  function shopPrice(base) {
    return Math.max(10, Math.round(base * (1 + S.floor * 0.02) *
      Math.pow(0.8, passiveCount('discount')) / 10) * 10);
  }
  function randomShopRarity() {
    const r = Math.random() * 100;
    const ur = 4 + Math.min(8, S.floor * 0.2);
    const sr = 15 + Math.min(10, S.floor * 0.3);
    const rr = 33;
    if (r < ur) return 'UR';
    if (r < ur + sr) return 'SR';
    if (r < ur + sr + rr) return 'R';
    return 'N';
  }

  async function doShop() {
    const items = [];
    for (let i = 0; i < 4; i++) {
      const rarity = randomShopRarity();
      items.push({ skillId: randomSkillByRarity(rarity), price: shopPrice(RARITY[rarity].price), sold: false });
    }
    const passive = passiveCandidates(1)[0];
    const passiveItem = { passive: passive, price: shopPrice(250), sold: false };
    let deleteUsed = false;

    while (true) {
      const deletePrice = Math.max(10, Math.round(shopPrice(50 * (S.deleteCount + 1)) * Math.pow(0.7, passiveCount('haggle')) / 10) * 10);
      const deleteDisabled = deleteUsed || !S.deck.length || S.gold < deletePrice;
      render(hudHTML() +
        '<div class="panel center"><h2>🏪 ショップ</h2>' +
        '<p class="note">所持金：<span class="price">' + S.gold + 'G</span>　タップで詳細、買えるだけ買える。</p></div>' +
        '<div class="tile-grid cols3">' +
        items.map(function (it, i) {
          return skillTile(makeCard(it.skillId), {
            act: 'shop-card', val: i, sold: it.sold,
            sub: it.sold ? '売り切れ' : it.price + 'G',
            confirmLabel: it.price + 'Gで買う',
            disabled: it.sold || S.gold < it.price,
            extraDesc: '価格：' + it.price + 'G' + (it.sold ? '（売り切れ）' : S.gold < it.price ? '（ゴールド不足）' : '')
          });
        }).join('') +
        passiveTile(passive, {
          act: 'shop-passive', val: 0, sold: passiveItem.sold,
          sub: passiveItem.sold ? '売り切れ' : passiveItem.price + 'G',
          confirmLabel: passiveItem.price + 'Gで買う',
          disabled: passiveItem.sold || S.gold < passiveItem.price,
          extraDesc: 'パッシブスキル／価格：' + passiveItem.price + 'G'
        }) +
        '<button class="tile' + (deleteUsed ? ' sold' : '') + '" data-act="shop-delete" ' + (deleteDisabled ? 'disabled' : '') + '>' +
        '<div class="t-icon">🗑️</div><div class="t-name">スキル削除</div>' +
        '<div class="t-sub">' + (deleteUsed ? '使用済み' : deletePrice + 'G') + '</div></button>' +
        '</div><div class="spacer"></div>' +
        '<button class="big-btn" data-act="shop-leave">店を出る</button>');

      const action = await new Promise(function (resolve) {
        S.onAction = function (act, val) {
          if (act.indexOf('shop-') === 0) { S.onAction = null; resolve({ act: act, val: val }); }
        };
      });

      if (action.act === 'shop-leave') return;
      if (action.act === 'shop-card') {
        const it = items[parseInt(action.val, 10)];
        if (!it.sold && S.gold >= it.price) {
          S.gold -= it.price;
          it.sold = true;
          gainCard(makeCard(it.skillId)); sfx('coin');
        }
      } else if (action.act === 'shop-passive') {
        if (!passiveItem.sold && S.gold >= passiveItem.price) {
          S.gold -= passiveItem.price;
          passiveItem.sold = true;
          gainPassive(passive.id); sfx('coin');
        }
      } else if (action.act === 'shop-delete') {
        if (!deleteDisabled) {
          const usedUids = {};
          S.usedPile.forEach(function (c) { usedUids[c.uid] = true; });
          render(hudHTML() +
            '<div class="panel center"><h2>🗑️ スキル削除（' + deletePrice + 'G）</h2>' +
            '<p class="note">消したいカードをタップして詳細を確認。</p></div>' +
            '<div class="tile-grid">' + sortForDisplay(S.deck).map(function (c) {
              return skillTile(c, {
                small: true, gray: !!usedUids[c.uid],
                act: 'shop-delete-card', val: c.uid, confirmLabel: deletePrice + 'Gで消す'
              });
            }).join('') + '</div><div class="spacer"></div>' +
            '<button class="sub-btn" data-act="shop-delete-cancel">やめる</button>');
          const del = await new Promise(function (resolve) {
            S.onAction = function (act, val) {
              if (act === 'shop-delete-card' || act === 'shop-delete-cancel') {
                S.onAction = null; resolve({ act: act, val: val });
              }
            };
          });
          if (del.act === 'shop-delete-card') {
            const card = S.deck.find(function (c) { return c.uid === parseInt(del.val, 10); });
            if (card) {
              S.gold -= deletePrice;
              S.deleteCount++;
              deleteUsed = true;
              removeCard(card); sfx('coin');
            }
          }
        }
      }
    }
  }

  // ================= 開始 =================
  window.startGame = function () {
    const app = appEl();
    if (!document.getElementById('tower-style')) {
      const style = document.createElement('style');
      style.id = 'tower-style';
      style.textContent = CSS;
      document.head.appendChild(style);
    }
    app.addEventListener('click', onClick);
    app.addEventListener('input', function (e) {
      if (e.target && e.target.id === 'vol-range') {
        SETTINGS.volume = Math.max(0, Math.min(1, parseInt(e.target.value, 10) / 100));
        saveSettings();
      }
    });
    newRun();
    loadSaveData().then(function (savedData) {
    render('<h1 class="title" style="font-size:31px">Tower of<br>Two Choices</h1>' +
      '<div class="subtitle">二択の塔<br>右か、左か。二択を選び、育てて、どこまで登れるか。<br>10階層ごとにボス部屋が待っている。</div>' +
      '<div class="panel grow"><h2>遊び方</h2><p class="note">' +
      '・毎階層、左右2つの選択肢から1つを選んで進む（休息／戦闘／イベント／ショップ）。休息では回復・トレーニング・スキル強化から1つ。<br>' +
      '・戦闘はオート。スキルカードはシャッフルされた山札から順に使い、使い切ったら1行動を使って使用済みをシャッフルして戻す。<br>' +
      '・山札と使用済みの状態は次の戦闘に持ち越す。1回限りの強力なカードも、シャッフルされるまで戻らない。<br>' +
      '・弱いカードも必ず回ってくる。カード削除はショップでのみ可能。戦闘に勝つとトレーニング効果も得られる。<br>' +
      '・勝つと相手のスキルを必ず1枚もらう。10階層ごとのボスを倒すとパッシブももらえる。<br>' +
      '・体力が0になったら終わり。到達階層がスコアになる。<br>' +
      '・⚙️ボタンで効果音とゲーム速度を変えられる。</p></div>' +
      (savedData
        ? '<button class="big-btn" data-act="resume">▶ ' + savedData.floor + '階層から再開する</button>' +
          '<button class="sub-btn" data-act="start">最初から挑む（保存データは消えます）</button>'
        : '<button class="big-btn" data-act="start">塔に挑む</button>'));
    S.onAction = function (act) {
      if (act !== 'start' && act !== 'resume') return;
      S.onAction = null;
      if (act === 'resume' && savedData) resumeRun(savedData);
      else { clearSave(); newRun(); }
      mainLoop();
    };
    });
  };
})();
